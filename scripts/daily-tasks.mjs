// Merkezi Günlük & Haftalık Paylaşım Yöneticisi (Mükerrer Paylaşım Korumalı + Otomatik Telafi Destekli)
const GRAPH_VERSION = 'v22.0';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function getIstanbulNow() {
  const nowMs = Date.now();
  const tr = new Date(nowMs + 3 * 3600 * 1000);
  return {
    nowMs,
    dateIso: tr.toISOString().slice(0, 10), // YYYY-MM-DD (Europe/Istanbul)
    hour: tr.getUTCHours(),
    minute: tr.getUTCMinutes(),
    dayOfWeek: tr.getUTCDay(), // 0=Pazar, 1=Pazartesi, ..., 3=Çarşamba, 6=Cumartesi
  };
}

export function toIstanbulDateIso(dateStr) {
  const normalized = String(dateStr || '').replace(/([+-]\d{2})(\d{2})$/, '$1:$2');
  const ms = Date.parse(normalized);
  if (Number.isNaN(ms)) return '';
  return new Date(ms + 3 * 3600 * 1000).toISOString().slice(0, 10);
}

async function fetchWithRetry(url, options = {}, retries = 3) {
  let lastErr = null;
  for (let i = 0; i < retries; i++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 22000);
      const res = await fetch(url, { ...options, signal: controller.signal });
      clearTimeout(timer);
      if (res.status >= 500 && i < retries - 1) {
        await sleep(2500 * (i + 1));
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (i < retries - 1) await sleep(2500 * (i + 1));
    }
  }
  throw lastErr || new Error(`İstek başarısız: ${url}`);
}

async function fetchJson(url) {
  const res = await fetchWithRetry(url);
  const data = await res.json();
  if (!res.ok || data.ok === false) {
    throw new Error(`API hatası (${url}): ${data.error || res.status}`);
  }
  return data;
}

async function fetchPng(url) {
  const res = await fetchWithRetry(url);
  if (!res.ok) throw new Error(`Kart indirilemedi (${url}): HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

export async function fetchRecentPagePosts(pageId, token, limit = 25) {
  for (const edge of ['published_posts', 'posts']) {
    try {
      const url =
        `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/${edge}` +
        `?fields=id,message,created_time&limit=${limit}&access_token=${encodeURIComponent(token)}`;
      const res = await fetchWithRetry(url, {}, 2);
      const data = await res.json();
      if (res.ok && Array.isArray(data.data)) {
        return data.data;
      }
    } catch {
      // Yedek uç noktayı dene
    }
  }
  return [];
}

async function fbPostPhoto(pageId, token, pngBuffer, { filename, message, published }) {
  const form = new FormData();
  form.append('source', new Blob([pngBuffer], { type: 'image/png' }), filename);
  form.append('published', published ? 'true' : 'false');
  if (message) form.append('message', message);
  form.append('access_token', token);

  const res = await fetchWithRetry(
    `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/photos`,
    { method: 'POST', body: form },
    2
  );
  const data = await res.json();
  if (!res.ok || data.error) {
    throw new Error(`Facebook fotoğraf hatası: ${data?.error?.message || res.status}`);
  }
  return data;
}

async function fbPublishStory(pageId, token, pngBuffer, filename) {
  const uploaded = await fbPostPhoto(pageId, token, pngBuffer, { filename, published: false });
  const photoId = uploaded.id;
  if (!photoId) throw new Error('Hikaye için photo_id alınamadı');

  await sleep(2500);

  const publishOnce = async () => {
    const params = new URLSearchParams({ photo_id: photoId, access_token: token });
    const res = await fetchWithRetry(
      `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/photo_stories`,
      { method: 'POST', body: params },
      2
    );
    const data = await res.json();
    return { ok: res.ok && !data.error, status: res.status, data };
  };

  let attempt = await publishOnce();
  if (!attempt.ok) {
    await sleep(3000);
    attempt = await publishOnce();
  }
  if (!attempt.ok) {
    throw new Error(`Facebook hikaye hatası: ${attempt.data?.error?.message || attempt.status}`);
  }
  return { photoId, ...attempt.data };
}

export async function runScheduledTask(taskName, opts = {}) {
  const appUrl = (opts.appUrl || process.env.APP_URL || 'https://uzunkoprudeyasam.vercel.app').replace(/\/$/, '');
  const pageId = opts.pageId || process.env.FB_PAGE_ID;
  const token = opts.token || process.env.FB_PAGE_ACCESS_TOKEN;
  const mode = opts.mode || process.env.MODE || 'both';
  const dryRun = opts.dryRun ?? process.env.DRY_RUN === 'true';
  const force = opts.force ?? process.env.FORCE === 'true';
  const quietIfDone = Boolean(opts.quietIfDone);

  if (!dryRun && (!pageId || !token)) {
    throw new Error('FB_PAGE_ID veya FB_PAGE_ACCESS_TOKEN GitHub Secret eksik!');
  }

  const trNow = getIstanbulNow();
  const recentPosts = !dryRun && !force ? await fetchRecentPagePosts(pageId, token, 25) : [];

  const doPost = mode === 'both' || mode === 'post';
  const doStory = mode === 'both' || mode === 'story';
  const ts = Date.now();

  if (taskName === 'weather') {
    const existing = recentPosts.find((p) => {
      const pDate = toIstanbulDateIso(p.created_time);
      const msg = p.message || '';
      return pDate === trNow.dateIso && (msg.includes('#UzunköprüHavaDurumu') || msg.includes('Günaydın Uzunköprü!'));
    });
    if (existing) {
      if (!quietIfDone) {
        console.log(`✅ Bugünün (${trNow.dateIso}) hava durumu zaten paylaşılmış (${existing.id}), tekrar atılmadı.`);
      }
      return { skipped: true, reason: 'already_published', postId: existing.id };
    }

    const wRes = await fetchJson(`${appUrl}/api/weather`);
    const weather = wRes.weather;
    console.log(`Hava durumu: ${weather.dateText} | ${weather.current.temp}°C (${weather.current.label})`);

    if (doPost) {
      const postPng = await fetchPng(`${appUrl}/api/card?type=post&t=${ts}`);
      if (dryRun) {
        console.log(`[DRY RUN] Hava durumu gönderi kartı hazır (${postPng.length} bytes), atlandı.`);
      } else {
        const postRes = await fbPostPhoto(pageId, token, postPng, {
          filename: 'uzunkopru-hava-post.png',
          message: weather.caption,
          published: true,
        });
        console.log('✅ Hava durumu gönderisi yayınlandı:', postRes.post_id || postRes.id);
      }
    }
    if (doStory) {
      const storyPng = await fetchPng(`${appUrl}/api/card?type=story&t=${ts}`);
      if (dryRun) {
        console.log(`[DRY RUN] Hava durumu hikaye kartı hazır (${storyPng.length} bytes), atlandı.`);
      } else {
        const storyRes = await fbPublishStory(pageId, token, storyPng, 'uzunkopru-hava-story.png');
        console.log('✅ Hava durumu hikayesi yayınlandı:', JSON.stringify(storyRes));
      }
    }
    return { skipped: false };
  }

  if (taskName === 'pharmacy') {
    const existing = recentPosts.find((p) => {
      const pDate = toIstanbulDateIso(p.created_time);
      const msg = p.message || '';
      return pDate === trNow.dateIso && (msg.includes('#UzunköprüNöbetçiEczane') || msg.includes('UZUNKÖPRÜ NÖBETÇİ ECZANE'));
    });
    if (existing) {
      if (!quietIfDone) {
        console.log(`✅ Bugünün (${trNow.dateIso}) nöbetçi eczanesi zaten paylaşılmış (${existing.id}), tekrar atılmadı.`);
      }
      return { skipped: true, reason: 'already_published', postId: existing.id };
    }

    const pRes = await fetchJson(`${appUrl}/api/pharmacy`);
    const p = pRes.pharmacy;
    console.log(`Nöbetçi Eczane (${p.source}): ${p.pharmacies.map((x) => x.name).join(', ')} | ${p.period}`);

    if (doPost) {
      const postPng = await fetchPng(`${appUrl}/api/pharmacy-card?type=post&t=${ts}`);
      if (dryRun) {
        console.log(`[DRY RUN] Nöbetçi eczane gönderi kartı hazır (${postPng.length} bytes), atlandı.`);
      } else {
        const postRes = await fbPostPhoto(pageId, token, postPng, {
          filename: 'nobetci-eczane-post.png',
          message: p.caption,
          published: true,
        });
        console.log('✅ Nöbetçi eczane gönderisi yayınlandı:', postRes.post_id || postRes.id);
      }
    }
    if (doStory) {
      const storyPng = await fetchPng(`${appUrl}/api/pharmacy-card?type=story&t=${ts}`);
      if (dryRun) {
        console.log(`[DRY RUN] Nöbetçi eczane hikaye kartı hazır (${storyPng.length} bytes), atlandı.`);
      } else {
        const storyRes = await fbPublishStory(pageId, token, storyPng, 'nobetci-eczane-story.png');
        console.log('✅ Nöbetçi eczane hikayesi yayınlandı:', JSON.stringify(storyRes));
      }
    }
    return { skipped: false };
  }

  if (taskName === 'upcoming') {
    const data = await fetchJson(`${appUrl}/api/sport`);
    const nextMatch = data.nextMatch;
    if (!nextMatch) {
      console.log('Planlı yaklaşan maç bulunamadı, paylaşım atlandı.');
      return { skipped: true, reason: 'no_match' };
    }

    const daysUntil = (nextMatch.timestamp - Math.floor(Date.now() / 1000)) / 86400;
    if (!force && !dryRun && daysUntil <= 0.04) {
      if (!quietIfDone) {
        console.log('Maç saati gelmiş veya başlamış; Sıradaki Maç duyurusu atlandı.');
      }
      return { skipped: true, reason: 'already_started' };
    }
    if (!force && !dryRun && daysUntil > 10) {
      if (!quietIfDone) {
        console.log('Bu hafta Uzunköprüspor maçı yok (10 günden uzak), paylaşım atlandı.');
      }
      return { skipped: true, reason: 'too_far' };
    }

    const weekTag = `(${nextMatch.week}. Hafta)`;
    const existing = recentPosts.find((p) => {
      const msg = p.message || '';
      return (msg.includes('#MaçHaftası') || msg.includes('MAÇ HAFTASI |')) && msg.includes(weekTag);
    });
    if (existing) {
      if (!quietIfDone) {
        console.log(`✅ ${nextMatch.week}. Hafta maç duyurusu zaten paylaşılmış (${existing.id}), tekrar atılmadı.`);
      }
      return { skipped: true, reason: 'already_published', postId: existing.id };
    }

    console.log(`Sıradaki Maç (${nextMatch.week}. Hafta): ${nextMatch.home.name} vs ${nextMatch.away.name} | ${nextMatch.dateShort} ${nextMatch.kickoffTime} | ${nextMatch.stadium}`);

    if (doPost) {
      const postPng = await fetchPng(`${appUrl}/api/sport-card?kind=upcoming&type=post&t=${ts}`);
      if (dryRun) {
        console.log(`[DRY RUN] Sıradaki maç gönderi kartı hazır (${postPng.length} bytes), atlandı.`);
      } else {
        const postRes = await fbPostPhoto(pageId, token, postPng, {
          filename: 'siradaki-mac-post.png',
          message: nextMatch.caption,
          published: true,
        });
        console.log('✅ Sıradaki maç gönderisi yayınlandı:', postRes.post_id || postRes.id);
      }
    }
    if (doStory) {
      const storyPng = await fetchPng(`${appUrl}/api/sport-card?kind=upcoming&type=story&t=${ts}`);
      if (dryRun) {
        console.log(`[DRY RUN] Sıradaki maç hikaye kartı hazır (${storyPng.length} bytes), atlandı.`);
      } else {
        const storyRes = await fbPublishStory(pageId, token, storyPng, 'siradaki-mac-story.png');
        console.log('✅ Sıradaki maç hikayesi yayınlandı:', JSON.stringify(storyRes));
      }
    }
    return { skipped: false };
  }

  if (taskName === 'standings') {
    const existing = recentPosts.find((p) => {
      const ageDays = (Date.now() - Date.parse(String(p.created_time || '').replace(/([+-]\d{2})(\d{2})$/, '$1:$2'))) / 86400000;
      const msg = p.message || '';
      return ageDays <= 4 && (msg.includes('#PuanDurumu') || msg.includes('HAFTALIK PUAN DURUMU'));
    });
    if (existing) {
      if (!quietIfDone) {
        console.log(`✅ Bu haftanın puan durumu zaten paylaşılmış (${existing.id}), tekrar atılmadı.`);
      }
      return { skipped: true, reason: 'already_published', postId: existing.id };
    }

    const data = await fetchJson(`${appUrl}/api/sport`);
    const standings = data.standings;

    if (doPost) {
      const postPng = await fetchPng(`${appUrl}/api/sport-card?kind=standings&type=post&t=${ts}`);
      if (!dryRun) {
        const postRes = await fbPostPhoto(pageId, token, postPng, {
          filename: 'puan-durumu-post.png',
          message: standings.caption,
          published: true,
        });
        console.log('✅ Puan durumu gönderisi yayınlandı:', postRes.post_id || postRes.id);
      }
    }
    if (doStory) {
      const storyPng = await fetchPng(`${appUrl}/api/sport-card?type=story&kind=standings&t=${ts}`);
      if (!dryRun) {
        const storyRes = await fbPublishStory(pageId, token, storyPng, 'puan-durumu-story.png');
        console.log('✅ Puan durumu hikayesi yayınlandı:', JSON.stringify(storyRes));
      }
    }
    return { skipped: false };
  }

  throw new Error(`Bilinmeyen görev: ${taskName}`);
}

// Doğrudan CLI üzerinden çağrıldığında çalıştır
const cliTask = process.argv[2];
if (cliTask && ['weather', 'pharmacy', 'upcoming', 'standings'].includes(cliTask)) {
  runScheduledTask(cliTask).catch((err) => {
    console.error('❌ Hata:', err.message);
    process.exit(1);
  });
}
