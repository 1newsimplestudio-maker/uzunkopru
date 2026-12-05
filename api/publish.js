import { fetchUzunkopruWeather } from './_lib/weather.js';
import { renderWeatherCardBuffer } from './_lib/card.js';

const GRAPH_VERSION = 'v22.0';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function isAuthorized(req) {
  const expected = process.env.CRON_SECRET;
  if (!expected) {
    return { ok: false, reason: 'Vercel Environment Variables içinde CRON_SECRET tanımlı değil.' };
  }

  const authHeader = req.headers?.authorization || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const headerSecret = (req.headers?.['x-cron-secret'] || '').toString().trim();
  const querySecret = (req.query?.secret || '').toString().trim();
  const bodySecret = typeof req.body === 'object' && req.body?.secret ? String(req.body.secret).trim() : '';

  const provided = bearer || headerSecret || querySecret || bodySecret;
  if (provided && provided === expected) {
    return { ok: true };
  }

  return { ok: false, reason: 'Yetkisiz istek: CRON_SECRET eşleşmedi.' };
}

async function fbPostPhoto(pageId, token, pngBuffer, { message, published = true }) {
  const form = new FormData();
  form.append('source', new Blob([pngBuffer], { type: 'image/png' }), published ? 'uzunkopru-post.png' : 'uzunkopru-story.png');
  form.append('published', published ? 'true' : 'false');
  if (message) form.append('message', message);
  form.append('access_token', token);

  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${pageId}/photos`, {
    method: 'POST',
    body: form,
  });
  const data = await res.json();
  if (!res.ok || data.error) {
    throw new Error(`Facebook fotoğraf yükleme hatası: ${data?.error?.message || `HTTP ${res.status}`}`);
  }
  return data;
}

async function fbPublishPhotoStory(pageId, token, pngBuffer) {
  // Adım 1: Hikaye görselini yayınlanmamış (published=false) olarak yükle
  const uploaded = await fbPostPhoto(pageId, token, pngBuffer, { published: false });
  const photoId = uploaded.id;
  if (!photoId) {
    throw new Error('Hikaye için photo_id alınamadı.');
  }

  // Meta CDN'in görseli işlemesi için kısa bekleme
  await sleep(2500);

  // Adım 2: photo_stories uç noktasına hikaye olarak yayınla (geçici hata olursa 1 kez tekrar dene)
  const publishOnce = async () => {
    const params = new URLSearchParams({
      photo_id: photoId,
      access_token: token,
    });
    const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${pageId}/photo_stories`, {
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
  try {
    const auth = isAuthorized(req);
    if (!auth.ok) {
      return res.status(401).json({ ok: false, error: auth.reason });
    }

    const mode = (req.query?.mode || req.body?.mode || 'both').toString();
    const dryRun = req.query?.dryRun === '1' || req.body?.dryRun === true;

    const pageId = process.env.FB_PAGE_ID;
    const token = process.env.FB_PAGE_ACCESS_TOKEN;

    if (!dryRun && (!pageId || !token)) {
      return res.status(400).json({
        ok: false,
        error: 'FB_PAGE_ID veya FB_PAGE_ACCESS_TOKEN tanımlı değil. Lütfen Vercel Environment Variables kısmından ekleyin.',
      });
    }

    const weather = await fetchUzunkopruWeather();
    const shouldPost = mode === 'both' || mode === 'post';
    const shouldStory = mode === 'both' || mode === 'story';

    const results = {
      ok: true,
      dryRun,
      mode,
      date: weather.dateText,
      temp: `${weather.current.temp}°C (${weather.current.label})`,
      post: null,
      story: null,
    };

    if (shouldPost) {
      const postPng = await renderWeatherCardBuffer(weather, 'post');
      if (dryRun) {
        results.post = { status: 'dry-run', bytes: postPng.length };
      } else {
        const postRes = await fbPostPhoto(pageId, token, postPng, {
          message: weather.caption,
          published: true,
        });
        results.post = { status: 'published', id: postRes.post_id || postRes.id };
      }
    }

    if (shouldStory) {
      const storyPng = await renderWeatherCardBuffer(weather, 'story');
      if (dryRun) {
        results.story = { status: 'dry-run', bytes: storyPng.length };
      } else {
        const storyRes = await fbPublishPhotoStory(pageId, token, storyPng);
        results.story = { status: 'published', photoId: storyRes.photoId, postId: storyRes.post_id || null };
      }
    }

    return res.status(200).json(results);
  } catch (err) {
    console.error('[api/publish] Error:', err);
    return res.status(500).json({
      ok: false,
      error: err?.message || 'Paylaşım sırasında bir hata oluştu.',
    });
  }
}
