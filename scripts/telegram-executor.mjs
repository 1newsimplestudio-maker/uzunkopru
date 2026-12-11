// 7/24 Telegram Yapay Zeka Komuta Yürütücüsü (Uzunköprü'de Yaşam)
// Telefondan gönderilen fotoğraf, video, YouTube/haber linki, metin duyurusu, sesli Reels üretimi,
// son gönderi düzenleme/silme, durum raporu ve otomasyon tetikleme komutlarını işler.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fetchRecentPagePosts, fetchScheduledPagePosts, toIstanbulDateIso, unixToIstanbulDateIso } from './daily-tasks.mjs';
import { renderNewsCardBuffer } from '../api/_lib/newsCard.js';

const GRAPH_VERSION = 'v22.0';
const appUrl = (process.env.APP_URL || 'https://uzunkoprudeyasam.vercel.app').replace(/\/$/, '');
const pageId = (process.env.FB_PAGE_ID || '').trim();
const fbToken = (process.env.FB_PAGE_ACCESS_TOKEN || '').trim();
const tgToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
const adminChatId = (process.env.TELEGRAM_ADMIN_CHAT_ID || '').trim();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function tgSendMessage(text, chatId = adminChatId) {
  if (!tgToken || !chatId) return;
  await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: String(text).slice(0, 4000),
      disable_web_page_preview: false,
    }),
  }).catch(() => {});
}

function parseScheduleUnix(raw) {
  if (!raw || raw === 'false' || raw === 'now') return null;
  const unix = /^\d{9,11}$/.test(String(raw).trim()) ? Number(raw) : Math.floor(new Date(raw).getTime() / 1000);
  const nowUnix = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(unix) || unix < nowUnix + 600) return null;
  return unix;
}

function formatTrUnix(unixSec) {
  return new Date((Number(unixSec) + 3 * 3600) * 1000).toISOString().replace('T', ' ').slice(0, 16) + ' TR';
}

function getGeminiKeys() {
  return [
    ...new Set(
      [process.env.GEMINI_FB_API_KEY, process.env.GEMINI_API_KEY]
        .flatMap((s) => String(s || '').split(','))
        .map((k) => k.trim())
        .filter(Boolean)
    ),
  ];
}

function parseJsonClean(rawText) {
  const cleaned = String(rawText || '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const first = cleaned.indexOf('{');
    const last = cleaned.lastIndexOf('}');
    if (first >= 0 && last > first) {
      return JSON.parse(cleaned.slice(first, last + 1));
    }
    throw new Error('Geçersiz JSON formatı');
  }
}

async function callGeminiJson(prompt, temperature = 0.35) {
  const keys = getGeminiKeys();
  if (keys.length === 0) throw new Error('GEMINI_API_KEY tanımlı değil.');

  const models = ['gemini-2.5-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash-lite'];
  const errors = [];

  for (const model of models) {
    for (const key of keys) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { temperature, responseMimeType: 'application/json' },
            }),
            signal: AbortSignal.timeout(40000),
          }
        );
        const data = await res.json();
        const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        if (!res.ok || !raw) {
          throw new Error(`${model}: ${data?.error?.message || `HTTP ${res.status}`}`);
        }
        return parseJsonClean(raw);
      } catch (err) {
        errors.push(err.message);
        console.warn('Gemini JSON uyarısı:', err.message);
      }
    }
  }
  throw new Error(`Yapay zeka yanıtı üretilemedi (${errors[0] || 'tüm anahtarlar denendi'}).`);
}

function sanitizeCaption(str = '') {
  return String(str)
    .replace(/#UzunköprüydeYaşam/gi, '#UzunköprüdeYaşam')
    .replace(/[^.!?\n]*(detaylar|ayrıntılar|gelişmeler)\s+(haberimizde|yazımızda|linkte|sitemizde)[^.!?\n]*[.!?]?/gi, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function downloadTelegramFile(fileId) {
  const metaRes = await fetch(`https://api.telegram.org/bot${tgToken}/getFile?file_id=${encodeURIComponent(fileId)}`);
  const meta = await metaRes.json();
  if (!meta.ok || !meta.result?.file_path) {
    throw new Error(`Telegram dosyası alınamadı: ${meta.description || 'file_path yok'}`);
  }
  const fileUrl = `https://api.telegram.org/file/bot${tgToken}/${meta.result.file_path}`;
  const binRes = await fetch(fileUrl);
  if (!binRes.ok) throw new Error(`Telegram dosya indirme hatası: HTTP ${binRes.status}`);
  return {
    buffer: Buffer.from(await binRes.arrayBuffer()),
    filePath: meta.result.file_path,
  };
}

function getImageDimensions(buf, mime) {
  try {
    if (mime === 'image/png' && buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50) {
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    }
    if (mime === 'image/jpeg' && buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
      let offset = 2;
      while (offset + 9 < buf.length) {
        if (buf[offset] !== 0xff) {
          offset++;
          continue;
        }
        const marker = buf[offset + 1];
        if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
          return { height: buf.readUInt16BE(offset + 5), width: buf.readUInt16BE(offset + 7) };
        }
        const segLen = buf.readUInt16BE(offset + 2);
        if (segLen < 2) break;
        offset += 2 + segLen;
      }
    }
  } catch {}
  return { width: 0, height: 0 };
}

function ensureJpegOrPngBuffer(buf) {
  // WebP ("RIFF....WEBP") ise ffmpeg ile yüksek kaliteli JPEG'e dönüştür
  if (buf.length > 16 && buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP') {
    const tmpIn = path.join(os.tmpdir(), `tg_in_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.webp`);
    const tmpOut = path.join(os.tmpdir(), `tg_out_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.jpg`);
    try {
      fs.writeFileSync(tmpIn, buf);
      execFileSync('ffmpeg', ['-y', '-i', tmpIn, '-q:v', '2', tmpOut], { stdio: 'ignore' });
      const out = fs.readFileSync(tmpOut);
      return { buffer: out, mime: 'image/jpeg', ext: 'jpg', ...getImageDimensions(out, 'image/jpeg') };
    } finally {
      try { fs.unlinkSync(tmpIn); } catch {}
      try { fs.unlinkSync(tmpOut); } catch {}
    }
  }
  const isPng = buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50;
  const mime = isPng ? 'image/png' : 'image/jpeg';
  return { buffer: buf, mime, ext: isPng ? 'png' : 'jpg', ...getImageDimensions(buf, mime) };
}

async function fbPublishMultiPhotos(images, caption, scheduleUnix = null, includeStory = true, storyCardBuf = null) {
  if (images.length <= 1) {
    return fbPublishPhoto(images[0].buffer, images[0].mime, caption, scheduleUnix, includeStory, storyCardBuf);
  }

  const cleanCaption = sanitizeCaption(caption);
  const mediaIds = [];
  for (let i = 0; i < images.length; i++) {
    const im = images[i];
    const uForm = new FormData();
    uForm.append('access_token', fbToken);
    uForm.append('published', 'false');
    uForm.append('source', new Blob([im.buffer], { type: im.mime }), im.mime === 'image/png' ? `photo_${i}.png` : `photo_${i}.jpg`);
    const uRes = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/photos`, {
      method: 'POST',
      body: uForm,
    });
    const uData = await uRes.json();
    if (uRes.ok && uData?.id) {
      mediaIds.push(uData.id);
    }
  }

  if (mediaIds.length === 0) {
    throw new Error('Albüm fotoğrafları Facebook sunucusuna yüklenemedi.');
  }

  const feedParams = new URLSearchParams();
  feedParams.set('access_token', fbToken);
  feedParams.set('message', cleanCaption);
  mediaIds.forEach((mid, idx) => {
    feedParams.set(`attached_media[${idx}]`, JSON.stringify({ media_fbid: mid }));
  });
  if (scheduleUnix) {
    feedParams.set('published', 'false');
    feedParams.set('scheduled_publish_time', String(scheduleUnix));
  } else {
    feedParams.set('published', 'true');
  }

  const fRes = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/feed`, {
    method: 'POST',
    body: feedParams,
  });
  const fData = await fRes.json();
  if (!fRes.ok || fData.error) {
    throw new Error(`Çoklu fotoğraf paylaşım hatası: ${fData?.error?.message || fRes.status}`);
  }

  const postId = fData.id;
  let storyOk = false;
  if (!scheduleUnix && includeStory) {
    try {
      const sBuf = storyCardBuf || images[0].buffer;
      const sMime = storyCardBuf ? 'image/png' : images[0].mime;
      const sForm = new FormData();
      sForm.append('access_token', fbToken);
      sForm.append('published', 'false');
      sForm.append('source', new Blob([sBuf], { type: sMime }), sMime === 'image/png' ? 'story.png' : 'story.jpg');
      const upRes = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/photos`, {
        method: 'POST',
        body: sForm,
      });
      const upData = await upRes.json();
      if (upData?.id) {
        await sleep(2200);
        const stParams = new URLSearchParams({ photo_id: upData.id, access_token: fbToken });
        const stRes = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/photo_stories`, {
          method: 'POST',
          body: stParams,
        });
        const stData = await stRes.json();
        storyOk = Boolean(stRes.ok && !stData.error);
      }
    } catch {}
  }

  const shortId = String(postId).split('_').pop();
  return {
    postId,
    photoCount: mediaIds.length,
    storyOk,
    permalink: `https://www.facebook.com/uzunkoprudeyasam/posts/${shortId}`,
  };
}

async function fbPublishPhoto(imgBuf, mime, caption, scheduleUnix = null, includeStory = true, storyCardBuf = null) {
  const cleanCaption = sanitizeCaption(caption);
  const form = new FormData();
  form.append('access_token', fbToken);
  form.append('source', new Blob([imgBuf], { type: mime }), mime === 'image/png' ? 'post.png' : 'post.jpg');
  if (cleanCaption) form.append('message', cleanCaption);
  if (scheduleUnix) {
    form.append('published', 'false');
    form.append('scheduled_publish_time', String(scheduleUnix));
  } else {
    form.append('published', 'true');
  }

  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/photos`, {
    method: 'POST',
    body: form,
  });
  const data = await res.json();
  if (!res.ok || data.error) {
    throw new Error(`Facebook fotoğraf paylaşım hatası: ${data?.error?.message || res.status}`);
  }

  const postId = data.post_id || data.id;
  let storyOk = false;

  if (!scheduleUnix && includeStory) {
    try {
      const sBuf = storyCardBuf || imgBuf;
      const sMime = storyCardBuf ? 'image/png' : mime;
      const sForm = new FormData();
      sForm.append('access_token', fbToken);
      sForm.append('published', 'false');
      sForm.append('source', new Blob([sBuf], { type: sMime }), sMime === 'image/png' ? 'story.png' : 'story.jpg');
      const upRes = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/photos`, {
        method: 'POST',
        body: sForm,
      });
      const upData = await upRes.json();
      if (upData?.id) {
        await sleep(2200);
        const stParams = new URLSearchParams({ photo_id: upData.id, access_token: fbToken });
        const stRes = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/photo_stories`, {
          method: 'POST',
          body: stParams,
        });
        const stData = await stRes.json();
        storyOk = Boolean(stRes.ok && !stData.error);
      }
    } catch (err) {
      console.warn('Hikaye uyarısı:', err.message);
    }
  }

  const shortId = String(postId).split('_').pop();
  return {
    postId,
    storyOk,
    permalink: `https://www.facebook.com/uzunkoprudeyasam/posts/${shortId}`,
  };
}

async function fbPublishVideo(mp4Buf, description, scheduleUnix = null) {
  const cleanDesc = sanitizeCaption(description);
  const form = new FormData();
  form.append('access_token', fbToken);
  form.append('description', cleanDesc);
  if (scheduleUnix) {
    form.append('published', 'false');
    form.append('scheduled_publish_time', String(scheduleUnix));
  } else {
    form.append('published', 'true');
  }
  form.append('source', new Blob([mp4Buf], { type: 'video/mp4' }), 'uzunkopru-video.mp4');

  const res = await fetch(`https://graph-video.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/videos`, {
    method: 'POST',
    body: form,
  });
  const data = await res.json();
  if (!res.ok || data.error || !data.id) {
    throw new Error(`Facebook video yükleme hatası: ${data?.error?.message || JSON.stringify(data)}`);
  }
  return {
    videoId: data.id,
    permalink: `https://www.facebook.com/${pageId}/videos/${data.id}/`,
  };
}

async function fetchBrandedNewsCard(cardSpec, type = 'post') {
  return renderNewsCardBuffer({
    title: cardSpec.title || 'Uzunköprü Gündem',
    subtitle: cardSpec.subtitle || '',
    tag: cardSpec.tag || '',
    accent: cardSpec.accent || 'red',
    type,
  });
}

async function scrapeWebArticle(targetUrl) {
  const res = await fetch(targetUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      'Accept-Language': 'tr-TR,tr;q=0.9',
    },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`Haber sayfası açılamadı (HTTP ${res.status})`);
  const html = await res.text();

  const getMeta = (prop) => {
    const m1 = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']+)["']`, 'i'));
    if (m1) return m1[1];
    const m2 = html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${prop}["']`, 'i'));
    return m2 ? m2[1] : '';
  };

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = (getMeta('og:title') || (titleMatch ? titleMatch[1] : '')).replace(/<[^>]+>/g, '').trim();
  const desc = getMeta('og:description') || getMeta('description') || '';

  // Yan bar / "Diğer Duyurular" / alt bilgi alanlarını haber gövdesinden ayır
  let mainSection = html;
  const otherIdx = mainSection.indexOf('Diğer Duyurular');
  if (otherIdx > 0) mainSection = mainSection.slice(0, otherIdx);

  // Haberin içindeki tüm gerçek galeri ve içerik fotoğraflarını topla (statik logo ve küçük thumbnail'leri ele)
  const candidateUrls = [];
  const pushImg = (rawUrl) => {
    if (!rawUrl) return;
    try {
      const full = new URL(rawUrl.replace(/&amp;/g, '&').trim(), targetUrl).toString();
      if (!/^https?:\/\//i.test(full)) return;
      if (/logo|avatar|favicon|icon|placeholder|uzunkopru-osb_png|\.(?:293x180|300x225|150x150|100x100)\./i.test(full)) return;
      if (!candidateUrls.includes(full)) candidateUrls.push(full);
    } catch {}
  };

  // 1. Öncelik: Galeri tam boy bağlantıları (data-gallery-item-image vb.)
  for (const m of mainSection.matchAll(/<a[^>]+href=["']([^"']+\.(?:jpe?g|png|webp)(?:\?[^"']*)?)["'][^>]*>/gi)) {
    pushImg(m[1]);
  }
  // 2. Öncelik: İçerik <img> etiketleri (nav/header/footer hariç gövde içi)
  const bodyOnly = mainSection
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<(?:nav|header|footer|aside)[\s\S]*?<\/(?:nav|header|footer|aside)>/gi, '');

  for (const m of bodyOnly.matchAll(/<img[^>]+(?:data-src|src)=["']([^"']+\.(?:jpe?g|png|webp)(?:\?[^"']*)?)["'][^>]*>/gi)) {
    pushImg(m[1]);
  }
  // 3. Öncelik: og:image / twitter:image
  pushImg(getMeta('og:image'));
  pushImg(getMeta('twitter:image'));

  const pMatches = [...bodyOnly.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)];
  const paragraphs = pMatches
    .map((m) => m[1].replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((t) => t.length >= 35 && !/çerez|cookie|tüm hakları|yasal uyarı/i.test(t))
    .slice(0, 22);

  return {
    title,
    desc,
    bodyText: paragraphs.join('\n\n').slice(0, 3600),
    imageUrls: candidateUrls.slice(0, 8),
  };
}

function downloadExternalVideoWithYtDlp(videoUrl) {
  // yt-dlp yoksa hızlıca indir
  const ytBin = path.join(os.tmpdir(), 'yt-dlp');
  if (!fs.existsSync(ytBin)) {
    execFileSync('curl', ['-sSL', 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp', '-o', ytBin]);
    fs.chmodSync(ytBin, 0o755);
  }
  let metaTitle = '';
  let metaDesc = '';
  try {
    const infoRaw = execFileSync(ytBin, ['--dump-single-json', '--no-playlist', videoUrl], {
      encoding: 'utf8',
      maxBuffer: 15 * 1024 * 1024,
    });
    const info = JSON.parse(infoRaw);
    metaTitle = info.title || '';
    metaDesc = (info.description || '').slice(0, 1200);
  } catch {}

  const outMp4 = path.join(os.tmpdir(), `uzk_dl_${Date.now()}.mp4`);
  execFileSync(
    ytBin,
    [
      '--no-playlist',
      '-f',
      'bestvideo[height<=1080][ext=mp4]+bestaudio[ext=m4a]/best[height<=1080][ext=mp4]/best',
      '--merge-output-format',
      'mp4',
      '-o',
      outMp4,
      videoUrl,
    ],
    { stdio: 'inherit' }
  );
  return { outMp4, metaTitle, metaDesc };
}

async function main() {
  const b64 = process.env.PAYLOAD_B64 || '';
  if (!b64) throw new Error('PAYLOAD_B64 boş.');
  const cmd = JSON.parse(Buffer.from(b64, 'base64').toString('utf8'));
  const action = cmd.action;
  const scheduleUnix = parseScheduleUnix(cmd.scheduleAt);
  const includeStory = cmd.includeStory !== false;

  console.log('📩 Yürütülen Telegram komutu:', JSON.stringify({ ...cmd, fileId: cmd.fileId ? '***' : undefined }));

  // 1) FOTOĞRAF PAYLAŞIMI
  if (action === 'publish_photo') {
    const dl = await downloadTelegramFile(cmd.fileId);
    const img = ensureJpegOrPngBuffer(dl.buffer);

    let caption = cmd.userText || '';
    let storyCardBuf = null;
    if (!cmd.keepExactText) {
      const ai = await callGeminiJson(`Sen Edirne "Uzunköprü'de Yaşam" Facebook sayfasının baş editörüsün.
Yönetici telefondan bir fotoğraf gönderdi ve şu notu yazdı:
"${cmd.userText || 'Uzunköprü’den güncel kare'}"

Kurallar:
1. Yöneticinin notundaki bilgileri eksiksiz koruyarak, samimi, akıcı, doğru Türkçe ile profesyonel bir Facebook paylaşım metni ("caption") hazırla.
2. ASLA "detaylar haberimizde / linkte" yazma, uydurma bilgi ekleme.
3. Sonuna #UzunköprüdeYaşam #Uzunköprü #Edirne ve konuyla ilgili 2-3 etiket ekle.
4. Ayrıca hikaye kartı için kısa "cardTitle" (max 58 kr), "cardSubtitle" (max 95 kr), "tag" (HABER / DUYURU / UZUNKÖPRÜ / ETKİNLİK) ve "accent" (red / navy / gold / green) üret.

JSON döndür:
{"caption":"...","cardTitle":"...","cardSubtitle":"...","tag":"...","accent":"navy"}`);
      caption = ai.caption || caption;
    }

    const pub = await fbPublishPhoto(img.buffer, img.mime, caption, scheduleUnix, includeStory, storyCardBuf);
    if (scheduleUnix) {
      await tgSendMessage(`🗓️ Fotoğraflı gönderiniz Facebook'a planlandı!\n⏰ Yayın Zamanı: ${formatTrUnix(scheduleUnix)}\n🆔 ID: ${pub.postId}\n\n📝 Açıklama:\n${sanitizeCaption(caption)}`);
    } else {
      await tgSendMessage(`✅ Fotoğrafınız Facebook Sayfasında${pub.storyOk ? ' ve Hikayede' : ''} paylaşıldı!\n🔗 ${pub.permalink}\n\n📝 Açıklama:\n${sanitizeCaption(caption)}`);
    }
    return;
  }

  // 2) VİDEO PAYLAŞIMI (Telegram'dan yüklenen video VEYA YouTube / harici video linki)
  if (action === 'publish_video') {
    let mp4Buf;
    let videoContext = cmd.userText || '';
    let tmpMp4 = null;

    try {
      if (cmd.fileId) {
        const dl = await downloadTelegramFile(cmd.fileId);
        mp4Buf = dl.buffer;
      } else if (cmd.url) {
        const ytdl = downloadExternalVideoWithYtDlp(cmd.url);
        tmpMp4 = ytdl.outMp4;
        mp4Buf = fs.readFileSync(tmpMp4);
        videoContext = `Video Başlığı: ${ytdl.metaTitle}\nVideo Açıklaması: ${ytdl.metaDesc}\nYönetici Notu: ${cmd.userText || ''}`;
      } else {
        throw new Error('Video dosyası veya video linki bulunamadı.');
      }

      let caption = cmd.userText || '';
      if (!cmd.keepExactText) {
        const ai = await callGeminiJson(`Sen "Uzunköprü'de Yaşam" Facebook sayfasının editörüsün.
Aşağıdaki video bilgisine ve yönetici notuna göre Facebook'ta videonun üstünde yer alacak kısa, etkileyici, samimi bir Türkçe açıklama metni ve #UzunköprüdeYaşam #Uzunköprü #Edirne etiketleri hazırla. Uydurma bilgi ekleme, "detaylar haberimizde" yazma.

BİLGİ:
${videoContext}

JSON döndür: {"caption":"..."}`);
        caption = ai.caption || caption;
      }

      const pub = await fbPublishVideo(mp4Buf, caption, scheduleUnix);
      if (scheduleUnix) {
        await tgSendMessage(`🗓️ Videonuz (Full HD) Facebook'a planlandı!\n⏰ Yayın Zamanı: ${formatTrUnix(scheduleUnix)}\n🆔 Video ID: ${pub.videoId}\n\n📝 Açıklama:\n${sanitizeCaption(caption)}`);
      } else {
        await tgSendMessage(`🎬 Videonuz doğrudan Facebook'a yüklendi ve yayına alındı!\n🔗 ${pub.permalink}\n\n📝 Açıklama:\n${sanitizeCaption(caption)}`);
      }
    } finally {
      if (tmpMp4) {
        try { fs.unlinkSync(tmpMp4); } catch {}
      }
    }
    return;
  }

  // 3) HABER LİNKİ ÖZGÜNLEŞTİRİP PAYLAŞMA
  if (action === 'publish_link') {
    if (!cmd.url) throw new Error('Paylaşılacak haber linki bulunamadı.');
    const scraped = await scrapeWebArticle(cmd.url);
    const ai = await callGeminiJson(`Sen Edirne "Uzunköprü'de Yaşam" yerel medya sayfasının baş editörüsün.
Aşağıdaki kaynak haberi %100 özgünleştirerek, tüm somut 5N1K detaylarını (isim, tarih, saat, yer, rakamlar) eksiksiz koruyarak yeniden yaz.
KESİN YASAK: "Detaylar haberimizde", "Ayrıntılar linkte" gibi ifadeler ASLA kullanma.
Yönetici ek notu: "${cmd.userText || ''}"

KAYNAK BAŞLIK: ${scraped.title}
KAYNAK ÖZET: ${scraped.desc}
KAYNAK METİN:
${scraped.bodyText}

JSON döndür:
{
  "caption": "2-4 kısa paragraflık tam Facebook haber metni + sonunda #UzunköprüdeYaşam #Uzunköprü #Edirne etiketleri",
  "cardTitle": "Kart başlığı (max 62 karakter)",
  "cardSubtitle": "Kart alt özeti (max 105 karakter)",
  "tag": "HABER veya DUYURU veya SPOR",
  "accent": "red veya navy veya gold veya green"
}`);

    const validImages = [];
    const seenSizes = new Set();
    for (const imgUrl of scraped.imageUrls || []) {
      if (validImages.length >= 6) break;
      try {
        const imgRes = await fetch(imgUrl, {
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0' },
          signal: AbortSignal.timeout(12000),
        });
        if (!imgRes.ok) continue;
        const rawBuf = Buffer.from(await imgRes.arrayBuffer());
        if (rawBuf.length < 16000 || seenSizes.has(rawBuf.length)) continue;
        const conv = ensureJpegOrPngBuffer(rawBuf);
        if (conv.width >= 520 && conv.height >= 300) {
          seenSizes.add(rawBuf.length);
          validImages.push({ buffer: conv.buffer, mime: conv.mime });
        }
      } catch {}
    }

    if (validImages.length === 0) {
      const cardBuf = await fetchBrandedNewsCard(
        { title: ai.cardTitle, subtitle: ai.cardSubtitle, tag: ai.tag, accent: ai.accent },
        'post'
      );
      validImages.push({ buffer: cardBuf, mime: 'image/png' });
    }

    const storyBuf =
      includeStory && !scheduleUnix
        ? await fetchBrandedNewsCard({ title: ai.cardTitle, subtitle: ai.cardSubtitle, tag: ai.tag, accent: ai.accent }, 'story').catch(() => null)
        : null;

    const pub = await fbPublishMultiPhotos(validImages, ai.caption, scheduleUnix, includeStory, storyBuf);
    const photoCountLabel = validImages.length > 1 ? ` (${validImages.length} fotoğraflı albüm olarak)` : ' fotoğrafıyla birlikte';
    if (scheduleUnix) {
      await tgSendMessage(`🗓️ Haber özgünleştirildi${photoCountLabel} ve Facebook'a planlandı!\n⏰ Yayın: ${formatTrUnix(scheduleUnix)}\n\n📝 Metin:\n${sanitizeCaption(ai.caption)}`);
    } else {
      await tgSendMessage(`✅ Haber özgünleştirilip${photoCountLabel} Facebook Sayfasında${pub.storyOk ? ' ve Hikayede' : ''} paylaşıldı!\n🔗 ${pub.permalink}\n\n📝 Metin:\n${sanitizeCaption(ai.caption)}`);
    }
    return;
  }

  // 4) FOTOĞRAFSIZ METİN DUYURUSU / KART PAYLAŞIMI
  if (action === 'publish_text_card') {
    const ai = await callGeminiJson(`Sen "Uzunköprü'de Yaşam" sayfasının baş editörüsün.
Yöneticinin ilettiği bilgiyi hem kurumsal görsel karta hem de Facebook gönderi metnine dönüştür:
"${cmd.userText}"

Kurallar:
- Yöneticinin verdiği hiçbir bilgiyi bozma, uydurma detay ekleme, "detaylar haberimizde" yazma.
- Eğer yönetici "metni aynen kullan" dediyse caption alanında metni koru.
- Sonuna #UzunköprüdeYaşam #Uzunköprü #Edirne etiketlerini ekle.

JSON döndür:
{
  "cardTitle": "Görsel kart ana başlığı (max 60 karakter, vurucu)",
  "cardSubtitle": "Görsel kart alt açıklaması (max 105 karakter)",
  "tag": "DUYURU veya SON DAKİKA veya HABER veya VEFA",
  "accent": "red veya navy veya gold veya green",
  "caption": "Facebook gönderi açıklama metni + etiketler"
}`);

    const [postBuf, storyBuf] = await Promise.all([
      fetchBrandedNewsCard({ title: ai.cardTitle, subtitle: ai.cardSubtitle, tag: ai.tag, accent: ai.accent }, 'post'),
      includeStory && !scheduleUnix
        ? fetchBrandedNewsCard({ title: ai.cardTitle, subtitle: ai.cardSubtitle, tag: ai.tag, accent: ai.accent }, 'story').catch(() => null)
        : Promise.resolve(null),
    ]);

    const finalCaption = cmd.keepExactText ? cmd.userText : ai.caption;
    const pub = await fbPublishPhoto(postBuf, 'image/png', finalCaption, scheduleUnix, includeStory, storyBuf);
    if (scheduleUnix) {
      await tgSendMessage(`🗓️ Duyuru kartınız hazırlanıp Facebook'a planlandı!\n⏰ Yayın: ${formatTrUnix(scheduleUnix)}\n\n📝 Metin:\n${sanitizeCaption(finalCaption)}`);
    } else {
      await tgSendMessage(`✅ Özel tasarım duyuru kartınız Facebook Sayfasında${pub.storyOk ? ' ve Hikayede' : ''} paylaşıldı!\n🔗 ${pub.permalink}\n\n📝 Metin:\n${sanitizeCaption(finalCaption)}`);
    }
    return;
  }

  // 5) SESLİ REELS VİDEOSU ÜRETİMİ VE PLANLAMA / PAYLAŞIM
  if (action === 'create_reel') {
    const rType = cmd.reelType || (cmd.customTopic ? 'custom_topic' : 'daily_digest');
    const res = spawnSync('node', ['scripts/auto-reels.mjs'], {
      stdio: 'inherit',
      env: {
        ...process.env,
        REEL_TYPE: rType,
        CUSTOM_TOPIC: cmd.customTopic || '',
        VOICEOVER: cmd.voiceover === false ? 'false' : 'true',
        VOICE_GENDER: cmd.voiceGender || 'male',
        SCHEDULE_AT: cmd.scheduleAt || '',
        NOTIFY_TELEGRAM: 'true',
        DRY_RUN: cmd.dryRun ? 'true' : 'false',
      },
    });
    if (res.status !== 0) {
      throw new Error(`Reels üretim süreci hata kodu ile sonlandı (${res.status})`);
    }
    return;
  }

  // 6) GÖNDERİ DÜZENLEME
  if (action === 'edit_post') {
    const recent = await fetchRecentPagePosts(pageId, fbToken, 80);
    if (recent.length === 0) throw new Error('Düzenlenecek gönderi bulunamadı.');

    let target = null;
    if (cmd.searchKeyword) {
      const kw = cmd.searchKeyword.toLocaleLowerCase('tr-TR');
      target = recent.find((p) => (p.message || '').toLocaleLowerCase('tr-TR').includes(kw)) || null;
      if (!target) {
        throw new Error(`Son 80 gönderi içinde "${cmd.searchKeyword}" ifadesini içeren bir paylaşım bulunamadı.`);
      }
    } else if (cmd.targetIndex && cmd.targetIndex >= 1 && cmd.targetIndex <= recent.length) {
      target = recent[cmd.targetIndex - 1];
    } else {
      target = recent[0];
    }

    const ai = await callGeminiJson(`Aşağıdaki mevcut Facebook gönderi metnini yöneticinin talimatına göre düzenle.
MEVCUT METİN:
${target.message || ''}

YÖNETİCİ TALİMATI:
${cmd.userText}

Sadece güncellenmiş tam metni JSON olarak döndür: {"updatedMessage":"..."}`, 0.2);

    const newMsg = sanitizeCaption(ai.updatedMessage);
    const upRes = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(target.id)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ message: newMsg, access_token: fbToken }),
    });
    const upData = await upRes.json();
    if (!upRes.ok || upData.error) {
      throw new Error(`Gönderi güncellenemedi: ${upData?.error?.message || upRes.status}`);
    }
    const shortId = String(target.id).split('_').pop();
    await tgSendMessage(`✏️ Gönderi başarıyla güncellendi!\n🔗 https://www.facebook.com/uzunkoprudeyasam/posts/${shortId}\n\n📝 Yeni Metin:\n${newMsg}`);
    return;
  }

  // 7) GÖNDERİ SİLME
  if (action === 'delete_post') {
    const [recent, scheduled] = await Promise.all([
      fetchRecentPagePosts(pageId, fbToken, 80),
      fetchScheduledPagePosts(pageId, fbToken, 30),
    ]);
    const pool = cmd.fromScheduled ? scheduled : recent;
    if (pool.length === 0) throw new Error('Silinecek gönderi bulunamadı.');

    let target = null;
    if (cmd.searchKeyword) {
      const kw = cmd.searchKeyword.toLocaleLowerCase('tr-TR');
      target = pool.find((p) => (p.message || '').toLocaleLowerCase('tr-TR').includes(kw)) || null;
      if (!target) {
        console.log(`ℹ️ "${cmd.searchKeyword}" ifadesini içeren aktif gönderi bulunamadı (zaten silinmiş olabilir).`);
        if (!cmd.silent) {
          await tgSendMessage(`ℹ️ Son ${pool.length} gönderi içinde "${cmd.searchKeyword}" ifadesini içeren paylaşım bulunamadı (zaten kaldırılmış).`);
        }
        return;
      }
    } else if (cmd.targetIndex && cmd.targetIndex >= 1 && cmd.targetIndex <= pool.length) {
      target = pool[cmd.targetIndex - 1];
    } else {
      target = pool[0];
    }

    const preview = (target.message || '(Görsel/Video paylaşımı)').replace(/\s+/g, ' ').slice(0, 140);
    console.log(`🗑️ Silinen Gönderi ID: ${target.id} | Önizleme: "${preview}"`);
    const delRes = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(target.id)}?access_token=${encodeURIComponent(fbToken)}`,
      { method: 'DELETE' }
    );
    const delData = await delRes.json().catch(() => ({}));
    if (!delRes.ok || delData.error) {
      throw new Error(`Gönderi silinemedi: ${delData?.error?.message || delRes.status}`);
    }
    console.log(`✅ Gönderi başarıyla silindi: ${target.id}`);
    if (!cmd.silent) {
      await tgSendMessage(`🗑️ Gönderi Facebook sayfasından silindi!\n🆔 ${target.id}\n📄 Silinen İçerik: "${preview}..."`);
    }
    return;
  }

  // 8) SAYFA DURUMU & PLANLI GÖNDERİ RAPORU
  if (action === 'page_status') {
    const [recent, scheduled] = await Promise.all([
      fetchRecentPagePosts(pageId, fbToken, 40),
      fetchScheduledPagePosts(pageId, fbToken, 20),
    ]);
    const todayIso = toIstanbulDateIso(new Date().toISOString());
    const todays = recent.filter((p) => toIstanbulDateIso(p.created_time) === todayIso);

    const lines = [
      `📊 Uzunköprü'de Yaşam — Canlı Sayfa Raporu`,
      `📅 Bugün (${todayIso}) paylaşılan gönderi: ${todays.length} adet`,
      '',
      '🕒 Son 5 Paylaşım:',
    ];
    recent.slice(0, 5).forEach((p, i) => {
      const trTime = new Date(Date.parse(p.created_time) + 3 * 3600 * 1000).toISOString().replace('T', ' ').slice(5, 16);
      const snippet = (p.message || '(Medya)').replace(/\s+/g, ' ').slice(0, 68);
      lines.push(`${i + 1}. [${trTime}] ${snippet}...`);
    });

    lines.push('', `🗓️ Sırada Bekleyen Planlı Gönderiler (${scheduled.length} adet):`);
    if (scheduled.length === 0) {
      lines.push('• Planlı bekleyen gönderi yok.');
    } else {
      scheduled
        .sort((a, b) => Number(a.scheduled_publish_time || 0) - Number(b.scheduled_publish_time || 0))
        .slice(0, 6)
        .forEach((s, i) => {
          const snippet = (s.message || '(Planlı Reels/Medya)').replace(/\s+/g, ' ').slice(0, 62);
          lines.push(`${i + 1}. [${formatTrUnix(s.scheduled_publish_time)}] ${snippet}...`);
        });
    }

    await tgSendMessage(lines.join('\n'));
    return;
  }

  // 9) OTOMASYON TETİKLEME (Haber taraması / Hava durumu / Eczane / Puan durumu / Sıradaki maç)
  if (action === 'run_automation') {
    const target = cmd.automationName || 'auto-news';
    let scriptArgs = ['scripts/auto-news.mjs'];
    let extraEnv = {};

    if (target === 'fb-monitor') scriptArgs = ['scripts/fb-pages-monitor.mjs'];
    else if (target === 'weather') { scriptArgs = ['scripts/daily-tasks.mjs', 'weather']; extraEnv = { FORCE: cmd.force ? 'true' : 'false' }; }
    else if (target === 'pharmacy') { scriptArgs = ['scripts/daily-tasks.mjs', 'pharmacy']; extraEnv = { FORCE: cmd.force ? 'true' : 'false' }; }
    else if (target === 'upcoming') { scriptArgs = ['scripts/daily-tasks.mjs', 'upcoming']; extraEnv = { FORCE: 'true' }; }
    else if (target === 'standings') { scriptArgs = ['scripts/daily-tasks.mjs', 'standings']; extraEnv = { FORCE: cmd.force ? 'true' : 'false' }; }
    else if (target === 'horoscope') { scriptArgs = ['scripts/weekly-horoscope.mjs']; extraEnv = { FORCE: cmd.force ? 'true' : 'false' }; }
    else if (target === 'dedupe') { scriptArgs = ['scripts/daily-tasks.mjs', 'dedupe']; }

    const run = spawnSync('node', scriptArgs, {
      encoding: 'utf8',
      env: { ...process.env, ...extraEnv },
    });
    const tail = ((run.stdout || '') + '\n' + (run.stderr || ''))
      .split(/\r?\n/)
      .filter((l) => l.trim() && (l.includes('✅') || l.includes('⏰') || l.includes('🗑️') || l.includes('Yeni') || l.includes('atlandı')))
      .slice(-8)
      .join('\n');

    if (run.status !== 0) {
      throw new Error(`Görev hatası (${target}): ${(run.stderr || run.stdout || '').slice(-350)}`);
    }
    await tgSendMessage(`⚙️ "${target}" otomasyonu çalıştırıldı!\n\n${tail || '✅ İşlem başarıyla tamamlandı.'}`);
    return;
  }

  await tgSendMessage(`ℹ️ Tanımlanamayan işlem türü: ${action}`);
}

main().catch(async (err) => {
  console.error('❌ Telegram Komut Hatası:', err);
  await tgSendMessage(`❌ İşlem sırasında bir hata oluştu:\n${err.message}`);
  process.exit(1);
});
