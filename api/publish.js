// Bağımsız Vercel Cloud Cron & Manuel Yayın Uç Noktası (08:00 Hava Durumu & 09:00 Nöbetçi Eczane)
// 1) GH_DISPATCH_TOKEN tanımlıysa GitHub workflow_dispatch API'sini tetikler (~3 sn'de başlar)
// 2) FB_PAGE_ID + FB_PAGE_ACCESS_TOKEN tanımlıysa mükerrer kontrolü yapıp doğrudan Vercel'den paylaşır
import { fetchUzunkopruWeather } from './_lib/weather.js';
import { renderWeatherCardBuffer } from './_lib/card.js';
import { fetchUzunkopruPharmacy } from './_lib/pharmacy.js';
import { renderPharmacyCardBuffer } from './_lib/pharmacyCard.js';

const GRAPH_VERSION = 'v22.0';
const GH_REPO = '1newsimplestudio-maker/uzunkopru';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function getIstanbulDateIso(ms = Date.now()) {
  return new Date(ms + 3 * 3600 * 1000).toISOString().slice(0, 10);
}

function parseFbDateIso(dateStr) {
  const normalized = String(dateStr || '').replace(/([+-]\d{2})(\d{2})$/, '$1:$2');
  const ms = Date.parse(normalized);
  if (Number.isNaN(ms)) return '';
  return getIstanbulDateIso(ms);
}

function isAuthorized(req) {
  const expected = (process.env.CRON_SECRET || '').trim();
  if (!expected) {
    const ua = String(req.headers?.['user-agent'] || '');
    if (ua.includes('vercel-cron/')) return { ok: true };
    return { ok: false, reason: 'Vercel Environment Variables içinde CRON_SECRET tanımlı değil.' };
  }

  const authHeader = String(req.headers?.authorization || '');
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const headerSecret = String(req.headers?.['x-cron-secret'] || '').trim();
  const querySecret = String(req.query?.secret || '').trim();
  const bodySecret = typeof req.body === 'object' && req.body?.secret ? String(req.body.secret).trim() : '';

  const provided = bearer || headerSecret || querySecret || bodySecret;
  if (provided && provided === expected) return { ok: true };
  return { ok: false, reason: 'Yetkisiz istek: CRON_SECRET eşleşmedi.' };
}

async function triggerGithubWorkflow(ghToken, workflowFile, mode = 'both', dryRun = false) {
  const res = await fetch(`https://api.github.com/repos/${GH_REPO}/actions/workflows/${workflowFile}/dispatches`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${ghToken}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'UzunkoprudeYasam-VercelCron/1.0',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ref: 'main', inputs: { mode, dry_run: dryRun } }),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`GitHub dispatch hatası (${workflowFile}): HTTP ${res.status} ${txt}`);
  }
  return { dispatched: workflowFile };
}

async function fetchAllActiveFbPosts(pageId, token) {
  const urls = [
    `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/published_posts?fields=id,message,created_time&limit=100&access_token=${encodeURIComponent(token)}`,
    `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/scheduled_posts?fields=id,message,scheduled_publish_time,created_time&limit=50&access_token=${encodeURIComponent(token)}`,
  ];
  const [pubRes, schedRes] = await Promise.allSettled(urls.map((u) => fetch(u).then((r) => r.json())));
  const pub = (pubRes.status === 'fulfilled' && Array.isArray(pubRes.value?.data) ? pubRes.value.data : []).map((p) => ({
    id: p.id,
    message: p.message || '',
    dateIso: parseFbDateIso(p.created_time),
  }));
  const sched = (schedRes.status === 'fulfilled' && Array.isArray(schedRes.value?.data) ? schedRes.value.data : []).map((s) => ({
    id: s.id,
    message: s.message || '',
    dateIso: s.scheduled_publish_time
      ? getIstanbulDateIso(Number(s.scheduled_publish_time) * 1000)
      : parseFbDateIso(s.created_time),
  }));
  return [...sched, ...pub];
}

async function fbPostPhoto(pageId, token, pngBuffer, { filename, message, published = true }) {
  const form = new FormData();
  form.append('source', new Blob([pngBuffer], { type: 'image/png' }), filename);
  form.append('published', published ? 'true' : 'false');
  if (message) form.append('message', message);
  form.append('access_token', token);

  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/photos`, {
    method: 'POST',
    body: form,
  });
  const data = await res.json();
  if (!res.ok || data.error) {
    throw new Error(`Facebook fotoğraf yükleme hatası: ${data?.error?.message || `HTTP ${res.status}`}`);
  }
  return data;
}

async function fbPublishPhotoStory(pageId, token, pngBuffer, filename) {
  const uploaded = await fbPostPhoto(pageId, token, pngBuffer, { filename, published: false });
  const photoId = uploaded.id;
  if (!photoId) throw new Error('Hikaye için photo_id alınamadı.');
  await sleep(2500);

  const publishOnce = async () => {
    const params = new URLSearchParams({ photo_id: photoId, access_token: token });
    const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/photo_stories`, {
      method: 'POST',
      body: params,
    });
    const data = await res.json();
    return { ok: res.ok && !data.error, status: res.status, data };
  };

  let attempt = await publishOnce();
  if (!attempt.ok) {
    await sleep(3000);
    attempt = await publishOnce();
  }
  if (!attempt.ok) {
    throw new Error(`Facebook hikaye yayınlama hatası: ${attempt.data?.error?.message || `HTTP ${attempt.status}`}`);
  }
  return { photoId, ...attempt.data };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const ghToken = (process.env.GH_DISPATCH_TOKEN || '').trim();
    const pageId = (process.env.FB_PAGE_ID || '').trim();
    const token = (process.env.FB_PAGE_ACCESS_TOKEN || '').trim();
    const dryRun = req.query?.dryRun === '1' || req.body?.dryRun === true;

    if (!dryRun && !ghToken && (!pageId || !token)) {
      const ua = String(req.headers?.['user-agent'] || '');
      if (ua.includes('vercel-cron/')) {
        return res.status(200).json({
          ok: true,
          skipped: 'vercel_env_not_configured',
          note: 'Birincil zamanlama GitHub + Meta scheduled_publish_time üzerinden aktif.',
        });
      }
    }

    const auth = isAuthorized(req);
    if (!auth.ok) {
      return res.status(401).json({ ok: false, error: auth.reason });
    }

    const trHour = new Date(Date.now() + 3 * 3600 * 1000).getUTCHours();
    const task = String(req.query?.task || req.body?.task || (trHour >= 9 ? 'pharmacy' : 'weather'));
    const mode = String(req.query?.mode || req.body?.mode || 'both');
    const force = req.query?.force === '1' || req.body?.force === true;
    const todayIso = getIstanbulDateIso();

    if (ghToken && !dryRun) {
      const wf = task === 'pharmacy' ? 'daily-pharmacy.yml' : 'daily-weather.yml';
      const out = await triggerGithubWorkflow(ghToken, wf, mode, dryRun);
      return res.status(200).json({ ok: true, via: 'github_dispatch', ...out });
    }

    if (!dryRun && (!pageId || !token)) {
      return res.status(400).json({
        ok: false,
        error: 'FB_PAGE_ID veya FB_PAGE_ACCESS_TOKEN tanımlı değil.',
      });
    }

    const activePosts = !dryRun && !force ? await fetchAllActiveFbPosts(pageId, token) : [];
    const shouldPost = mode === 'both' || mode === 'post';
    const shouldStory = mode === 'both' || mode === 'story';

    if (task === 'pharmacy') {
      const dup = activePosts.find(
        (p) => p.dateIso === todayIso && (p.message.includes('#UzunköprüNöbetçiEczane') || p.message.includes('UZUNKÖPRÜ NÖBETÇİ ECZANE'))
      );
      if (dup) return res.status(200).json({ ok: true, task, skipped: 'already_published_or_scheduled', id: dup.id });

      const pharmacy = await fetchUzunkopruPharmacy();
      const results = { ok: true, dryRun, task, mode, post: null, story: null };
      if (shouldPost) {
        const postPng = await renderPharmacyCardBuffer(pharmacy, 'post');
        results.post = dryRun
          ? { status: 'dry-run', bytes: postPng.length }
          : {
              status: 'published',
              id: (await fbPostPhoto(pageId, token, postPng, { filename: 'nobetci-eczane-post.png', message: pharmacy.caption, published: true })).id,
            };
      }
      if (shouldStory) {
        const storyPng = await renderPharmacyCardBuffer(pharmacy, 'story');
        results.story = dryRun
          ? { status: 'dry-run', bytes: storyPng.length }
          : await fbPublishPhotoStory(pageId, token, storyPng, 'nobetci-eczane-story.png');
      }
      return res.status(200).json(results);
    }

    const dup = activePosts.find(
      (p) => p.dateIso === todayIso && (p.message.includes('#UzunköprüHavaDurumu') || p.message.includes('Günaydın Uzunköprü!'))
    );
    if (dup) return res.status(200).json({ ok: true, task: 'weather', skipped: 'already_published_or_scheduled', id: dup.id });

    const weather = await fetchUzunkopruWeather();
    const results = {
      ok: true,
      dryRun,
      task: 'weather',
      mode,
      date: weather.dateText,
      temp: `${weather.current.temp}°C (${weather.current.label})`,
      post: null,
      story: null,
    };

    if (shouldPost) {
      const postPng = await renderWeatherCardBuffer(weather, 'post');
      results.post = dryRun
        ? { status: 'dry-run', bytes: postPng.length }
        : {
            status: 'published',
            id: (await fbPostPhoto(pageId, token, postPng, { filename: 'uzunkopru-hava-post.png', message: weather.caption, published: true })).id,
          };
    }
    if (shouldStory) {
      const storyPng = await renderWeatherCardBuffer(weather, 'story');
      results.story = dryRun
        ? { status: 'dry-run', bytes: storyPng.length }
        : await fbPublishPhotoStory(pageId, token, storyPng, 'uzunkopru-hava-story.png');
    }

    return res.status(200).json(results);
  } catch (err) {
    console.error('[api/publish] Error:', err);
    return res.status(500).json({ ok: false, error: err?.message || 'Paylaşım sırasında hata oluştu.' });
  }
}
