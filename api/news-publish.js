// Manuel Tek Tıkla Facebook Haber Gönderisi & Hikaye Yayınlayıcı
import { renderNewsCardBuffer } from './_lib/newsCard.js';

const GRAPH_VERSION = 'v22.0';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fbPostPhoto(pageId, token, pngBuffer, { message, published }) {
  const form = new FormData();
  form.append(
    'source',
    new Blob([pngBuffer], { type: 'image/png' }),
    published ? 'uzunkopru-haber-post.png' : 'uzunkopru-haber-story.png'
  );
  form.append('published', published ? 'true' : 'false');
  if (message) form.append('message', message);
  form.append('access_token', token);

  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/photos`, {
    method: 'POST',
    body: form,
  });
  const data = await res.json();
  if (!res.ok || data.error) {
    throw new Error(`Facebook fotoğraf yükleme hatası: ${data?.error?.message || res.status}`);
  }
  return data;
}

async function fbPublishStory(pageId, token, pngBuffer) {
  const uploaded = await fbPostPhoto(pageId, token, pngBuffer, { published: false });
  await sleep(2200);

  const publishOnce = async () => {
    const params = new URLSearchParams({ photo_id: uploaded.id, access_token: token });
    const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/photo_stories`, {
      method: 'POST',
      body: params,
    });
    const data = await res.json();
    return { ok: res.ok && !data.error, status: res.status, data };
  };

  let attempt = await publishOnce();
  if (!attempt.ok) {
    await sleep(2500);
    attempt = await publishOnce();
  }
  if (!attempt.ok) {
    throw new Error(`Facebook hikaye yayın hatası: ${attempt.data?.error?.message || attempt.status}`);
  }
  return { photoId: uploaded.id, postId: attempt.data.post_id || uploaded.id };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Sadece POST isteği kabul edilir.' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const title = String(body.title || '').trim();
    const subtitle = String(body.subtitle || '').trim();
    const tag = String(body.tag || '').trim();
    const accent = String(body.accent || 'red').trim();
    const message = String(body.message || '').trim();
    const mode = ['both', 'post', 'story'].includes(body.mode) ? body.mode : 'both';

    if (!title) {
      return res.status(400).json({ ok: false, error: 'Haber başlığı boş olamaz.' });
    }

    const headerPin = String(req.headers['x-admin-pin'] || '').trim();
    const headerPageId = String(req.headers['x-fb-page-id'] || '').trim();
    const headerFbToken = String(req.headers['x-fb-token'] || '').trim();

    const serverPageId = String(process.env.FB_PAGE_ID || '').trim();
    const serverFbToken = String(process.env.FB_PAGE_ACCESS_TOKEN || '').trim();
    const serverPin = String(process.env.ADMIN_PIN || '').trim();

    let pageId = '';
    let fbToken = '';

    if (headerFbToken) {
      pageId = headerPageId || serverPageId || '1502659112923714';
      fbToken = headerFbToken;
    } else if (serverPageId && serverFbToken) {
      if (!serverPin) {
        return res.status(403).json({
          ok: false,
          error: 'Güvenlik için sunucuda ADMIN_PIN tanımlı olmalı veya Yayın Ayarları üzerinden token girilmelidir.',
        });
      }
      if (headerPin !== serverPin) {
        return res.status(401).json({ ok: false, error: 'Yönetici PIN kodu hatalı.' });
      }
      pageId = serverPageId;
      fbToken = serverFbToken;
    } else {
      return res.status(400).json({
        ok: false,
        error: 'Facebook bağlantı bilgileri eksik. Lütfen "Yayın Ayarları" bölümünden Facebook Sayfa Token bilginizi girin.',
      });
    }

    const result = {
      ok: true,
      mode,
      postId: null,
      storyId: null,
      pageUrl: 'https://www.facebook.com/uzunkoprudeyasam/',
    };

    const doPost = mode === 'both' || mode === 'post';
    const doStory = mode === 'both' || mode === 'story';

    if (doPost) {
      const postPng = await renderNewsCardBuffer({ title, subtitle, tag, accent, type: 'post' });
      const postRes = await fbPostPhoto(pageId, fbToken, postPng, {
        message: message || `${title}\n\n${subtitle}\n\n#Uzunköprü #UzunköprüdeYaşam #Edirne`,
        published: true,
      });
      result.postId = postRes.post_id || postRes.id;
    }

    if (doStory) {
      const storyPng = await renderNewsCardBuffer({ title, subtitle, tag, accent, type: 'story' });
      const storyRes = await fbPublishStory(pageId, fbToken, storyPng);
      result.storyId = storyRes.postId || storyRes.photoId;
    }

    return res.status(200).json(result);
  } catch (err) {
    console.error('[api/news-publish] Error:', err);
    return res.status(500).json({ ok: false, error: err?.message || 'Facebook paylaşımı başarısız oldu.' });
  }
}
