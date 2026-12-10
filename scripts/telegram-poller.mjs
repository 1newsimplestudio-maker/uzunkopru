// Vercel'den %100 Bağımsız 7/24 Gerçek Zamanlı Telegram Long-Polling Dinleyicisi (GitHub Actions üzerinde 0 TL)
// Her 5 dakikada bir cron-job.org tarafından tazelenir, getUpdates?timeout=25 ile mesajları 0.2 saniyede yakalar
// ve doğrudan aynı ısınmış ortamda scripts/telegram-executor.mjs ile anında çalıştırır.
import { spawnSync } from 'node:child_process';

const tgToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
const adminChatId = (process.env.TELEGRAM_ADMIN_CHAT_ID || '').trim();
const maxRunMs = Number(process.env.POLL_DURATION_SEC || 265) * 1000;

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

async function tgApi(method, body, timeoutMs = 35000) {
  const res = await fetch(`https://api.telegram.org/bot${tgToken}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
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
    '• Herhangi bir haber sitesi linkini atın; tam metni ve tüm galeri fotoğraflarını çekip özgünleştirerek paylaşır.',
    '',
    '📝 Fotoğrafsız Duyuru Kartı:',
    '• "Cumhuriyet Mahallesi\'nde 17:00\'ye kadar su kesintisi var, duyuru kartı yapıp paylaş" yazın.',
    '',
    '🎙️ Sesli Reels Videosu Ürettirin:',
    '• "Uzunköprü Telli Çeşme tarihi hakkında sesli Reels yap ve yarın 11:00\'e planla" yazın; videoyu üretip hem buraya atar hem Facebook\'a yükler.',
    '',
    '✏️ Yönetim & Kontrol Komutları:',
    '• "Bugün neler paylaşıldı?" / "/durum"',
    '• "Son gönderiyi sil"',
    '• "Son gönderideki saati 15:00 olarak düzelt"',
    '• "Haber taramasını şimdi çalıştır"',
  ].join('\n');
}

async function classifyMessage(ctx) {
  const keys = getGeminiKeys();
  const models = ['gemini-2.5-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash-lite'];
  const prompt = `Sen "Uzunköprü'de Yaşam" Facebook sayfasının 7/24 Telegram Yapay Zeka Yönetici Asistanısın.
Şu anki Türkiye zamanı: ${getTrNowLabel()}

Yöneticiden gelen Telegram mesajı bilgileri:
- Metin / Not: ${JSON.stringify(ctx.userText)}
- Fotoğraf eklendi mi: ${ctx.hasPhoto}
- Video dosyası eklendi mi: ${ctx.hasVideo}
- Mesajdaki URL: ${JSON.stringify(ctx.detectedUrl || '')}
- URL bir video platformu mu (YouTube vb.): ${ctx.isVideoUrl}

GÖREVİN:
1. Sadece sohbet / fikir sorusu ise "mode": "chat" seç ve "replyText" içine doğrudan Türkçe cevabını yaz.
2. Facebook sayfasında bir işlem yapılacaksa "mode": "execute" seç, "replyText" içine işlemin hemen başlatıldığını belirten kısa Türkçe bilgi yaz ve "command.action" değerini şunlardan biri yap:
   - "publish_photo" (hasPhoto=true ise)
   - "publish_video" (hasVideo=true veya isVideoUrl=true ise)
   - "publish_link" (haber/web URL'si varsa ve video değilse)
   - "publish_text_card" (fotoğrafsız/linksiz metin duyurusu veya haber paylaşılacaksa)
   - "create_reel" (Reels videosu üretilecekse; özel konu için reelType="custom_topic", customTopic="konu"; kadın ses için voiceGender="female", aksi halde "male")
   - "edit_post" (gönderi metni düzenlenecekse)
   - "delete_post" (gönderi silinecekse)
   - "page_status" ("bugün neler paylaşıldı", "planlı", "durum", "/durum" sorulduysa)
   - "run_automation" (automationName: "auto-news" | "fb-monitor" | "weather" | "pharmacy" | "upcoming" | "standings" | "horoscope" | "dedupe"; tekrar istendiyse force=true)
   İleri tarih/saat belirtildiyse "scheduleAt" alanına tam ISO-8601 (+03:00) yaz, hemen paylaşılacaksa "" bırak.

Sadece JSON döndür:
{"mode":"chat veya execute","replyText":"...","command":{"action":"...","userText":"...","url":"...","keepExactText":false,"includeStory":true,"scheduleAt":"","reelType":"custom_topic","customTopic":"","voiceGender":"male","searchKeyword":"","targetIndex":1,"fromScheduled":false,"automationName":"auto-news","force":false}}`;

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
              generationConfig: { temperature: 0.25, responseMimeType: 'application/json' },
            }),
            signal: AbortSignal.timeout(15000),
          }
        );
        const data = await res.json();
        const raw = (data?.candidates?.[0]?.content?.parts?.[0]?.text || '')
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/i, '')
          .trim();
        if (res.ok && raw) return JSON.parse(raw);
      } catch {}
    }
  }
  return null;
}

function fallbackDecision(ctx) {
  const lower = ctx.userText.toLocaleLowerCase('tr-TR');
  if (ctx.hasPhoto) return { mode: 'execute', replyText: '⚡ Fotoğrafınız işleniyor...', command: { action: 'publish_photo', userText: ctx.userText, includeStory: true } };
  if (ctx.hasVideo || ctx.isVideoUrl) return { mode: 'execute', replyText: '🎬 Videonuz hazırlanıp yükleniyor...', command: { action: 'publish_video', userText: ctx.userText, url: ctx.detectedUrl || '' } };
  if (ctx.detectedUrl) return { mode: 'execute', replyText: '📰 Haber bağlantısı özgünleştirilip görselleriyle paylaşılıyor...', command: { action: 'publish_link', userText: ctx.userText, url: ctx.detectedUrl, includeStory: true } };
  if (lower.includes('durum') || lower.includes('neler paylaşıldı') || lower.includes('planlı')) return { mode: 'execute', replyText: '📊 Sayfa raporu hazırlanıyor...', command: { action: 'page_status' } };
  if (lower.includes('son gönderiyi sil') || lower === '/sil') return { mode: 'execute', replyText: '🗑️ Son gönderi siliniyor...', command: { action: 'delete_post', targetIndex: 1 } };
  return { mode: 'chat', replyText: 'Komutunuzu biraz daha açık yazar mısınız? (/yardim ile örnekleri görebilirsiniz)' };
}

async function processUpdate(update) {
  const msg = update.message || update.edited_message;
  if (!msg || !msg.chat?.id) return;

  const chatId = String(msg.chat.id);
  if (chatId !== String(adminChatId)) {
    await tgApi('sendMessage', {
      chat_id: chatId,
      text: "⛔ Bu asistan yalnızca Uzunköprü'de Yaşam sayfa yöneticisine özeldir.",
    });
    return;
  }

  if (msg.media_group_id && !msg.caption && !msg.text) return;

  const rawText = String(msg.text || msg.caption || '').trim();
  if (rawText === '/start' || rawText === '/yardim' || rawText === '/help') {
    await tgApi('sendMessage', { chat_id: chatId, text: buildWelcomeGuide() });
    return;
  }

  await tgApi('sendChatAction', { chat_id: chatId, action: 'typing' });

  let photoFileId = null;
  if (Array.isArray(msg.photo) && msg.photo.length > 0) photoFileId = msg.photo[msg.photo.length - 1].file_id;
  else if (msg.document?.mime_type?.startsWith('image/')) photoFileId = msg.document.file_id;

  let videoFileId = null;
  if (msg.video?.file_id) videoFileId = msg.video.file_id;
  else if (msg.document?.mime_type?.startsWith('video/')) videoFileId = msg.document.file_id;

  const urlMatch = rawText.match(/https?:\/\/[^\s<>"]+/i);
  const detectedUrl = urlMatch ? urlMatch[0] : '';
  const isVideoUrl = /(?:youtube\.com\/watch|youtu\.be\/|youtube\.com\/shorts\/|facebook\.com\/reel\/|facebook\.com\/watch|\.mp4(?:\?|$))/i.test(detectedUrl);

  const ctx = { userText: rawText, hasPhoto: Boolean(photoFileId), hasVideo: Boolean(videoFileId), detectedUrl, isVideoUrl };
  const decision = (await classifyMessage(ctx)) || fallbackDecision(ctx);

  if (decision.mode !== 'execute' || !decision.command?.action) {
    await tgApi('sendMessage', { chat_id: chatId, text: decision.replyText || 'Size nasıl yardımcı olabilirim?' });
    return;
  }

  await tgApi('sendMessage', { chat_id: chatId, text: decision.replyText || '⚡ Komutunuz hemen uygulanıyor...' });

  const fullCommand = {
    ...decision.command,
    userText: decision.command.userText || rawText,
    url: decision.command.url || detectedUrl,
    fileId: photoFileId || videoFileId || null,
  };
  const payloadB64 = Buffer.from(JSON.stringify(fullCommand), 'utf8').toString('base64');

  spawnSync('node', ['scripts/telegram-executor.mjs'], {
    stdio: 'inherit',
    env: { ...process.env, PAYLOAD_B64: payloadB64 },
  });
}

async function main() {
  if (!tgToken || !adminChatId) {
    console.log('TELEGRAM_BOT_TOKEN veya TELEGRAM_ADMIN_CHAT_ID eksik, çıkılıyor.');
    return;
  }
  // Aktif bir webhook varsa kaldır ki getUpdates gerçek zamanlı çalışsın
  await tgApi('deleteWebhook', { drop_pending_updates: false });

  const deadline = Date.now() + maxRunMs;
  let offset = 0;
  console.log(`🤖 Telegram 7/24 Gerçek Zamanlı Dinleyici aktif (${Math.round(maxRunMs / 1000)} sn penceresi)...`);

  while (Date.now() < deadline) {
    const remainSec = Math.max(2, Math.min(25, Math.floor((deadline - Date.now()) / 1000)));
    try {
      const data = await tgApi('getUpdates', {
        offset,
        timeout: remainSec,
        allowed_updates: ['message', 'edited_message'],
      }, (remainSec + 10) * 1000);

      if (data?.ok && Array.isArray(data.result)) {
        for (const upd of data.result) {
          offset = upd.update_id + 1;
          await processUpdate(upd);
        }
      }
    } catch (err) {
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  // Son offset'i Telegram sunucusunda onayla
  if (offset > 0) {
    await tgApi('getUpdates', { offset, timeout: 0 }).catch(() => {});
  }
  console.log('✅ Dinleme penceresi tamamlandı, sıradaki nöbete devrediliyor.');
}

main().catch((err) => {
  console.error('Poller hatası:', err.message);
  process.exit(0);
});
