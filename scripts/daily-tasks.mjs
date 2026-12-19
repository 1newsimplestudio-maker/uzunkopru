// Merkezi Günlük & Haftalık Paylaşım Yöneticisi
// 1) Meta Native scheduled_publish_time ile tam saniyesinde (08:00:00, 09:00:00, 12:00:00) ön-planlama
// 2) Hem published_posts hem scheduled_posts kontrolü ile %100 mükerrer paylaşım koruması
// 3) Tüm iş akışlarından çağrılabilen merkezi runDailyWatchdog() telafi mekanizması
import fs from 'node:fs';
import { fetchUzunkopruWeather, fetchUzunkopruWeeklyWeather } from '../api/_lib/weather.js';
import { renderWeatherCardBuffer, renderWeeklyWeatherCardBuffer } from '../api/_lib/card.js';
import { renderAnimatedWeatherStoryBuffer, renderAnimatedPharmacyStoryBuffer } from '../api/_lib/weatherVideo.js';
import { fetchUzunkopruPharmacy } from '../api/_lib/pharmacy.js';
import { renderPharmacyCardBuffer } from '../api/_lib/pharmacyCard.js';
import { fetchUzunkopruGroupData, fetchUpcomingMatchDetails } from '../api/_lib/sport.js';
import { buildUpcomingCaption } from '../api/_lib/sport.js';
import { renderUpcomingCardBuffer, renderStandingsCardBuffer } from '../api/_lib/sportCard.js';
import { getSpecialDayForDate, renderSpecialDayCardBuffer } from '../api/_lib/specialDays.js';
import { renderDailyDigestCardBuffer } from '../api/_lib/newsCard.js';
import { reportAutomationIssue, resolveAutomationIssue, verifyFacebookTokenHealth } from '../api/_lib/alertIssue.js';

const GRAPH_VERSION = 'v22.0';
const MIN_SCHEDULE_LEAD_SEC = 720; // Meta en az 10 dk (600 sn) ister; güvenli marj 12 dk (720 sn)
const MATCH_CRON_JOB_ID = 9109852; // cron-job.org üzerindeki 7. Görev (Uzunköprüspor Maç Sonucu Takibi)

function toAsciiTitle(str = '') {
  return String(str)
    .replace(/ç/g, 'c').replace(/Ç/g, 'C')
    .replace(/ğ/g, 'g').replace(/Ğ/g, 'G')
    .replace(/ı/g, 'i').replace(/İ/g, 'I')
    .replace(/ö/g, 'o').replace(/Ö/g, 'O')
    .replace(/ş/g, 's').replace(/Ş/g, 'S')
    .replace(/ü/g, 'u').replace(/Ü/g, 'U');
}

export async function syncMatchResultCronJob(nextMatch, opts = {}) {
  const cjKey = String(opts.cronjobApiKey || process.env.CRONJOB_API_KEY || '').trim();
  const dryRun = opts.dryRun ?? process.env.DRY_RUN === 'true';
  if (!cjKey || dryRun) return { updated: false, reason: 'no_key_or_dry_run' };

  const nowSec = Math.floor(Date.now() / 1000);
  const isValidUpcoming =
    nextMatch &&
    nextMatch.timestamp &&
    nextMatch.timestamp > nowSec - 2 * 3600 &&
    (nextMatch.timestamp - nowSec) / 86400 <= 11;

  let jobPatch;
  if (!isValidUpcoming) {
    const reasonLabel = opts.completedWeek
      ? `${opts.completedWeek}. Hafta Paylasildi - Yeni Fikstur Bekleniyor`
      : 'Bu Hafta Mac Yok - Pasif';
    jobPatch = {
      enabled: false,
      title: `7. Uzunkopruspor Mac Sonucu (${reasonLabel})`,
    };
  } else {
    const trDt = new Date((Number(nextMatch.timestamp) + 3 * 3600) * 1000);
    const mday = trDt.getUTCDate();
    const month = trDt.getUTCMonth() + 1;
    const wday = trDt.getUTCDay();
    const kickoffHour = trDt.getUTCHours();

    const startH = Math.min(20, Math.max(14, kickoffHour + 2));
    const endH = Math.min(22, startH + 3);
    const hours = [];
    for (let h = startH; h <= endH; h++) hours.push(h);

    const cleanDate = toAsciiTitle(nextMatch.dateShort || `${mday}.${month}`);
    jobPatch = {
      enabled: true,
      title: `7. Uzunkopruspor Mac Sonucu (${cleanDate} ${startH}:00-${endH}:45)`,
      schedule: {
        timezone: 'Europe/Istanbul',
        expiresAt: 0,
        hours,
        minutes: [0, 15, 30, 45],
        mdays: [mday],
        months: [month],
        wdays: [wday],
      },
    };
  }

  const res = await fetch(`https://api.cron-job.org/jobs/${MATCH_CRON_JOB_ID}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${cjKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ job: jobPatch }),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    console.warn(`[cron-job.org] Maç sonucu cron güncellenemedi: HTTP ${res.status} ${txt}`);
    return { updated: false, status: res.status };
  }
  console.log(`🎯 [cron-job.org] Maç Sonucu görevi güncellendi -> ${jobPatch.title} (enabled=${jobPatch.enabled})`);
  return { updated: true, enabled: jobPatch.enabled, title: jobPatch.title };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function getIstanbulNow() {
  const nowMs = Date.now();
  const tr = new Date(nowMs + 3 * 3600 * 1000);
  return {
    nowMs,
    nowUnix: Math.floor(nowMs / 1000),
    dateIso: tr.toISOString().slice(0, 10), // YYYY-MM-DD (Europe/Istanbul)
    hour: tr.getUTCHours(),
    minute: tr.getUTCMinutes(),
    dayOfWeek: tr.getUTCDay(), // 0=Pazar, 1=Pazartesi, ..., 3=Çarşamba, 6=Cumartesi
  };
}

export function getIstanbulTargetUnix(dateIso, hourTr, minuteTr = 0) {
  const [y, m, d] = dateIso.split('-').map(Number);
  // Europe/Istanbul sabit UTC+3
  return Math.floor(Date.UTC(y, m - 1, d, hourTr - 3, minuteTr, 0) / 1000);
}

export function toIstanbulDateIso(dateStr) {
  const normalized = String(dateStr || '').replace(/([+-]\d{2})(\d{2})$/, '$1:$2');
  const ms = Date.parse(normalized);
  if (Number.isNaN(ms)) return '';
  return new Date(ms + 3 * 3600 * 1000).toISOString().slice(0, 10);
}

export function unixToIstanbulDateIso(unixSec) {
  const sec = Number(unixSec || 0);
  if (!sec) return '';
  return new Date((sec + 3 * 3600) * 1000).toISOString().slice(0, 10);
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

export async function fetchRecentPagePosts(pageId, token, limit = 100) {
  const sinceUnix = Math.floor(Date.now() / 1000) - 7 * 86400; // Son 7 günün tüm paylaşımlarını kapsa
  for (const edge of ['published_posts', 'posts']) {
    try {
      const collected = [];
      let nextUrl =
        `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/${edge}` +
        `?fields=id,message,created_time&limit=${Math.min(100, limit)}&since=${sinceUnix}&access_token=${encodeURIComponent(token)}`;

      // Günde 30+ haber paylaşılsa bile sabahki kartların asla listeden düşmemesi için 2 sayfaya (200 gönderiye) kadar tara
      for (let page = 0; page < 2 && nextUrl && collected.length < limit; page++) {
        const res = await fetchWithRetry(nextUrl, {}, 2);
        const data = await res.json();
        if (!res.ok || !Array.isArray(data.data)) break;
        collected.push(...data.data);
        nextUrl = data.paging?.next || null;
      }

      if (collected.length > 0) {
        return collected;
      }
    } catch {
      // Yedek uç noktayı dene
    }
  }
  return [];
}

export async function fetchScheduledPagePosts(pageId, token, limit = 25) {
  try {
    const url =
      `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/scheduled_posts` +
      `?fields=id,message,scheduled_publish_time,created_time&limit=${limit}&access_token=${encodeURIComponent(token)}`;
    const res = await fetchWithRetry(url, {}, 2);
    const data = await res.json();
    if (res.ok && Array.isArray(data.data)) {
      return data.data;
    }
  } catch {
    // scheduled_posts erişilemezse boş dön
  }
  return [];
}

function getAllActivePosts(recentPosts, scheduledPosts) {
  const pub = recentPosts.map((p) => ({
    id: p.id,
    message: p.message || '',
    dateIso: toIstanbulDateIso(p.created_time),
    tsMs: Date.parse(String(p.created_time || '').replace(/([+-]\d{2})(\d{2})$/, '$1:$2')) || 0,
    isScheduled: false,
  }));
  const sched = scheduledPosts.map((s) => ({
    id: s.id,
    message: s.message || '',
    dateIso: unixToIstanbulDateIso(s.scheduled_publish_time) || toIstanbulDateIso(s.created_time),
    tsMs: Number(s.scheduled_publish_time || 0) * 1000,
    isScheduled: true,
  }));
  return [...sched, ...pub];
}

async function fbPostPhoto(pageId, token, pngBuffer, { filename, message, published, scheduledPublishTime = null }) {
  const form = new FormData();
  form.append('source', new Blob([pngBuffer], { type: 'image/png' }), filename);
  if (scheduledPublishTime) {
    form.append('published', 'false');
    form.append('scheduled_publish_time', String(scheduledPublishTime));
  } else {
    form.append('published', published ? 'true' : 'false');
  }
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

async function fbPublishVideoStory(pageId, token, mp4Buffer) {
  const startParams = new URLSearchParams({ upload_phase: 'start', access_token: token });
  const startRes = await fetchWithRetry(
    `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/video_stories`,
    { method: 'POST', body: startParams },
    2
  );
  const startData = await startRes.json();
  if (!startRes.ok || startData.error || !startData.video_id || !startData.upload_url) {
    throw new Error(`Video hikaye başlatma hatası: ${startData?.error?.message || startRes.status}`);
  }

  const videoId = startData.video_id;
  const upRes = await fetchWithRetry(
    startData.upload_url,
    {
      method: 'POST',
      headers: {
        Authorization: `OAuth ${token}`,
        offset: '0',
        file_size: String(mp4Buffer.length),
        'Content-Type': 'application/octet-stream',
      },
      body: mp4Buffer,
    },
    2
  );
  const upData = await upRes.json().catch(() => ({}));
  if (!upRes.ok || upData.error) {
    throw new Error(`Video hikaye yükleme hatası: ${upData?.error?.message || upRes.status}`);
  }

  await sleep(3500);

  const finishOnce = async () => {
    const finParams = new URLSearchParams({ upload_phase: 'finish', video_id: videoId, access_token: token });
    const res = await fetchWithRetry(
      `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/video_stories`,
      { method: 'POST', body: finParams },
      2
    );
    const data = await res.json();
    return { ok: res.ok && !data.error, status: res.status, data };
  };

  let attempt = await finishOnce();
  for (let r = 0; r < 2 && !attempt.ok; r++) {
    await sleep(4000);
    attempt = await finishOnce();
  }
  if (!attempt.ok) {
    throw new Error(`Video hikaye tamamlama hatası: ${attempt.data?.error?.message || attempt.status}`);
  }
  return { videoId, ...attempt.data };
}

async function publishVideoStoryWithPngFallback({ pageId, token, dryRun, label, pngFilename, renderVideoFn, renderFallbackPngFn }) {
  let videoDone = false;
  try {
    const video = await renderVideoFn();
    if (dryRun) {
      if (process.env.PREVIEW_VIDEO_OUT) {
        const { default: fsMod } = await import('node:fs/promises');
        await fsMod.writeFile(process.env.PREVIEW_VIDEO_OUT, video.buffer);
      }
      console.log(
        `[DRY RUN] Animasyonlu ${label} video hikayesi hazır (${video.buffer.length} bytes | ${video.durationSec} sn | Ses: ${video.audioSource}), atlandı.`
      );
      videoDone = true;
    } else {
      const videoRes = await fbPublishVideoStory(pageId, token, video.buffer);
      console.log(`✅ Animasyonlu ${label} video hikayesi yayınlandı:`, JSON.stringify(videoRes));
      videoDone = true;
    }
  } catch (vidErr) {
    console.warn(`⚠️ ${label} video hikaye oluşturulamadı/yayınlanamadı, PNG hikaye yedeğine geçiliyor:`, vidErr.message);
  }

  if (!videoDone) {
    const storyPng = await renderFallbackPngFn();
    if (dryRun) {
      console.log(`[DRY RUN] ${label} PNG hikaye kartı hazır (${storyPng.length} bytes), atlandı.`);
    } else {
      const storyRes = await fbPublishStory(pageId, token, storyPng, pngFilename);
      console.log(`✅ ${label} PNG hikayesi (yedek) yayınlandı:`, JSON.stringify(storyRes));
    }
  }
}

export async function runScheduledTask(taskName, opts = {}) {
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
  const [recentPosts, scheduledPosts] =
    !dryRun && !force
      ? await Promise.all([fetchRecentPagePosts(pageId, token, 150), fetchScheduledPagePosts(pageId, token, 50)])
      : [[], []];
  const allPosts = getAllActivePosts(recentPosts, scheduledPosts);

  const doPost = mode === 'both' || mode === 'post';
  const doStory = mode === 'both' || mode === 'story';
  const ts = Date.now();

  if (taskName === 'weather') {
    const existing = allPosts.find((p) => {
      if (p.dateIso !== trNow.dateIso) return false;
      const m = p.message.toLocaleLowerCase('tr-TR');
      return (
        m.includes('#uzunköprühavadurumu') ||
        m.includes('günaydın uzunköprü') ||
        m.includes('hava durumu raporu')
      );
    });
    if (existing) {
      if (!quietIfDone) {
        const stateLabel = existing.isScheduled ? 'Facebook\'ta 08:00 için zaten planlanmış' : 'zaten paylaşılmış';
        console.log(`✅ Bugünün (${trNow.dateIso}) hava durumu ${stateLabel} (${existing.id}), tekrar atılmadı.`);
      }
      return { skipped: true, reason: 'already_published', postId: existing.id, scheduled: existing.isScheduled };
    }

    const target0800 = getIstanbulTargetUnix(trNow.dateIso, 8, 0);
    const canPreSchedule = !force && target0800 - trNow.nowUnix >= MIN_SCHEDULE_LEAD_SEC;

    const weather = await fetchUzunkopruWeather({ targetHour: trNow.hour < 8 ? 8 : null });
    console.log(
      `Hava durumu (${canPreSchedule ? '08:00:00 Ön-Planlama' : 'Canlı Yayın'}): ${weather.dateText} | ${weather.current.temp}°C (${weather.current.label})`
    );

    if (doPost) {
      const postPng = await renderWeatherCardBuffer(weather, 'post');
      if (dryRun) {
        console.log(`[DRY RUN] Hava durumu gönderi kartı hazır (${postPng.length} bytes), atlandı.`);
      } else if (canPreSchedule) {
        const postRes = await fbPostPhoto(pageId, token, postPng, {
          filename: 'uzunkopru-hava-post.png',
          message: weather.caption,
          published: false,
          scheduledPublishTime: target0800,
        });
        console.log(`⏰ Hava durumu gönderisi tam 08:00:00 TR için Facebook'a planlandı:`, postRes.post_id || postRes.id);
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
      await publishVideoStoryWithPngFallback({
        pageId,
        token,
        dryRun,
        label: 'hava durumu',
        pngFilename: 'uzunkopru-hava-story.png',
        renderVideoFn: () => renderAnimatedWeatherStoryBuffer(weather),
        renderFallbackPngFn: () => renderWeatherCardBuffer(weather, 'story'),
      });
    }
    return { skipped: false, preScheduled: canPreSchedule };
  }

  if (taskName === 'pharmacy') {
    const existing = allPosts.find((p) => {
      if (p.dateIso !== trNow.dateIso) return false;
      const m = p.message.toLocaleLowerCase('tr-TR');
      return (
        m.includes('#uzunköprünöbetçieczane') ||
        m.includes('uzunköprü nöbetçi eczane') ||
        m.includes('nöbetçi eczane |')
      );
    });
    if (existing) {
      if (!quietIfDone) {
        const stateLabel = existing.isScheduled ? 'Facebook\'ta 09:00 için zaten planlanmış' : 'zaten paylaşılmış';
        console.log(`✅ Bugünün (${trNow.dateIso}) nöbetçi eczanesi ${stateLabel} (${existing.id}), tekrar atılmadı.`);
      }
      return { skipped: true, reason: 'already_published', postId: existing.id, scheduled: existing.isScheduled };
    }

    const p = await fetchUzunkopruPharmacy();

    // Sabah 08:50 öncesinde Edirne Eczacı Odası listesi henüz dünün gece nöbetçisini gösteriyorsa 09:00 sonrasını bekle
    if (!force && trNow.hour < 9 && p.source === 'edirneeo.org.tr') {
      const prevPharmacyPost = recentPosts.find((rp) => {
        const rpDate = toIstanbulDateIso(rp.created_time);
        const msg = rp.message || '';
        return rpDate && rpDate !== trNow.dateIso && msg.includes('UZUNKÖPRÜ NÖBETÇİ ECZANE');
      });
      const firstPharmName = p.pharmacies?.[0]?.name || '';
      if (prevPharmacyPost && firstPharmName && (prevPharmacyPost.message || '').includes(firstPharmName)) {
        console.log(`⏳ Nöbet değişimi (${firstPharmName}) henüz güncellenmemiş, 09:00 sonrası tekrar denenecek.`);
        return { skipped: true, reason: 'shift_not_flipped_yet' };
      }
    }

    const target0900 = getIstanbulTargetUnix(trNow.dateIso, 9, 0);
    const canPreSchedule = !force && target0900 - trNow.nowUnix >= MIN_SCHEDULE_LEAD_SEC;

    console.log(
      `Nöbetçi Eczane (${p.source} | ${canPreSchedule ? '09:00:00 Ön-Planlama' : 'Canlı Yayın'}): ${p.pharmacies.map((x) => x.name).join(', ')} | ${p.period}`
    );

    if (doPost) {
      const postPng = await renderPharmacyCardBuffer(p, 'post');
      if (dryRun) {
        console.log(`[DRY RUN] Nöbetçi eczane gönderi kartı hazır (${postPng.length} bytes), atlandı.`);
      } else if (canPreSchedule) {
        const postRes = await fbPostPhoto(pageId, token, postPng, {
          filename: 'nobetci-eczane-post.png',
          message: p.caption,
          published: false,
          scheduledPublishTime: target0900,
        });
        console.log(`⏰ Nöbetçi eczane gönderisi tam 09:00:00 TR için Facebook'a planlandı:`, postRes.post_id || postRes.id);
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
      await publishVideoStoryWithPngFallback({
        pageId,
        token,
        dryRun,
        label: 'nöbetçi eczane',
        pngFilename: 'nobetci-eczane-story.png',
        renderVideoFn: () => renderAnimatedPharmacyStoryBuffer(p),
        renderFallbackPngFn: () => renderPharmacyCardBuffer(p, 'story'),
      });
    }
    return { skipped: false, preScheduled: canPreSchedule };
  }

  if (taskName === 'upcoming') {
    const groupData = await fetchUzunkopruGroupData();
    const nextMatch = await fetchUpcomingMatchDetails(groupData.nextMatch, groupData.standings);
    if (!nextMatch) {
      await syncMatchResultCronJob(null, { dryRun });
      console.log('Planlı yaklaşan maç bulunamadı, paylaşım atlandı.');
      return { skipped: true, reason: 'no_match' };
    }

    const matchIso = new Date((nextMatch.timestamp + 3 * 3600) * 1000).toISOString().slice(0, 10);
    const [ty, tm, td] = trNow.dateIso.split('-').map(Number);
    const [my, mm, md] = matchIso.split('-').map(Number);
    const diffDays = Math.round((Date.UTC(my, mm - 1, md) - Date.UTC(ty, tm - 1, td)) / 86400000);

    // Her gün 11:30 kontrolünde maç sonucu tetikleyicisini TFF programına otomatik eşitle
    await syncMatchResultCronJob(nextMatch, { dryRun });

    if (!force && !dryRun && diffDays !== 3 && diffDays !== 1) {
      if (!quietIfDone) {
        console.log(`ℹ️ Sıradaki Maç yalnızca maça 3 gün ve 1 gün kala (11:30 TR) paylaşılır (kalan=${diffDays} gün), atlandı.`);
      }
      return { skipped: true, reason: 'not_target_countdown_day', daysLeft: diffDays };
    }
    nextMatch.caption = buildUpcomingCaption(nextMatch, diffDays);

    // Aynı gün (Pazartesi veya Perşembe) içinde yalnızca 1 kez paylaşılmasını garanti et
    const existing = allPosts.find((p) => {
      if (p.dateIso !== trNow.dateIso) return false;
      const m = p.message.toLocaleLowerCase('tr-TR');
      return m.includes('#maçhaftası') || m.includes('maç haftası |') || m.includes('sıradaki maç');
    });
    if (existing) {
      if (!quietIfDone) {
        console.log(`✅ Bugünün (${trNow.dateIso}) ${nextMatch.week}. Hafta sıradaki maç duyurusu zaten paylaşılmış/planlanmış (${existing.id}), tekrar atılmadı.`);
      }
      return { skipped: true, reason: 'already_published', postId: existing.id, scheduled: existing.isScheduled };
    }

    const target1130 = getIstanbulTargetUnix(trNow.dateIso, 11, 30);
    const canPreSchedule = !force && (diffDays === 3 || diffDays === 1) && target1130 - trNow.nowUnix >= MIN_SCHEDULE_LEAD_SEC;

    console.log(
      `Sıradaki Maç (${nextMatch.week}. Hafta | ${canPreSchedule ? '11:30:00 Ön-Planlama' : 'Canlı Yayın'}): ${nextMatch.home.name} vs ${nextMatch.away.name} | ${nextMatch.dateShort} ${nextMatch.kickoffTime} | ${nextMatch.stadium}`
    );

    if (doPost) {
      const postPng = await renderUpcomingCardBuffer(nextMatch, 'post', { daysLeft: diffDays });
      if (dryRun) {
        console.log(`[DRY RUN] Sıradaki maç gönderi kartı hazır (${postPng.length} bytes), atlandı.`);
      } else if (canPreSchedule) {
        const postRes = await fbPostPhoto(pageId, token, postPng, {
          filename: 'siradaki-mac-post.png',
          message: nextMatch.caption,
          published: false,
          scheduledPublishTime: target1130,
        });
        console.log(`⏰ Sıradaki maç gönderisi tam 11:30:00 TR için Facebook'a planlandı:`, postRes.post_id || postRes.id);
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
      const storyPng = await renderUpcomingCardBuffer(nextMatch, 'story', { daysLeft: diffDays });
      if (dryRun) {
        console.log(`[DRY RUN] Sıradaki maç hikaye kartı hazır (${storyPng.length} bytes), atlandı.`);
      } else {
        const storyRes = await fbPublishStory(pageId, token, storyPng, 'siradaki-mac-story.png');
        console.log('✅ Sıradaki maç hikayesi yayınlandı:', JSON.stringify(storyRes));
      }
    }
    return { skipped: false, preScheduled: canPreSchedule };
  }

  if (taskName === 'standings') {
    const existing = allPosts.find((p) => {
      const ageDays = Math.abs(Date.now() - p.tsMs) / 86400000;
      return ageDays <= 4 && (p.message.includes('#PuanDurumu') || p.message.includes('HAFTALIK PUAN DURUMU'));
    });
    if (existing) {
      if (!quietIfDone) {
        console.log(`✅ Bu haftanın puan durumu zaten paylaşılmış/planlanmış (${existing.id}), tekrar atılmadı.`);
      }
      return { skipped: true, reason: 'already_published', postId: existing.id, scheduled: existing.isScheduled };
    }

    const target1000 = getIstanbulTargetUnix(trNow.dateIso, 10, 0);
    const canPreSchedule = !force && trNow.dayOfWeek === 1 && target1000 - trNow.nowUnix >= MIN_SCHEDULE_LEAD_SEC;

    const groupData = await fetchUzunkopruGroupData();
    const standings = groupData.standings;

    if (doPost) {
      const postPng = await renderStandingsCardBuffer(groupData.standings, groupData.nextMatch, 'post');
      if (dryRun) {
        console.log(`[DRY RUN] Puan durumu gönderi kartı hazır (${postPng.length} bytes), atlandı.`);
      } else if (canPreSchedule) {
        const postRes = await fbPostPhoto(pageId, token, postPng, {
          filename: 'puan-durumu-post.png',
          message: standings.caption,
          published: false,
          scheduledPublishTime: target1000,
        });
        console.log(`⏰ Puan durumu gönderisi tam 10:00:00 TR için Facebook'a planlandı:`, postRes.post_id || postRes.id);
      } else {
        const postRes = await fbPostPhoto(pageId, token, postPng, {
          filename: 'puan-durumu-post.png',
          message: standings.caption,
          published: true,
        });
        console.log('✅ Puan durumu gönderisi yayınlandı:', postRes.post_id || postRes.id);
      }
    }
    if (doStory) {
      const storyPng = await renderStandingsCardBuffer(groupData.standings, groupData.nextMatch, 'story');
      if (dryRun) {
        console.log(`[DRY RUN] Puan durumu hikaye kartı hazır (${storyPng.length} bytes), atlandı.`);
      } else {
        const storyRes = await fbPublishStory(pageId, token, storyPng, 'puan-durumu-story.png');
        console.log('✅ Puan durumu hikayesi yayınlandı:', JSON.stringify(storyRes));
      }
    }
    if (groupData.nextMatch) {
      await syncMatchResultCronJob(groupData.nextMatch, { dryRun });
    }
    return { skipped: false, preScheduled: canPreSchedule };
  }

  if (taskName === 'special') {
    const targetDate = String(opts.testDate || process.env.TEST_DATE || trNow.dateIso).trim();
    const special = getSpecialDayForDate(targetDate);
    if (!special) {
      console.log(`ℹ️ Bugün (${targetDate}) resmi/dini özel gün takviminde bulunmuyor, atlandı.`);
      return { skipped: true, reason: 'not_special_day', dateIso: targetDate };
    }

    const existing = allPosts.find((p) => {
      if (p.dateIso !== trNow.dateIso) return false;
      const m = p.message.toLocaleLowerCase('tr-TR');
      return m.includes(special.title.split('\n')[0].toLocaleLowerCase('tr-TR').slice(0, 14));
    });
    if (existing) {
      console.log(`✅ Bugünün (${targetDate}) özel gün paylaşımı zaten yapılmış (${existing.id}).`);
      return { skipped: true, reason: 'already_published', postId: existing.id };
    }

    console.log(`🇹🇷 Özel Gün (${targetDate}): ${special.tag} | ${special.title.replace(/\n/g, ' ')}`);
    if (doPost) {
      const postPng = await renderSpecialDayCardBuffer(special, 'post');
      if (dryRun) {
        console.log(`[DRY RUN] Özel gün gönderi kartı hazır (${postPng.length} bytes), atlandı.`);
      } else {
        const postRes = await fbPostPhoto(pageId, token, postPng, {
          filename: 'ozel-gun-post.png',
          message: special.caption,
          published: true,
        });
        console.log('✅ Özel gün gönderisi yayınlandı:', postRes.post_id || postRes.id);
      }
    }
    if (doStory) {
      const storyPng = await renderSpecialDayCardBuffer(special, 'story');
      if (dryRun) {
        console.log(`[DRY RUN] Özel gün hikaye kartı hazır (${storyPng.length} bytes), atlandı.`);
      } else {
        const storyRes = await fbPublishStory(pageId, token, storyPng, 'ozel-gun-story.png');
        console.log('✅ Özel gün hikayesi yayınlandı:', JSON.stringify(storyRes));
      }
    }
    return { skipped: false, tag: special.tag };
  }

  if (taskName === 'digest') {
    const existing = allPosts.find((p) => {
      if (p.dateIso !== trNow.dateIso) return false;
      const m = p.message.toLocaleLowerCase('tr-TR');
      return m.includes('#uzunköprügününözeti') || m.includes('günün özeti | uzunköprü');
    });
    if (existing) {
      console.log(`✅ Bugünün (${trNow.dateIso}) Günün Özeti bülteni zaten paylaşılmış (${existing.id}).`);
      return { skipped: true, reason: 'already_published', postId: existing.id };
    }

    let state = { published: [] };
    try {
      state = JSON.parse(fs.readFileSync('data/published-news.json', 'utf8'));
    } catch {}

    const seenTitles = new Set();
    const todaysNews = (state.published || [])
      .filter((x) => x.cardTitle && x.cardTitle !== 'SKIPPED' && toIstanbulDateIso(x.publishedAt) === trNow.dateIso)
      .reverse()
      .filter((x) => {
        const norm = String(x.cardTitle).replace(/\n/g, ' ').trim().toLocaleLowerCase('tr-TR');
        if (!norm || seenTitles.has(norm)) return false;
        seenTitles.add(norm);
        return true;
      })
      .slice(0, 5);

    if (todaysNews.length < 2) {
      console.log(`ℹ️ Bugün (${trNow.dateIso}) özet için yeterli haber yok (${todaysNews.length} < 2), akşam özeti atlandı.`);
      return { skipped: true, reason: 'not_enough_news_today', count: todaysNews.length };
    }

    const trMonths = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
    const trDays = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
    const [, mo, da] = trNow.dateIso.split('-').map(Number);
    const dateText = `${da} ${trMonths[mo - 1]} ${trDays[trNow.dayOfWeek]}`;

    const bulletsText = todaysNews
      .map((x, idx) => `${idx + 1}. ${String(x.cardTitle || x.title).replace(/\n/g, ' ')} (${x.source})`)
      .join('\n');
    const caption =
      `📰 GÜNÜN ÖZETİ | UZUNKÖPRÜ VE EDİRNE BÜLTENİ (${dateText})\n\n` +
      `Bugün sayfalarımızda öne çıkan başlıca gelişmeler:\n\n` +
      `${bulletsText}\n\n` +
      `Herkese huzurlu bir akşam dileriz.\n\n` +
      `#UzunköprüdeYaşam #UzunköprüGününÖzeti #Uzunköprü #Edirne #Gündem`;

    const postPng = await renderDailyDigestCardBuffer({ dateText, items: todaysNews });
    console.log(`📰 Akşam Günün Özeti (${todaysNews.length} başlık) kartı hazır: ${postPng.length} bytes`);
    if (dryRun) {
      console.log(`[DRY RUN] Akşam özeti atlandı.\n${caption}`);
    } else {
      const postRes = await fbPostPhoto(pageId, token, postPng, {
        filename: 'gunun-ozeti-post.png',
        message: caption,
        published: true,
      });
      console.log('✅ Akşam Günün Özeti gönderisi yayınlandı:', postRes.post_id || postRes.id);
    }
    return { skipped: false, count: todaysNews.length };
  }

  if (taskName === 'weekly-weather') {
    const existing = allPosts.find(
      (p) => p.dateIso === trNow.dateIso && (p.message || '').toLocaleLowerCase('tr-TR').includes('#haftalıkhava')
    );
    if (existing && !force) {
      console.log(`✅ Haftalık 5 günlük hava tahmini (${trNow.dateIso}) zaten paylaşılmış (${existing.id}).`);
      return { skipped: true, reason: 'already_published', postId: existing.id };
    }

    const weekly = await fetchUzunkopruWeeklyWeather();
    const postPng = await renderWeeklyWeatherCardBuffer(weekly);
    console.log(`🌾 Haftalık 5 Günlük Hava & Tarım kartı hazır (${weekly.rangeText}): ${postPng.length} bytes`);
    if (dryRun) {
      console.log(`[DRY RUN] Haftalık hava kartı atlandı.\n${weekly.caption}`);
    } else {
      const postRes = await fbPostPhoto(pageId, token, postPng, {
        filename: 'haftalik-hava-tarim-post.png',
        message: weekly.caption,
        published: true,
      });
      console.log('✅ Haftalık 5 Günlük Hava & Tarım gönderisi yayınlandı:', postRes.post_id || postRes.id);
    }
    return { skipped: false, rangeText: weekly.rangeText };
  }

  throw new Error(`Bilinmeyen görev: ${taskName}`);
}

export async function runDailyWatchdog(opts = {}) {
  const dryRun = opts.dryRun ?? process.env.DRY_RUN === 'true';
  const pageId = opts.pageId || process.env.FB_PAGE_ID;
  const token = opts.token || process.env.FB_PAGE_ACCESS_TOKEN;
  if (dryRun || !pageId || !token) return;

  const tr = getIstanbulNow();

  // Sıkılaştırılmış dar telafi pencereleri (öğleden sonra asla tetiklenmez; yalnızca kendi saat dilimi içinde sigorta görevi görür):
  // 1) Hava Durumu: Günde 1 kez 08:00 (telafi penceresi sadece 08:15 - 08:55)
  if (tr.hour === 8 && tr.minute >= 15 && tr.minute <= 55) {
    try {
      await runScheduledTask('weather', { ...opts, quietIfDone: true });
    } catch (err) {
      console.warn('[Watchdog] Hava durumu telafi uyarısı:', err.message);
    }
  }

  // 2) Nöbetçi Eczane: Günde 1 kez 09:00 (telafi penceresi sadece 09:15 - 09:55)
  if (tr.hour === 9 && tr.minute >= 15 && tr.minute <= 55) {
    try {
      await runScheduledTask('pharmacy', { ...opts, quietIfDone: true });
    } catch (err) {
      console.warn('[Watchdog] Nöbetçi eczane telafi uyarısı:', err.message);
    }
  }

  // 3) Maç Duyurusu: Maça 3 & 1 gün kala 11:30 (telafi penceresi sadece 11:35 - 11:55)
  if (tr.hour === 11 && tr.minute >= 35 && tr.minute <= 55) {
    try {
      await runScheduledTask('upcoming', { ...opts, quietIfDone: true });
    } catch (err) {
      console.warn('[Watchdog] Sıradaki maç telafi uyarısı:', err.message);
    }
  }

  // 4) Haftalık Puan Durumu: Sadece Pazartesi (1) 10:00 (telafi penceresi sadece 10:15 - 10:55)
  if (tr.dayOfWeek === 1 && tr.hour === 10 && tr.minute >= 15 && tr.minute <= 55) {
    try {
      await runScheduledTask('standings', { ...opts, quietIfDone: true });
    } catch (err) {
      console.warn('[Watchdog] Puan durumu telafi uyarısı:', err.message);
    }
  }
}

export async function dedupeTodayCards(opts = {}) {
  const pageId = opts.pageId || process.env.FB_PAGE_ID;
  const token = opts.token || process.env.FB_PAGE_ACCESS_TOKEN;
  const dryRun = opts.dryRun ?? process.env.DRY_RUN === 'true';
  if (!pageId || !token) throw new Error('FB_PAGE_ID veya FB_PAGE_ACCESS_TOKEN eksik!');

  const trNow = getIstanbulNow();
  const recent = await fetchRecentPagePosts(pageId, token, 150);
  const todays = recent
    .map((p) => ({
      id: p.id,
      message: p.message || '',
      lower: (p.message || '').toLocaleLowerCase('tr-TR'),
      createdTime: p.created_time,
      dateIso: toIstanbulDateIso(p.created_time),
      tsMs: Date.parse(String(p.created_time || '').replace(/([+-]\d{2})(\d{2})$/, '$1:$2')) || 0,
    }))
    .filter((p) => p.dateIso === trNow.dateIso)
    .sort((a, b) => a.tsMs - b.tsMs); // Eskiden yeniye sırala (ilk sabah paylaşımını koru)

  const groups = [
    {
      label: 'Hava Durumu',
      keepMax: 1,
      match: (m) => m.includes('#uzunköprühavadurumu') || m.includes('günaydın uzunköprü') || m.includes('hava durumu raporu'),
    },
    {
      label: 'Nöbetçi Eczane',
      keepMax: 1,
      match: (m) => m.includes('#uzunköprünöbetçieczane') || m.includes('uzunköprü nöbetçi eczane') || m.includes('nöbetçi eczane |'),
    },
    {
      label: 'Sıradaki Maç',
      // Sadece Pazartesi (1) ve Perşembe (4) günleri 1 adet kalabilir; diğer günlerde atılmışsa tamamı silinir
      keepMax: trNow.dayOfWeek === 1 || trNow.dayOfWeek === 4 ? 1 : 0,
      match: (m) => m.includes('#maçhaftası') || m.includes('maç haftası |') || m.includes('sıradaki maç'),
    },
  ];

  let deletedCount = 0;
  for (const g of groups) {
    const items = todays.filter((p) => g.match(p.lower));
    console.log(`🔎 Bugün (${trNow.dateIso}) "${g.label}" bulunan gönderi sayısı: ${items.length} (izin verilen: ${g.keepMax})`);
    const toDelete = items.slice(g.keepMax);
    for (const dup of toDelete) {
      if (dryRun) {
        console.log(`[DRY RUN] Silinecek mükerrer ${g.label}: ${dup.id} (${dup.createdTime})`);
        continue;
      }
      const delRes = await fetchWithRetry(
        `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(dup.id)}?access_token=${encodeURIComponent(token)}`,
        { method: 'DELETE' },
        2
      );
      const delData = await delRes.json().catch(() => ({}));
      if (delRes.ok && delData.success !== false) {
        deletedCount++;
        console.log(`🗑️ Mükerrer ${g.label} gönderisi silindi: ${dup.id} (${dup.createdTime})`);
      } else {
        console.warn(`⚠️ Silinemedi (${dup.id}): ${JSON.stringify(delData)}`);
      }
    }
  }
  console.log(`✅ Mükerrer temizliği tamamlandı. Silinen fazla gönderi sayısı: ${deletedCount}`);
  return { deletedCount };
}

// Doğrudan CLI üzerinden çağrıldığında çalıştır
const cliTask = process.argv[2];
if (cliTask && ['weather', 'weekly-weather', 'pharmacy', 'upcoming', 'standings', 'special', 'digest', 'dedupe'].includes(cliTask)) {
  const workflowKey = `daily-task-${cliTask}`;
  const runId = process.env.GITHUB_RUN_ID || '';
  const fn = cliTask === 'dedupe' || process.env.MODE === 'dedupe' ? () => dedupeTodayCards() : () => runScheduledTask(cliTask);
  (async () => {
    await verifyFacebookTokenHealth({
      pageId: process.env.FB_PAGE_ID,
      token: process.env.FB_PAGE_ACCESS_TOKEN,
      workflowKey: 'fb-token-health',
      runId,
    });
    const res = await fn();
    await resolveAutomationIssue({ workflowKey });
    return res;
  })().catch(async (err) => {
    console.error('❌ Hata:', err.message);
    await reportAutomationIssue({
      workflowKey,
      title: `${cliTask} otomasyonu hata verdi`,
      errorMessage: err.stack || err.message,
      runId,
    });
    process.exit(1);
  });
}