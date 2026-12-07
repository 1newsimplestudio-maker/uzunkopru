// Bağımsız Vercel Cloud Cron Yedek Tetikleyicisi (08:00 Hava Durumu & 09:00 Nöbetçi Eczane)
// GitHub Actions on:schedule gecikse bile:
//   A) GH_DISPATCH_TOKEN tanımlıysa GitHub workflow_dispatch API'sini tetikler (~3 sn'de başlar)
//   B) FB_PAGE_ID + FB_PAGE_ACCESS_TOKEN tanımlıysa mükerrer kontrolü yapıp doğrudan Vercel'den paylaşır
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
  const secret = (process.env.CRON_SECRET || '').trim();
  if (!secret) {
    // Henüz Vercel Env Var girilmemişse yalnızca Vercel iç cron user-agent çağrısına izin ver (veya env eksik dönecek)
    const ua = String(req.headers?.['user-agent'] || '');
    return ua.includes('vercel-cron/');
  }
  const auth = String(req.headers?.authorization || '');
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const querySecret = String(req.query?.secret || '').trim();
  return (bearer && bearer === secret) || (querySecret && querySecret === secret);
}

async function triggerGithubWorkflow(ghToken, workflowFile) {
  const res = await fetch(`https://api.github.com/repos/${GH_REPO}/actions/workflows/${workflowFile}/dispatches`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${ghToken}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'UzunkoprudeYasam-VercelCron/1.0',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ref: 'main', inputs: { mode: 'both', dry_run: false } }),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`GitHub dispatch hatası (${workflowFile}): HTTP ${res.status} ${txt}`);
  }
  return { dispatched: workflowFile };
}

async function fetchAllActiveFbPosts(pageId, token) {
  const urls = [
    `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/published_posts?fields=id,message,created_time&limit=20&access_token=${encodeURIComponent(token)}`,
    `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/scheduled_posts?fields=id,message,scheduled_publish_time,created_time&limit=20&access_token=${encodeURIComponent(token)}`,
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

async function fbPostPhoto(pageId, token, pngBuffer, { filename, message, published }) {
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
  if (!res.ok || data.error) throw new Error(data?.error?.message || `HTTP ${res.status}`);
  return data;
}

async function fbPublishStory(pageId, token, pngBuffer, filename) {
  const uploaded = await fbPostPhoto(pageId, token, pngBuffer, { filename, published: false });
  await sleep(2200);
  const params = new URLSearchParams({ photo_id: uploaded.id, access_token: token });
  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/photo_stories`, {
    method: 'POST',
    body: params,
  });
  const data = await res.json();
  if (!res.ok || data.error) throw new Error(data?.error?.message || `HTTP ${res.status}`);
  return { photoId: uploaded.id, postId: data.post_id || uploaded.id };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const ghToken = (process.env.GH_DISPATCH_TOKEN || '').trim();
  const pageId = (process.env.FB_PAGE_ID || '').trim();
  const fbToken = (process.env.FB_PAGE_ACCESS_TOKEN || '').trim();

  if (!ghToken && (!pageId || !fbToken)) {
    return res.status(200).json({
      ok: true,
      skipped: 'vercel_env_not_configured',
      note: 'Birincil zamanlama GitHub + Meta scheduled_publish_time üzerinden aktif. Vercel yedeği için FB_PAGE_ID, FB_PAGE_ACCESS_TOKEN ve CRON_SECRET eklenebilir.',
    });
  }

  if (!isAuthorized(req)) {
    return res.status(401).json({ ok: false, error: 'Yetkisiz cron isteği.' });
  }

  try {
    const trHour = new Date(Date.now() + 3 * 3600 * 1000).getUTCHours();
    const task = String(req.query?.task || (trHour >= 9 ? 'pharmacy' : 'weather'));
    const todayIso = getIstanbulDateIso();

    if (ghToken) {
      const wf = task === 'pharmacy' ? 'daily-pharmacy.yml' : 'daily-weather.yml';
      const out = await triggerGithubWorkflow(ghToken, wf);
      return res.status(200).json({ ok: true, via: 'github_dispatch', ...out });
    }

    const activePosts = await fetchAllActiveFbPosts(pageId, fbToken);

    if (task === 'weather') {
      const dup = activePosts.find(
        (p) => p.dateIso === todayIso && (p.message.includes('#UzunköprüHavaDurumu') || p.message.includes('Günaydın Uzunköprü!'))
      );
      if (dup) return res.status(200).json({ ok: true, skipped: 'already_published_or_scheduled', id: dup.id });

      const weather = await fetchUzunkopruWeather();
      const [postPng, storyPng] = await Promise.all([
        renderWeatherCardBuffer(weather, 'post'),
        renderWeatherCardBuffer(weather, 'story'),
      ]);
      const postRes = await fbPostPhoto(pageId, fbToken, postPng, {
        filename: 'uzunkopru-hava-post.png',
        message: weather.caption,
        published: true,
      });
      const storyRes = await fbPublishStory(pageId, fbToken, storyPng, 'uzunkopru-hava-story.png');
      return res.status(200).json({ ok: true, task, postId: postRes.post_id || postRes.id, story: storyRes });
    }

    if (task === 'pharmacy') {
      const dup = activePosts.find(
        (p) => p.dateIso === todayIso && (p.message.includes('#UzunköprüNöbetçiEczane') || p.message.includes('UZUNKÖPRÜ NÖBETÇİ ECZANE'))
      );
      if (dup) return res.status(200).json({ ok: true, skipped: 'already_published_or_scheduled', id: dup.id });

      const pharmacy = await fetchUzunkopruPharmacy();
      const [postPng, storyPng] = await Promise.all([
        renderPharmacyCardBuffer(pharmacy, 'post'),
        renderPharmacyCardBuffer(pharmacy, 'story'),
      ]);
      const postRes = await fbPostPhoto(pageId, fbToken, postPng, {
        filename: 'nobetci-eczane-post.png',
        message: pharmacy.caption,
        published: true,
      });
      const storyRes = await fbPublishStory(pageId, fbToken, storyPng, 'nobetci-eczane-story.png');
      return res.status(200).json({ ok: true, task, postId: postRes.post_id || postRes.id, story: storyRes });
    }

    return res.status(400).json({ ok: false, error: `Bilinmeyen görev: ${task}` });
  } catch (err) {
    console.error('[api/cron] Error:', err);
    return res.status(500).json({ ok: false, error: err?.message || 'Cron hatası' });
  }
}
