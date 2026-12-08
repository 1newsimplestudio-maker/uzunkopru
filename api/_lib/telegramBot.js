import crypto from 'node:crypto';
import { TG_ENCRYPTED_VAULT } from './tgVaultData.js';

const GH_REPO = '1newsimplestudio-maker/uzunkopru';
const recentUpdateIds = new Set();

function decryptVault(secretHeader) {
  if (!secretHeader || typeof secretHeader !== 'string' || secretHeader.length < 32) {
    return null;
  }
  try {
    const encKey = crypto.createHash('sha256').update(`enc:${secretHeader}`, 'utf8').digest();
    const macKey = crypto.createHash('sha256').update(`mac:${secretHeader}`, 'utf8').digest();
    const iv = Buffer.from(TG_ENCRYPTED_VAULT.iv, 'base64');
    const tag = Buffer.from(TG_ENCRYPTED_VAULT.tag, 'base64');
    const data = Buffer.from(TG_ENCRYPTED_VAULT.data, 'base64');

    const computedMac = crypto.createHmac('sha256', macKey).update(iv).update(data).digest();
    if (computedMac.length !== tag.length || !crypto.timingSafeEqual(computedMac, tag)) {
      return null;
    }

    const decipher = crypto.createDecipheriv('aes-256-cbc', encKey, iv);
    const jsonStr = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
    return JSON.parse(jsonStr);
  } catch {
    return null;
  }
}

async function tgApi(tgToken, method, body) {
  const res = await fetch(`https://api.telegram.org/bot${tgToken}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return res.json().catch(() => ({}));
}

function getTrNowLabel() {
  const tr = new Date(Date.now() + 3 * 3600 * 1000);
  const days = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  const iso = tr.toISOString().replace('Z', '+03:00');
  return `${iso.slice(0, 16)} (${days[tr.getUTCDay()]}) [UTC+03:00]`;
}

function buildWelcomeGuide() {
  return [
    "🌉 Merhaba Mert Bey! Uzunköprü'de Yaşam 7/24 Yapay Zeka Komuta Asistanınız aktif.",
    '',
    'Bilgisayarınız kapalıyken bile bana doğal Türkçe yazarak şu işlemleri yaptırabilirsiniz:',
    '',
    '📸 Fotoğraf + Kısa Not Gönderin:',
    '• Fotoğraf atıp altına "Atatürk Caddesi\'nde çalışma başladı, haberleştirip paylaş" yazın (Sayfa + Hikayede paylaşır).',
    '• "Bu fotoğrafı yarın saat 10:30\'a planla" yazarak ileri tarihe kurabilirsiniz.',
    '',
    '🎬 Video veya YouTube Linki Gönderin:',
    '• Telefondan video gönderin veya YouTube linki yapıştırıp "Kısa açıklamayla paylaş" yazın (1080p indirip doğrudan Facebook\'a yükler).',
    '',
    '🔗 Haber Linki Gönderin:',
    '• Herhangi bir haber sitesi linkini atın; tam metni ve fotoğrafı çekip özgünleştirerek paylaşır.',
    '',
    '📝 Fotoğrafsız Duyuru Kartı:',
    '• "Cumhuriyet Mahallesi\'nde 17:00\'ye kadar su kesintisi var, duyuru kartı yapıp paylaş" yazın.',
    '',
    '🎙️ Sesli Reels Videosu Ürettirin:',
    '• "Uzunköprü Telli Çeşme tarihi hakkında sesli Reels yap ve yarın 11:00\'e planla" (veya kadın spiker için "kadın sesli") yazın; videoyu üretip hem buraya atar hem Facebook\'a yükler.',
    '',
    '✏️ Yönetim & Kontrol Komutları:',
    '• "Bugün neler paylaşıldı?" / "/durum"',
    '• "Son gönderiyi sil"',
    '• "Son gönderideki saati 15:00 olarak düzelt"',
    '• "Haber taramasını şimdi çalıştır"',
  ].join('\n');
}

async function classifyWithGemini(geminiKey, ctx) {
  const prompt = `Sen "Uzunköprü'de Yaşam" Facebook sayfasının 7/24 Telegram Yapay Zeka Yönetici Asistanısın.
Şu anki Türkiye zamanı: ${getTrNowLabel()}

Yöneticiden gelen Telegram mesajı bilgileri:
- Metin / Not: ${JSON.stringify(ctx.userText)}
- Fotoğraf eklendi mi: ${ctx.hasPhoto}
- Video dosyası eklendi mi: ${ctx.hasVideo}
- Mesajdaki URL: ${JSON.stringify(ctx.detectedUrl || '')}
- URL bir video platformu mu (YouTube vb.): ${ctx.isVideoUrl}

GÖREVİN:
1. Eğer yönetici sadece sohbet ediyor, fikir soruyor ("Bugün ne paylaşsak?", "Nasılsın?" vb.) veya Facebook üzerinde bir işlem yapılmasını İSTEMİYORSA:
   - "mode": "chat" seç ve "replyText" içine doğrudan yardımcı, samimi Türkçe cevabını yaz.
2. Eğer yönetici Facebook sayfasında bir paylaşım, planlama, Reels üretimi, düzenleme, silme, durum sorgusu veya otomasyon çalıştırma İSTİYORSA:
   - "mode": "execute" seç.
   - "replyText": İşlemin hemen başlatıldığını belirten tek cümlelik net bilgi mesajı yaz (Reels için ~2-3 dk, diğer işlemler için ~15-30 sn süreceğini belirt).
   - "command.action" değerini şunlardan en uygunu yap:
     * "publish_photo": Fotoğraf eklendiyse (hasPhoto=true).
     * "publish_video": Video dosyası eklendiyse (hasVideo=true) VEYA YouTube/video linki gönderildiyse (isVideoUrl=true).
     * "publish_link": Bir haber/web sayfası URL'si gönderildiyse ve video değilse.
     * "publish_text_card": Fotoğraf/link olmadan bir duyuru, vefa, kesinti veya haber paylaşılması istendiyse.
     * "create_reel": Reels videosu üretilmesi istendiyse. (Özel bir konu söylendiyse reelType="custom_topic" ve customTopic="konu başlığı"; kadın ses istendiyse voiceGender="female", aksi halde "male").
     * "edit_post": Mevcut bir gönderinin metninin düzeltilmesi istendiyse (searchKeyword veya targetIndex=1 son gönderi).
     * "delete_post": Bir gönderinin silinmesi istendiyse (planlı gönderiyse fromScheduled=true, son gönderiyse targetIndex=1).
     * "page_status": "Bugün neler paylaşıldı", "planlı gönderiler", "durum nedir", "/durum" sorulduysa.
     * "run_automation": Otomasyon tetiklenmesi istendiyse. automationName şunlardan biri olabilir: "auto-news" (RSS haber taraması), "fb-monitor" (Facebook sayfaları taraması), "weather" (hava durumu), "pharmacy" (nöbetçi eczane), "upcoming" (sıradaki maç), "standings" (puan durumu), "horoscope" (haftalık burç), "dedupe" (mükerrer temizliği). Tekrar paylaşılması açıkça istendiyse force=true yap.
   - Eğer yönetici ileri bir tarih/saat belirttiyse ("yarın 11'de", "akşam 20:00'de", "taslak/planlı olsun yarın 14:00" vb.), şu anki Türkiye zamanına göre hesaplayıp "scheduleAt" alanına tam ISO-8601 formatında yaz (örn: "2026-12-09T11:00:00+03:00"). Hemen paylaşılacaksa "" bırak.
   - Yönetici "metni değiştirme / aynen yaz" dediyse keepExactText=true, "hikayeye atma / sadece gönderi" dediyse includeStory=false yap.

Sadece geçerli JSON döndür:
{
  "mode": "chat veya execute",
  "replyText": "...",
  "command": {
    "action": "...",
    "userText": "...",
    "url": "...",
    "keepExactText": false,
    "includeStory": true,
    "scheduleAt": "",
    "reelType": "custom_topic",
    "customTopic": "",
    "voiceGender": "male",
    "searchKeyword": "",
    "targetIndex": 1,
    "fromScheduled": false,
    "automationName": "auto-news",
    "force": false
  }
}`;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.25, responseMimeType: 'application/json' },
      }),
      signal: AbortSignal.timeout(14000),
    }
  );
  const data = await res.json();
  const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  if (!res.ok || !raw) throw new Error(data?.error?.message || `HTTP ${res.status}`);
  return JSON.parse(raw);
}

function buildDeterministicFallback(ctx) {
  const lower = ctx.userText.toLocaleLowerCase('tr-TR');
  if (ctx.hasPhoto) {
    return {
      mode: 'execute',
      replyText: '⚡ Fotoğrafınız alındı, düzenlenip Facebook Sayfası ve Hikayede paylaşılıyor (~20 sn)...',
      command: { action: 'publish_photo', userText: ctx.userText, includeStory: true },
    };
  }
  if (ctx.hasVideo || ctx.isVideoUrl) {
    return {
      mode: 'execute',
      replyText: '🎬 Videonuz alındı, hazırlanıp Facebook sayfasına yükleniyor (~30-45 sn)...',
      command: { action: 'publish_video', userText: ctx.userText, url: ctx.detectedUrl || '' },
    };
  }
  if (ctx.detectedUrl) {
    return {
      mode: 'execute',
      replyText: '📰 Haber bağlantısı alındı, metin ve görsel çekilip özgünleştirilerek paylaşılıyor (~20 sn)...',
      command: { action: 'publish_link', userText: ctx.userText, url: ctx.detectedUrl, includeStory: true },
    };
  }
  if (lower.includes('durum') || lower.includes('neler paylaşıldı') || lower.includes('planlı')) {
    return {
      mode: 'execute',
      replyText: '📊 Sayfa ve planlı paylaşım raporu hazırlanıyor (~10 sn)...',
      command: { action: 'page_status' },
    };
  }
  if (lower.includes('son gönderiyi sil') || lower === '/sil') {
    return {
      mode: 'execute',
      replyText: '🗑️ Son gönderi siliniyor (~10 sn)...',
      command: { action: 'delete_post', targetIndex: 1 },
    };
  }
  return {
    mode: 'chat',
    replyText: 'Mesajınızı aldım ancak yapay zeka servisi anlık yoğun. Lütfen birkaç saniye sonra tekrar yazar mısınız?',
  };
}

async function dispatchGithubExecutor(ghToken, commandObj) {
  const payloadB64 = Buffer.from(JSON.stringify(commandObj), 'utf8').toString('base64');
  const res = await fetch(`https://api.github.com/repos/${GH_REPO}/actions/workflows/telegram-command.yml/dispatches`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${ghToken}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'UzunkoprudeYasam-TelegramBot/1.0',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      ref: 'main',
      inputs: { payload_b64: payloadB64 },
    }),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`GitHub iş akışı tetiklenemedi (HTTP ${res.status}): ${txt.slice(0, 180)}`);
  }
}

export async function handleTelegramWebhook(req, res) {
  const secretHeader = String(req.headers?.['x-telegram-bot-api-secret-token'] || '');
  const vault = decryptVault(secretHeader);
  if (!vault) {
    return res.status(401).json({ ok: false, error: 'Unauthorized webhook' });
  }

  const update = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  if (update.update_id) {
    if (recentUpdateIds.has(update.update_id)) {
      return res.status(200).json({ ok: true, deduped: true });
    }
    recentUpdateIds.add(update.update_id);
    if (recentUpdateIds.size > 200) {
      const first = recentUpdateIds.values().next().value;
      recentUpdateIds.delete(first);
    }
  }

  const msg = update.message || update.edited_message;
  if (!msg || !msg.chat?.id) {
    return res.status(200).json({ ok: true });
  }

  const chatId = String(msg.chat.id);
  if (chatId !== String(vault.adminChatId)) {
    await tgApi(vault.tgToken, 'sendMessage', {
      chat_id: chatId,
      text: "⛔ Bu asistan yalnızca Uzunköprü'de Yaşam sayfa yöneticisine özeldir.",
    });
    return res.status(200).json({ ok: true, blocked: true });
  }

  // Çoklu fotoğraf albümünde yazısız 2./3. karelerin mükerrer işlenmesini önle
  if (msg.media_group_id && !msg.caption && !msg.text) {
    return res.status(200).json({ ok: true, skippedAlbumExtra: true });
  }

  const rawText = String(msg.text || msg.caption || '').trim();
  if (rawText === '/start' || rawText === '/yardim' || rawText === '/help') {
    await tgApi(vault.tgToken, 'sendMessage', {
      chat_id: chatId,
      text: buildWelcomeGuide(),
    });
    return res.status(200).json({ ok: true });
  }

  await tgApi(vault.tgToken, 'sendChatAction', { chat_id: chatId, action: 'typing' });

  let photoFileId = null;
  if (Array.isArray(msg.photo) && msg.photo.length > 0) {
    photoFileId = msg.photo[msg.photo.length - 1].file_id;
  } else if (msg.document?.mime_type?.startsWith('image/')) {
    photoFileId = msg.document.file_id;
  }

  let videoFileId = null;
  if (msg.video?.file_id) {
    videoFileId = msg.video.file_id;
  } else if (msg.document?.mime_type?.startsWith('video/')) {
    videoFileId = msg.document.file_id;
  }

  const urlMatch = rawText.match(/https?:\/\/[^\s<>"]+/i);
  const detectedUrl = urlMatch ? urlMatch[0] : '';
  const isVideoUrl = /(?:youtube\.com\/watch|youtu\.be\/|youtube\.com\/shorts\/|facebook\.com\/reel\/|facebook\.com\/watch|\.mp4(?:\?|$))/i.test(
    detectedUrl
  );

  const ctx = {
    userText: rawText,
    hasPhoto: Boolean(photoFileId),
    hasVideo: Boolean(videoFileId),
    detectedUrl,
    isVideoUrl,
  };

  let decision;
  try {
    decision = await classifyWithGemini(vault.geminiKey, ctx);
  } catch (err) {
    console.warn('Gemini sınıflandırma yedeğe geçti:', err.message);
    decision = buildDeterministicFallback(ctx);
  }

  if (decision.mode !== 'execute' || !decision.command?.action) {
    await tgApi(vault.tgToken, 'sendMessage', {
      chat_id: chatId,
      text: decision.replyText || 'Size nasıl yardımcı olabilirim?',
    });
    return res.status(200).json({ ok: true, mode: 'chat' });
  }

  const fullCommand = {
    ...decision.command,
    userText: decision.command.userText || rawText,
    url: decision.command.url || detectedUrl,
    fileId: photoFileId || videoFileId || null,
  };

  try {
    await dispatchGithubExecutor(vault.ghDispatchToken, fullCommand);
    await tgApi(vault.tgToken, 'sendMessage', {
      chat_id: chatId,
      text: decision.replyText || '⚡ Komutunuz alındı, hemen işleniyor...',
    });
  } catch (err) {
    await tgApi(vault.tgToken, 'sendMessage', {
      chat_id: chatId,
      text: `❌ Komut kuyruğa alınırken hata oluştu: ${err.message}`,
    });
  }

  return res.status(200).json({ ok: true, mode: 'execute', action: fullCommand.action });
}
