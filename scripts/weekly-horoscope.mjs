// Her Pazar 20:00 — Gemini AI Otomatik Haftalık Burç Yorumları (4'lü Aydınlık Kart Albümü + Hikaye)
import { fetchRecentPagePosts, fetchScheduledPagePosts } from './daily-tasks.mjs';

const GRAPH_VERSION = 'v22.0';
const GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash-lite'];
const TR_MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

const SIGN_KEYS = ['koc', 'boga', 'ikizler', 'yengec', 'aslan', 'basak', 'terazi', 'akrep', 'yay', 'oglak', 'kova', 'balik'];
const SIGN_NAMES = {
  koc: 'Koç',
  boga: 'Boğa',
  ikizler: 'İkizler',
  yengec: 'Yengeç',
  aslan: 'Aslan',
  basak: 'Başak',
  terazi: 'Terazi',
  akrep: 'Akrep',
  yay: 'Yay',
  oglak: 'Oğlak',
  kova: 'Kova',
  balik: 'Balık',
};

const appUrl = (process.env.APP_URL || 'https://uzunkoprudeyasam.vercel.app').replace(/\/$/, '');
const pageId = process.env.FB_PAGE_ID;
const fbToken = process.env.FB_PAGE_ACCESS_TOKEN;
const mode = process.env.MODE || 'both';
const force = process.env.FORCE === 'true';
const dryRun = process.env.DRY_RUN === 'true';

const geminiKeys = [
  ...(process.env.GEMINI_API_KEY || '').split(','),
  ...(process.env.GEMINI_FB_API_KEY || '').split(','),
]
  .map((k) => k.trim())
  .filter((k, idx, arr) => Boolean(k) && arr.indexOf(k) === idx);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function computeUpcomingWeekLabel() {
  // Pazar günü çalışıyorsa yarından (Pazartesi) başlayan yeni haftayı hesapla; hafta içi test ediliyorsa mevcut haftanın Pazartesi-Pazar aralığını al
  const trNow = new Date(Date.now() + 3 * 3600 * 1000);
  const dow = trNow.getUTCDay(); // 0=Pazar, 1=Pazartesi...
  const daysToMonday = dow === 0 ? 1 : 1 - dow;

  const mon = new Date(Date.UTC(trNow.getUTCFullYear(), trNow.getUTCMonth(), trNow.getUTCDate() + daysToMonday));
  const sun = new Date(Date.UTC(mon.getUTCFullYear(), mon.getUTCMonth(), mon.getUTCDate() + 6));

  const d1 = mon.getUTCDate();
  const m1 = TR_MONTHS[mon.getUTCMonth()];
  const d2 = sun.getUTCDate();
  const m2 = TR_MONTHS[sun.getUTCMonth()];
  const y2 = sun.getUTCFullYear();

  const shortRange = m1 === m2 ? `${d1} – ${d2} ${m2}` : `${d1} ${m1} – ${d2} ${m2}`;
  return {
    weekLabel: `${shortRange} Haftası`,
    fullRange: `${shortRange} ${y2}`,
  };
}

async function generateWeeklyHoroscopesWithGemini(weekLabel, fullRange) {
  if (geminiKeys.length === 0) {
    throw new Error('GEMINI_API_KEY tanımlı değil!');
  }

  const prompt = [
    'Sen "Uzunköprü\'de Yaşam" yerel topluluk sayfasının kültür ve yaşam editörüsün.',
    `${fullRange} (${weekLabel}) için 12 burcun tamamına yönelik özgün, aydınlık, samimi, akıcı ve kolay okunur Türkçe haftalık burç yorumları hazırla.`,
    'SADECE geçerli bir JSON objesi döndür.',
    '',
    'KURALLAR:',
    '1. Üslup: Pozitif, yapıcı, gerçekçi, günlük hayata dokunan (iş, aile, bütçe, dostluk, sağlık, iç huzur) sade ve sıcak bir Türkçe kullan. Karanlık, korkutucu, karamsar veya abartılı kehanet ifadeleri KULLANMA.',
    '2. Her burç için:',
    '   - "focus": 2 veya en fazla 3 kelimelik çok kısa odak başlığı (ör. "Aile & Huzur", "Yeni Fırsatlar", "Bütçe & Denge", "İletişim & Dostluk").',
    '   - "text": Tam 2 kısa ve eksiksiz Türkçe cümle (toplam 105 ile 155 karakter arasında; kartta büyük puntoda çok rahat okunması için ASLA 160 karakteri geçme, yarım cümle bırakma).',
    '3. "caption": Facebook albüm gönderisi için samimi, ferah 2 kısa paragraflık giriş metni + takipçilere sıcak bir yorum sorusu ("Yeni haftada senin burcunu neler bekliyor? Yorumlarda burcunu yazabilirsin 👇") + en altta #Uzunköprü #UzunköprüdeYaşam #HaftalıkBurç #BurçYorumları #YeniHafta etiketleri.',
    '4. Tüm 12 burç anahtarı eksiksiz olmalı: koc, boga, ikizler, yengec, aslan, basak, terazi, akrep, yay, oglak, kova, balik.',
    '',
    'İSTENEN JSON ŞEMASI:',
    '{"caption":"...","signs":{"koc":{"focus":"Yeni Adımlar","text":"..."},"boga":{"focus":"...","text":"..."},"ikizler":{"focus":"...","text":"..."},"yengec":{"focus":"...","text":"..."},"aslan":{"focus":"...","text":"..."},"basak":{"focus":"...","text":"..."},"terazi":{"focus":"...","text":"..."},"akrep":{"focus":"...","text":"..."},"yay":{"focus":"...","text":"..."},"oglak":{"focus":"...","text":"..."},"kova":{"focus":"...","text":"..."},"balik":{"focus":"...","text":"..."}}}',
  ].join('\n');

  let lastErr = null;
  for (const model of GEMINI_MODELS) {
    for (const key of geminiKeys) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                temperature: 0.55,
                responseMimeType: 'application/json',
              },
            }),
          }
        );
        const data = await res.json();
        if (!res.ok || data.error) {
          throw new Error(`${model}: ${data?.error?.message || `HTTP ${res.status}`}`);
        }
        const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const cleaned = rawText.replace(/^```json\s*/i, '').replace(/\s*```$/, '').trim();
        const parsed = JSON.parse(cleaned);
        if (!parsed?.signs || SIGN_KEYS.some((k) => !parsed.signs[k]?.text)) {
          throw new Error(`${model}: 12 burç alanı eksik döndü`);
        }
        console.log(`✨ Haftalık burç yorumları üretildi (model: ${model})`);
        return parsed;
      } catch (err) {
        lastErr = err;
      }
    }
  }
  throw new Error(`Gemini haftalık burç hatası: ${lastErr?.message || 'Bilinmeyen hata'}`);
}

async function renderCardViaApi(payload) {
  const res = await fetch(`${appUrl}/api/news-card`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind: 'horoscope', ...payload }),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Burç kartı üretilemedi (HTTP ${res.status}): ${txt}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

async function fbUploadUnpublishedPhoto(pngBuffer, filename) {
  const form = new FormData();
  form.append('source', new Blob([pngBuffer], { type: 'image/png' }), filename);
  form.append('published', 'false');
  form.append('access_token', fbToken);

  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/photos`, {
    method: 'POST',
    body: form,
  });
  const data = await res.json();
  if (!res.ok || data.error || !data.id) {
    throw new Error(`Facebook fotoğraf yükleme hatası (${filename}): ${data?.error?.message || res.status}`);
  }
  return data.id;
}

async function fbPublishFourCardAlbum(cardBuffers, message) {
  const mediaIds = [];
  for (let i = 0; i < cardBuffers.length; i++) {
    const id = await fbUploadUnpublishedPhoto(cardBuffers[i], `haftalik-burc-kart-${i + 1}.png`);
    mediaIds.push(id);
  }

  const params = new URLSearchParams();
  params.append('message', message);
  params.append('access_token', fbToken);
  mediaIds.forEach((id, idx) => {
    params.append(`attached_media[${idx}]`, JSON.stringify({ media_fbid: id }));
  });

  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/feed`, {
    method: 'POST',
    body: params,
  });
  const data = await res.json();
  if (!res.ok || data.error) {
    throw new Error(`Facebook 4'lü albüm paylaşım hatası: ${data?.error?.message || res.status}`);
  }
  return data;
}

async function fbPublishStory(pngBuffer) {
  const photoId = await fbUploadUnpublishedPhoto(pngBuffer, 'haftalik-burc-story.png');
  await sleep(2500);
  const publishOnce = async () => {
    const params = new URLSearchParams({ photo_id: photoId, access_token: fbToken });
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
    throw new Error(`Facebook hikaye hatası: ${attempt.data?.error?.message || attempt.status}`);
  }
  return { photoId, ...attempt.data };
}

async function main() {
  if (!dryRun && (!pageId || !fbToken)) {
    throw new Error('FB_PAGE_ID veya FB_PAGE_ACCESS_TOKEN eksik!');
  }

  const { weekLabel, fullRange } = computeUpcomingWeekLabel();
  console.log(`Hedef Hafta: ${weekLabel} (${fullRange})`);

  if (!dryRun && !force) {
    const [recent, scheduled] = await Promise.all([
      fetchRecentPagePosts(pageId, fbToken, 25),
      fetchScheduledPagePosts(pageId, fbToken, 20),
    ]);
    const all = [...scheduled, ...recent];
    const dup = all.find((p) => {
      const msg = p.message || '';
      if (!msg.includes('#HaftalıkBurç') && !msg.includes('Haftalık Burç')) return false;
      if (msg.includes(weekLabel)) return true;
      const createdMs = Date.parse(String(p.created_time || '').replace(/([+-]\d{2})(\d{2})$/, '$1:$2')) || 0;
      return createdMs > 0 && (Date.now() - createdMs) / 86400000 < 5;
    });
    if (dup) {
      console.log(`✅ Bu haftanın (${weekLabel}) burç albümü zaten paylaşılmış (${dup.id}), tekrar atılmadı.`);
      return;
    }
  }

  const ai = await generateWeeklyHoroscopesWithGemini(weekLabel, fullRange);

  for (const k of SIGN_KEYS) {
    console.log(`  • ${SIGN_NAMES[k]} [${ai.signs[k].focus}]: ${ai.signs[k].text}`);
  }

  const doPost = mode === 'both' || mode === 'post';
  const doStory = mode === 'both' || mode === 'story';

  if (doPost) {
    const cardBuffers = [];
    for (let page = 1; page <= 4; page++) {
      const sliceKeys = SIGN_KEYS.slice((page - 1) * 3, page * 3);
      const items = sliceKeys.map((k) => ({
        focus: String(ai.signs[k].focus || '').trim().slice(0, 24),
        text: String(ai.signs[k].text || '').trim().slice(0, 175),
      }));
      const buf = await renderCardViaApi({ type: 'post', page, weekLabel, items });
      console.log(`Kart ${page}/4 hazır: ${buf.length} bytes (${sliceKeys.map((k) => SIGN_NAMES[k]).join(', ')})`);
      cardBuffers.push(buf);
    }

    const caption = `${ai.caption.trim()}\n\n📅 ${weekLabel}`;
    if (dryRun) {
      console.log('[DRY RUN] 4 kartlık haftalık burç albümü hazır, Facebook paylaşımı atlandı.');
      console.log('--- ÖRNEK METİN ---\n' + caption);
    } else {
      const albumRes = await fbPublishFourCardAlbum(cardBuffers, caption);
      console.log('✅ 4 kartlık Haftalık Burç albümü Facebook\'ta yayınlandı:', albumRes.id);
    }
  }

  if (doStory) {
    const storyBuf = await renderCardViaApi({ type: 'story', weekLabel });
    console.log(`Hikaye kartı hazır: ${storyBuf.length} bytes`);
    if (dryRun) {
      console.log('[DRY RUN] Haftalık burç hikayesi atlandı.');
    } else {
      const storyRes = await fbPublishStory(storyBuf);
      console.log('✅ Haftalık burç hikayesi yayınlandı:', JSON.stringify(storyRes));
    }
  }
}

main().catch((err) => {
  console.error('❌ Hata:', err.message);
  process.exit(1);
});
