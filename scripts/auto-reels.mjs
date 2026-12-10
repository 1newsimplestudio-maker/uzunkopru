// Otomatik 1080x1920 (9:16, 30fps, 15 sn) Facebook Reels Üretim ve Paylaşım Motoru
// %100 gerçek Uzunköprü DSLR fotoğrafları + canlı sayfa kartları + telifsiz akustik yayın müziği kullanır.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fetchUzunkopruWeather } from '../api/_lib/weather.js';
import { renderWeatherCardBuffer } from '../api/_lib/card.js';
import { fetchUzunkopruPharmacy } from '../api/_lib/pharmacy.js';
import { renderPharmacyCardBuffer } from '../api/_lib/pharmacyCard.js';
import { fetchUzunkopruGroupData } from '../api/_lib/sport.js';
import { renderStandingsCardBuffer } from '../api/_lib/sportCard.js';

const GRAPH_VERSION = 'v22.0';
const WIDTH = 1080;
const HEIGHT = 1920;
const FPS = 30;
const DEFAULT_DURATION_SEC = 15;
const VO_LEAD_IN_SEC = 0.25;

const appUrl = (process.env.APP_URL || 'https://uzunkoprudeyasam.vercel.app').replace(/\/$/, '');
const pageId = process.env.FB_PAGE_ID;
const fbToken = process.env.FB_PAGE_ACCESS_TOKEN;
const reelType = process.env.REEL_TYPE || 'intro'; // 'intro' | 'daily_digest' | 'villages_poll' | 'five_facts' | 'custom_topic'
const customTopic = (process.env.CUSTOM_TOPIC || '').trim();
const dryRun = process.env.DRY_RUN === 'true';
const voiceoverEnabled = process.env.VOICEOVER !== 'false'; // Varsayılan: Türkçe stüdyo seslendirme AÇIK
const voiceGender = (process.env.VOICE_GENDER || 'male').toLowerCase(); // 'male' (Orus) | 'female' (Aoede)
const scheduleAtRaw = (process.env.SCHEDULE_AT || '').trim();
const notifyTelegram = process.env.NOTIFY_TELEGRAM === 'true';
const tgBotToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
const tgAdminChatId = (process.env.TELEGRAM_ADMIN_CHAT_ID || '').trim();
const outDir = path.resolve(process.env.OUT_DIR || 'out-reels');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parseScheduleUnix(raw) {
  if (!raw || raw === 'false' || raw === 'now') return null;
  let unix = /^\d{9,11}$/.test(raw) ? Number(raw) : Math.floor(new Date(raw).getTime() / 1000);
  if (!Number.isFinite(unix) || unix <= 0) {
    throw new Error(`Geçersiz SCHEDULE_AT değeri: "${raw}" (ISO tarih veya Unix saniye girin)`);
  }
  const nowUnix = Math.floor(Date.now() / 1000);
  if (unix < nowUnix + 600) {
    throw new Error(`Planlı yayın zamanı en az 10 dakika ileride olmalıdır (girilen: ${unix}, şu an: ${nowUnix})`);
  }
  return unix;
}

async function generateCustomTopicReelSpec(topic) {
  const keys = [
    ...new Set(
      [process.env.GEMINI_FB_API_KEY, process.env.GEMINI_API_KEY]
        .flatMap((s) => String(s || '').split(','))
        .map((k) => k.trim())
        .filter(Boolean)
    ),
  ];
  if (keys.length === 0) throw new Error('Özel konulu Reels üretimi için GEMINI_API_KEY gerekli!');

  const sysPrompt = `Sen Edirne Uzunköprü'nün en sevilen yerel topluluk sayfası "Uzunköprü'de Yaşam"ın baş belgesel ve Reels yönetmenisin.
Kullanıcının istediği konuda (%100 doğrulanmış gerçek bilgilerle, uydurma rakam/tarih kesinlikle kullanmadan) 5 veya 6 sahnelik dikey (1080x1920) sesli Facebook Reels senaryosu hazırlayacaksın.

KULLANILABİLİR GERÇEK UZUNKÖPRÜ FOTOĞRAF ANAHTARLARI (bgKey yalnızca bunlardan biri olabilir):
- "bridgeSunset": Tarihi Uzunköprü taş köprüsü gün batımı panoraması
- "kopruGunduz": Gündüz Tarihi Uzunköprü 174 taş kemer ve Ergene Nehri
- "hukumetKonagi": T.C. Uzunköprü Hükümet Konağı binası
- "telliCesme": Tarihi Telli Çeşme meydan anıtı
- "carsiCadde": Uzunköprü çarşı caddesi ve şehir merkezi
- "koyKarapinar": Uzunköprü Karapınar Köyü gerçek kırsal panoraması
- "koyCalikoy": Uzunköprü Çalıköy gerçek köy fotoğrafı
- "koyOvasi": Uzunköprü Ergene Ovası yeşil çeltik tarlaları

KURALLAR:
1. İlk sahne (index 0) etkileyici giriş/kapak sahnesi olsun. Son sahne kapanış + yorum sorusu + sayfayı takip çağrısı olsun.
2. Her sahnedeki metinler ekrana tam sığması için KISA ve VURUCU olsun:
   - pillTag: en fazla 34 karakter (örn: "🎙️ ÖZEL DOSYA • UZUNKÖPRÜ")
   - headline1: en fazla 22 karakter
   - headline2: en fazla 22 karakter
   - heroKicker: en fazla 38 karakter (ara sahneler için)
   - heroBigStat: en fazla 16 karakter büyük vurgu (örn: "1.392 METRE", "1443 KURULUŞ", "53 KÖYÜMÜZ")
   - heroMidLine: en fazla 30 karakter
   - heroSubLine: en fazla 44 karakter
   - use1908Archive: sadece Osmanlı/1443/tarihi kuruluş sahnesinde true yap (gerçek 1908 arşiv kartpostalını gösterir), diğerlerinde false.
   - useMapCard: sadece coğrafi konum/Trakya kavşağı sahnesinde true yap, diğerlerinde false.
   - row1Icon, row1Title (max 30 kr), row1Sub (max 52 kr)
   - row2Icon, row2Title (max 30 kr), row2Sub (max 52 kr)
3. "voiceover": Her sahne için spikerin okuyacağı doğal, sıcak, akıcı 1-2 cümlelik Türkçe seslendirme metni. DİKKAT: Seslendirmede tüm sayıları ve yılları Türkçe okunuşuyla YAZIYLA yaz (örn: "1443" yerine "bin dört yüz kırk üç").
4. "caption": Facebook Reels açıklaması (emojili, maddeli, yorum sorulu ve sonunda #UzunköprüdeYaşam #Uzunköprü #Edirne #Trakya #Reels etiketleriyle).

Sadece aşağıdaki JSON şemasında yanıt döndür:
{
  "scenes": [
    {
      "bgKey": "bridgeSunset",
      "pillTag": "...",
      "headline1": "...",
      "headline2": "...",
      "subtitle1": "...",
      "subtitle2": "...",
      "heroKicker": "...",
      "heroBigStat": "...",
      "heroMidLine": "...",
      "heroSubLine": "...",
      "use1908Archive": false,
      "useMapCard": false,
      "row1Icon": "🌉",
      "row1Title": "...",
      "row1Sub": "...",
      "row2Icon": "✨",
      "row2Title": "...",
      "row2Sub": "...",
      "ctaQuestion": "Siz ne düşünüyorsunuz? Yorumlara yazın! 👇",
      "voiceover": "..."
    }
  ],
  "caption": "..."
}`;

  const payload = JSON.stringify({
    contents: [{ parts: [{ text: `${sysPrompt}\n\nİSTENEN REELS KONUSU: ${topic}` }] }],
    generationConfig: {
      temperature: 0.4,
      responseMimeType: 'application/json',
    },
  });

  for (const apiKey of keys) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
          body: payload,
          signal: AbortSignal.timeout(45000),
        }
      );
      const data = await res.json();
      const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.scenes) && parsed.scenes.length >= 4) {
        console.log(`✅ Özel Reels senaryosu hazırlandı ("${topic}"): ${parsed.scenes.length} sahne`);
        return parsed;
      }
    } catch (err) {
      console.warn(`⚠️ Özel senaryo denemesi başarısız: ${err.message}`);
    }
  }
  throw new Error(`"${topic}" konusu için senaryo üretilemedi.`);
}

async function notifyTelegramReelDone({ mp4Path, topicLabel, pub, scheduleUnix, dryRunMode, durationSec }) {
  if (!notifyTelegram || !tgBotToken || !tgAdminChatId) return;
  try {
    let statusLine = '🧪 Önizleme (Dry-Run) tamamlandı.';
    if (!dryRunMode && pub) {
      if (scheduleUnix) {
        const trTime = new Date((Number(scheduleUnix) + 3 * 3600) * 1000).toISOString().replace('T', ' ').slice(0, 16);
        statusLine = `🗓️ Facebook Planlı Taslaklara Yüklendi!\n⏰ Otomatik Yayın: ${trTime} TR\n🆔 Video ID: ${pub.videoId}`;
      } else {
        statusLine = `🎉 Facebook Reels'te Yayınlandı!\n🔗 ${pub.permalink}`;
      }
    }
    const summaryText = `🎬 *Sesli Reels Videonuz Hazır!* (${durationSec.toFixed(1)} sn, Full HD)\n📌 Konu: ${topicLabel}\n\n${statusLine}`;
    const stat = fs.statSync(mp4Path);

    if (stat.size <= 48 * 1024 * 1024) {
      const form = new FormData();
      form.append('chat_id', tgAdminChatId);
      form.append('caption', summaryText.slice(0, 950));
      form.append('video', new Blob([fs.readFileSync(mp4Path)], { type: 'video/mp4' }), 'uzunkopru-reels.mp4');
      const vRes = await fetch(`https://api.telegram.org/bot${tgBotToken}/sendVideo`, { method: 'POST', body: form });
      if (vRes.ok) {
        console.log('✅ Üretilen Reels MP4 videosu Telegram sohbetine gönderildi!');
        return;
      }
    }
    await fetch(`https://api.telegram.org/bot${tgBotToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: tgAdminChatId, text: summaryText }),
    });
  } catch (err) {
    console.warn('⚠️ Telegram Reels bildirimi gönderilemedi:', err.message);
  }
}

function buildVoiceoverParagraphs(type, meta) {
  if (type === 'five_facts') {
    return [
      'Uzunköprü hakkında herkesin bilmesi gereken beş büyük gerçek!',
      "Bir: Bin üç yüz doksan iki metre uzunluğu ve yüz yetmiş dört kemeriyle, dünyanın üzerinde hâlâ ulaşım sağlanan en uzun taş köprüsü Uzunköprü'dedir.",
      "İki: Bin dört yüz kırk üç yılında Sultan İkinci Murad tarafından kurulan Uzunköprü, Osmanlı Devleti'nin Rumeli'de sıfırdan inşa ettiği ilk Türk şehridir.",
      "Üç: Köprü kemerlerindeki aslan ve fil kabartmalarıyla ünlü bu eşsiz miras, iki bin on beş yılından beri UNESCO Dünya Kültür Mirası Geçici Listesi'ndedir.",
      "Dört: Ergene Havzası'nın bereketli ovası, elli üç köyü ve Kırcasalih beldesiyle Türkiye'nin en büyük çeltik ve ayçiçeği üretim merkezlerinden biridir.",
      "Beş: Doğu Trakya'nın tam kalbindeki kavşak konumu ve tarihi demiryolu sınır kapısıyla Avrupa'ya açılan ilçemizden haberdar olmak için, Uzunköprü'de Yaşam'ı hemen takip edin!",
    ];
  }
  if (type === 'villages_poll') {
    return [
      "Uzunköprü'ye soruyoruz: Sizce ilçemizin en güzel köyü hangisi?",
      "Kurtbey'den Hamidiye'ye, Karapınar'dan Çalıköy'e; doğası ve sıcak insanlarıyla her köyümüz ayrı güzel.",
      'Ergene Ovası’ndan Meriç sınırına elli üç köyümüz, Kırcasalih beldemiz ve tüm mahallelerimizin yeri gönlümüzde ayrı.',
      'Köy kahvesinin samimi muhabbeti mi, bereketli toprağı mı? Sizin köyünüzü özel kılan en güzel özellik ne?',
      'Hemen köyünüzü yorumlara yazın, hemşehrilerinizi etiketleyin ve sayfamızı takip etmeyi unutmayın!',
    ];
  }
  if (type === 'daily_digest') {
    return [
      "Uzunköprü'de bugün neler var? İşte şehrimizin günlük rehberi!",
      'Her sabah saat sekizde günlük hava durumu ve saat dokuzda güncel nöbetçi eczane bilgileri sayfamızda.',
      'Uzunköprü ve Edirne genelinden doğrulanmış, gerçek fotoğraflı anlık yerel haberler ve resmi duyurular.',
      'Uzunköprüspor maç takvimi, canlı sonuçlar, puan durumu ve haftalık yaşam rehberi.',
      "Şehrimizde olup bitenlerden habersiz kalmamak için, Uzunköprü'de Yaşam sayfasını beğenip takip etmeyi unutmayın!",
    ];
  }
  return [
    "Tarihi taş köprümüzün şehri Uzunköprü'nün dijital buluşma noktasına hoş geldiniz!",
    'Her sabah düzenli hava durumu ve güncel nöbetçi eczane rehberi tam vaktinde ekranınızda.',
    'Belediye, kaymakamlık ve şehrimizden doğru, tarafsız, gerçek fotoğraflı yerel haberler.',
    'Sarı yeşil sevdamız Uzunköprüspor heyecanı ve her hafta özel kültür yaşam içerikleri.',
    "Ailemize katılmak için Uzunköprü'de Yaşam sayfasını hemen beğenin ve takip edin!",
  ];
}

async function synthesizeTurkishVoiceover(paragraphs, gender = 'male') {
  const keys = [
    ...new Set(
      [process.env.GEMINI_FB_API_KEY, process.env.GEMINI_API_KEY]
        .flatMap((s) => String(s || '').split(','))
        .map((k) => k.trim())
        .filter(Boolean)
    ),
  ];
  if (!voiceoverEnabled || keys.length === 0) {
    console.log('ℹ️ Seslendirme kapalı veya GEMINI_API_KEY tanımlı değil; sadece akustik fon müziği kullanılacak.');
    return null;
  }

  const voiceName = gender === 'female' ? 'Aoede' : 'Orus';
  const styleTone =
    gender === 'female'
      ? 'sıcak, samimi, akıcı ve enerjik bir Türkçe televizyon sunucusu tonuyla'
      : 'tok, sıcak, güven veren, akıcı ve doğal bir Türkçe belgesel ve haber spikeri tonuyla';

  const promptText =
    `Aşağıdaki metni ${styleTone} seslendir. Her paragraf arasında yarım saniyelik belirgin ve doğal bir nefes es'i bırak:\n\n` +
    paragraphs.join('\n\n');

  const payload = JSON.stringify({
    contents: [{ parts: [{ text: promptText }] }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName },
        },
      },
    },
  });

  for (const apiKey of keys) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        console.log(`🎙️ Gemini 2.5 Flash TTS Türkçe seslendirme üretiliyor (Spiker: ${voiceName}, deneme ${attempt})...`);
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
            body: payload,
            signal: AbortSignal.timeout(110000),
          }
        );
        const data = await res.json();
        const inline = data?.candidates?.[0]?.content?.parts?.find((p) => p?.inlineData?.data)?.inlineData;
        if (!res.ok || !inline?.data) {
          throw new Error(data?.error?.message || `HTTP ${res.status}`);
        }
        const pcmBuf = Buffer.from(inline.data, 'base64');
        const rateMatch = String(inline.mimeType || '').match(/rate=(\d+)/i);
        const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
        const durationSec = pcmBuf.length / (sampleRate * 2);
        console.log(`✅ Türkçe seslendirme hazır: ${durationSec.toFixed(2)} sn (${pcmBuf.length} bytes, ${sampleRate} Hz, ses: ${voiceName})`);
        return { pcmBuf, sampleRate, durationSec, voiceName };
      } catch (err) {
        console.warn(`⚠️ TTS denemesi başarısız (${err.message})`);
        await sleep(1800 * attempt);
      }
    }
  }
  console.warn('⚠️ Seslendirme üretilemedi, müzikli moda geri dönülüyor.');
  return null;
}

function detectSceneWindowsFromPcm(pcmBuf, sampleRate, paragraphs) {
  const sceneCount = paragraphs.length;
  const totalSamples = Math.floor(pcmBuf.length / 2);
  const voDur = totalSamples / sampleRate;
  const winSamples = Math.floor(sampleRate * 0.02); // 20 ms
  const rms = [];

  for (let i = 0; i + winSamples <= totalSamples; i += winSamples) {
    let sum = 0;
    for (let j = 0; j < winSamples; j++) {
      const v = pcmBuf.readInt16LE((i + j) * 2) / 32768;
      sum += v * v;
    }
    rms.push(Math.sqrt(sum / winSamples));
  }

  const activeRms = rms.filter((x) => x > 0.015).sort((a, b) => a - b);
  const medActive = activeRms.length ? activeRms[Math.floor(activeRms.length * 0.5)] : 0.08;
  const silThresh = Math.max(0.0065, Math.min(0.013, medActive * 0.11));

  let firstSpeech = 0;
  let lastSpeech = voDur;
  for (let k = 0; k < rms.length; k++) {
    if (rms[k] > silThresh * 1.5) {
      firstSpeech = k * 0.02;
      break;
    }
  }
  for (let k = rms.length - 1; k >= 0; k--) {
    if (rms[k] > silThresh * 1.5) {
      lastSpeech = (k + 1) * 0.02;
      break;
    }
  }

  // Tüm >= 0.18 sn sessizlik aralıklarını çıkar
  const pauses = [];
  let inSil = false;
  let s0 = 0;
  for (let k = 0; k < rms.length; k++) {
    if (rms[k] < silThresh) {
      if (!inSil) {
        inSil = true;
        s0 = k;
      }
    } else if (inSil) {
      const len = (k - s0) * 0.02;
      if (len >= 0.18) {
        pauses.push({
          start: s0 * 0.02,
          end: k * 0.02,
          mid: ((s0 + k) / 2) * 0.02,
          len,
        });
      }
      inSil = false;
    }
  }

  // "Bir:", "İki:" gibi kısa geçiş kelimelerinin iki yanındaki es'leri tek paragraf-başı kümesinde birleştir
  const clusters = [];
  for (const p of pauses) {
    if (p.start < firstSpeech + 1.2 || p.end > lastSpeech - 1.2) continue;
    const prev = clusters[clusters.length - 1];
    if (prev && p.start - prev.end < 0.65) {
      prev.end = p.end;
      prev.totalSilence += p.len;
      prev.pauses.push(p);
    } else {
      clusters.push({
        start: p.start,
        end: p.end,
        cutTime: p.mid, // İlk es'in tam ortası -> yeni slayt tam "Bir:", "İki:" denmeden önce açılır!
        totalSilence: p.len,
        pauses: [p],
      });
    }
  }

  const charLengths = paragraphs.map((p) => p.length);
  const totalChars = charLengths.reduce((a, b) => a + b, 0);
  const speechSpan = Math.max(4, lastSpeech - firstSpeech);

  const cuts = [0];
  let cumChars = 0;
  for (let b = 1; b < sceneCount; b++) {
    cumChars += charLengths[b - 1];
    const expected = firstSpeech + speechSpan * (cumChars / totalChars);
    const prevCutRaw = cuts[b - 1] === 0 ? firstSpeech : cuts[b - 1] - VO_LEAD_IN_SEC;
    const minT = Math.max(prevCutRaw + 2.0, expected - 4.4);
    const maxT = Math.min(lastSpeech - 1.8, expected + 4.4);

    let bestCluster = null;
    let bestScore = -Infinity;
    for (const c of clusters) {
      if (c.cutTime < minT || c.cutTime > maxT) continue;
      const score = c.totalSilence - 0.14 * Math.abs(c.cutTime - expected);
      if (score > bestScore) {
        bestScore = score;
        bestCluster = c;
      }
    }

    const chosenRaw = bestCluster ? bestCluster.cutTime : Math.max(prevCutRaw + 2.2, expected);
    cuts.push(Number((chosenRaw + VO_LEAD_IN_SEC).toFixed(2)));
  }

  const totalDurationSec = Math.ceil((VO_LEAD_IN_SEC + lastSpeech + 1.05) * 2) / 2;
  cuts.push(totalDurationSec);

  const sceneWindows = [];
  for (let i = 0; i < sceneCount; i++) {
    sceneWindows.push({ start: cuts[i], end: cuts[i + 1] });
  }
  console.log(
    '🎬 Ses-Görüntü tam senkron sahne aralıkları:',
    sceneWindows.map((w, idx) => `Sahne ${idx + 1}: ${w.start.toFixed(2)}s-${w.end.toFixed(2)}s`).join(' | ')
  );
  return { totalDurationSec, sceneWindows };
}

function findChromeBinary() {
  const candidates = [
    process.env.CHROME_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium-browser',
    '/usr/bin/chromium',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) || null;
}

// Telifsiz sıcak akustik fon müziği + varsa Türkçe stüdyo seslendirme (otomatik ducking miksajlı)
function generateWarmAcousticWav(filePath, durationSec = DEFAULT_DURATION_SEC, style = 'intro', sceneWindows = null, voiceover = null) {
  const sampleRate = 44100;
  const totalSamples = Math.floor(sampleRate * durationSec);
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  const chords =
    style === 'five_facts'
      ? [
          // Belgesel ağırlığına yakışan sıcak, asil Re Minör -> Si Bemol -> Fa -> Do -> Sol Minör -> Re Majör yürüyüşü
          { bass: 146.83, pad: [293.66, 349.23, 440.0, 523.25], arp: [293.66, 440.0, 523.25, 587.33, 523.25, 440.0] },
          { bass: 116.54, pad: [233.08, 349.23, 440.0, 587.33], arp: [233.08, 349.23, 440.0, 587.33, 523.25, 440.0] },
          { bass: 174.61, pad: [349.23, 440.0, 523.25, 659.25], arp: [349.23, 440.0, 523.25, 659.25, 587.33, 523.25] },
          { bass: 130.81, pad: [261.63, 329.63, 392.0, 587.33], arp: [261.63, 392.0, 493.88, 587.33, 523.25, 392.0] },
          { bass: 196.0, pad: [293.66, 392.0, 466.16, 587.33], arp: [392.0, 466.16, 587.33, 698.46, 587.33, 466.16] },
          { bass: 146.83, pad: [293.66, 369.99, 440.0, 587.33], arp: [293.66, 440.0, 554.37, 659.25, 587.33, 739.99] },
        ]
      : style === 'villages_poll'
        ? [
            { bass: 196.0, pad: [392.0, 493.88, 587.33, 739.99], arp: [392.0, 493.88, 587.33, 783.99, 659.25, 587.33] },
            { bass: 146.83, pad: [293.66, 369.99, 440.0, 659.25], arp: [293.66, 440.0, 587.33, 659.25, 587.33, 440.0] },
            { bass: 164.81, pad: [329.63, 392.0, 493.88, 587.33], arp: [329.63, 392.0, 493.88, 659.25, 587.33, 493.88] },
            { bass: 130.81, pad: [261.63, 392.0, 493.88, 587.33], arp: [261.63, 392.0, 523.25, 659.25, 587.33, 493.88] },
            { bass: 196.0, pad: [392.0, 493.88, 587.33, 880.0], arp: [392.0, 587.33, 783.99, 880.0, 783.99, 987.77] },
          ]
        : [
            { bass: 174.61, pad: [349.23, 440.0, 523.25, 659.25], arp: [349.23, 440.0, 523.25, 659.25, 523.25, 440.0] },
            { bass: 130.81, pad: [261.63, 329.63, 392.0, 587.33], arp: [261.63, 392.0, 440.0, 587.33, 523.25, 392.0] },
            { bass: 146.83, pad: [293.66, 349.23, 440.0, 523.25], arp: [293.66, 440.0, 523.25, 659.25, 523.25, 440.0] },
            { bass: 116.54, pad: [233.08, 349.23, 440.0, 587.33], arp: [349.23, 440.0, 587.33, 698.46, 587.33, 523.25] },
            { bass: 174.61, pad: [349.23, 440.0, 523.25, 783.99], arp: [349.23, 523.25, 659.25, 783.99, 659.25, 880.0] },
          ];

  const barLen = durationSec > 20 ? 4.0 : 3.0;

  // 1) Sıcak stereo pad + ölçü başı yumuşak bas
  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const sc = chords[Math.floor(t / barLen) % chords.length];
    const localT = t % barLen;

    const padAttack = Math.min(1, localT / 0.35);
    const padRelease = localT > barLen - 0.35 ? Math.max(0.38, 1 - (localT - (barLen - 0.35)) / 0.55) : 1;
    const padEnv = padAttack * padRelease * 0.048;

    let padL = 0;
    let padR = 0;
    for (let n = 0; n < sc.pad.length; n++) {
      const f = sc.pad[n];
      const detune = n % 2 === 0 ? 1.0018 : 0.9982;
      padL += Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(2 * Math.PI * f * 2 * t);
      padR += Math.sin(2 * Math.PI * f * detune * t + 0.35) + 0.25 * Math.sin(2 * Math.PI * f * 2 * detune * t);
    }
    left[i] += padL * padEnv;
    right[i] += padR * padEnv;

    const beatPos = localT % 1.0;
    const bassEnv = Math.min(1, beatPos / 0.015) * Math.exp(-beatPos * 3.2) * 0.16;
    const bassSig = Math.sin(2 * Math.PI * sc.bass * t) + 0.32 * Math.sin(2 * Math.PI * sc.bass * 2 * t);
    left[i] += bassSig * bassEnv;
    right[i] += bassSig * bassEnv;
  }

  // 2) Akustik marimba/gitar arpej notaları
  const stepSec = 0.25;
  const totalSteps = Math.floor((durationSec - 0.35) / stepSec);
  for (let step = 0; step < totalSteps; step++) {
    const noteStart = step * stepSec;
    const sc = chords[Math.floor(noteStart / barLen) % chords.length];
    const freq = sc.arp[step % sc.arp.length];
    const pan = 0.5 + 0.26 * Math.sin(step * 1.15);
    const accent = step % 4 === 0 ? 1.0 : step % 2 === 0 ? 0.76 : 0.62;
    const noteDur = 0.85;
    const startIdx = Math.floor(noteStart * sampleRate);
    const endIdx = Math.min(totalSamples, startIdx + Math.floor(noteDur * sampleRate));

    for (let i = startIdx; i < endIdx; i++) {
      const nt = (i - startIdx) / sampleRate;
      const att = Math.min(1, nt / 0.006);
      const body = Math.sin(2 * Math.PI * freq * nt) * Math.exp(-nt * 4.4);
      const harm2 = 0.38 * Math.sin(2 * Math.PI * freq * 2 * nt) * Math.exp(-nt * 10.5);
      const harm3 = 0.14 * Math.sin(2 * Math.PI * freq * 3 * nt) * Math.exp(-nt * 18.0);
      const sample = att * (body + harm2 + harm3) * 0.165 * accent;
      left[i] += sample * (1 - pan * 0.45);
      right[i] += sample * (0.55 + pan * 0.45);
    }
  }

  // 3) Sahne geçişlerinde zarif kristal geçiş tınısı
  const chimeFreqs = [1046.5, 1318.5, 1567.98];
  const cutTimes = sceneWindows ? sceneWindows.map((w) => (w.start < 0.02 ? 0.02 : w.start)) : [0.02, 3.0, 6.0, 9.0, 12.0];
  const chimeLevel = voiceover ? 0.022 : 0.045;
  for (const cutSec of cutTimes) {
    chimeFreqs.forEach((cf, idx) => {
      const s0 = Math.floor((cutSec + idx * 0.045) * sampleRate);
      const s1 = Math.min(totalSamples, s0 + Math.floor(0.9 * sampleRate));
      for (let i = s0; i < s1; i++) {
        const ct = (i - s0) / sampleRate;
        const env = Math.min(1, ct / 0.008) * Math.exp(-ct * 5.2) * chimeLevel;
        const sig = Math.sin(2 * Math.PI * cf * ct);
        left[i] += sig * env * (idx % 2 === 0 ? 1.0 : 0.7);
        right[i] += sig * env * (idx % 2 === 1 ? 1.0 : 0.7);
      }
    });
  }

  // 4) Yumuşak stereo yankı
  const delaySamples = Math.floor(0.375 * sampleRate);
  for (let i = delaySamples; i < totalSamples; i++) {
    left[i] += right[i - delaySamples] * 0.18;
    right[i] += left[i - delaySamples] * 0.18;
  }

  // 5) Türkçe Stüdyo Seslendirme Resampling (24kHz -> 44.1kHz Catmull-Rom) + Otomatik Fon Müziği Kısma (Ducking)
  let vo44 = null;
  let duckEnv = null;
  if (voiceover?.pcmBuf && voiceover.pcmBuf.length > 100) {
    const srcRate = voiceover.sampleRate || 24000;
    const srcLen = Math.floor(voiceover.pcmBuf.length / 2);
    const src = new Float32Array(srcLen);
    const absVals = [];
    for (let i = 0; i < srcLen; i++) {
      const v = voiceover.pcmBuf.readInt16LE(i * 2) / 32768;
      src[i] = v;
      const av = Math.abs(v);
      if (av > 0.02) absVals.push(av);
    }
    absVals.sort((a, b) => a - b);
    const p98 = absVals.length ? absVals[Math.floor(absVals.length * 0.98)] : 0.5;
    const normGain = Math.min(2.4, Math.max(0.85, 0.78 / Math.max(0.08, p98)));

    vo44 = new Float32Array(totalSamples);
    const leadSamples = Math.floor(VO_LEAD_IN_SEC * sampleRate);
    const ratio = srcRate / sampleRate;
    const normTanh = Math.tanh(1.18);

    for (let i = leadSamples; i < totalSamples; i++) {
      const pos = (i - leadSamples) * ratio;
      const idx = Math.floor(pos);
      if (idx >= srcLen - 1) break;
      const frac = pos - idx;
      const y0 = src[Math.max(0, idx - 1)];
      const y1 = src[idx];
      const y2 = src[Math.min(srcLen - 1, idx + 1)];
      const y3 = src[Math.min(srcLen - 1, idx + 2)];
      // Catmull-Rom kübik interpolasyon
      const c0 = y1;
      const c1 = 0.5 * (y2 - y0);
      const c2 = y0 - 2.5 * y1 + 2 * y2 - 0.5 * y3;
      const c3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2);
      const raw = ((c3 * frac + c2) * frac + c1) * frac + c0;
      vo44[i] = (Math.tanh(raw * normGain * 1.18) / normTanh) * 0.86;
    }

    // 45 ms ileri-bakışlı (lookahead) yumuşak konuşma zarfı -> spiker konuşurken müzik %20'ye iner, nefes aralarında %46'ya yükselir
    duckEnv = new Float32Array(totalSamples);
    const lookahead = Math.floor(0.045 * sampleRate);
    const attCoeff = 1 - Math.exp(-1 / (0.025 * sampleRate));
    const relCoeff = 1 - Math.exp(-1 / (0.42 * sampleRate));
    let env = 0;
    for (let i = 0; i < totalSamples; i++) {
      const lookIdx = Math.min(totalSamples - 1, i + lookahead);
      const target = Math.min(1, Math.abs(vo44[lookIdx]) * 4.4);
      env += (target - env) * (target > env ? attCoeff : relCoeff);
      duckEnv[i] = 0.46 - 0.26 * env;
    }
  }

  const dataSize = totalSamples * 4;
  const wav = Buffer.alloc(44 + dataSize);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + dataSize, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 4, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const fadeIn = Math.min(1, t / 0.25);
    const fadeOut = t > durationSec - 1.05 ? Math.max(0, (durationSec - t) / 1.05) : 1;
    const musicGain = fadeIn * fadeOut * (duckEnv ? duckEnv[i] : 1.15);
    const voiceSample = vo44 ? vo44[i] : 0;
    const l = Math.tanh(left[i] * musicGain + voiceSample) * 0.93;
    const r = Math.tanh(right[i] * musicGain + voiceSample) * 0.93;
    wav.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(l * 32767))), offset);
    wav.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(r * 32767))), offset + 2);
    offset += 4;
  }

  fs.writeFileSync(filePath, wav);
}

function readLocalAssetDataUri(relPath, mime = 'image/jpeg') {
  const full = path.resolve(relPath);
  const buf = fs.readFileSync(full);
  return `data:${mime};base64,${buf.toString('base64')}`;
}

async function fetchLiveCardDataUri(url, fallbackRelPath, fallbackMime = 'image/png') {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (res.ok) {
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > 15000) {
        const ct = (res.headers.get('content-type') || 'image/png').split(';')[0].trim();
        console.log(`Canlı kart alındı (${url.replace(appUrl, '')}): ${buf.length} bytes`);
        return `data:${ct};base64,${buf.toString('base64')}`;
      }
    }
  } catch (err) {
    console.warn(`Canlı kart yedeğe geçti (${url}): ${err.message}`);
  }
  return readLocalAssetDataUri(fallbackRelPath, fallbackMime);
}

async function fetchJsonSafe(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function buildReelRendererHtml(assets, meta, totalFrames) {
  return `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="UTF-8">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet">
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; background: #091525; }
  canvas { display: block; width: ${WIDTH}px; height: ${HEIGHT}px; }
</style>
</head>
<body>
<canvas id="cv" width="${WIDTH}" height="${HEIGHT}"></canvas>
<script>
const ASSETS_SRC = ${JSON.stringify(assets)};
const META = ${JSON.stringify(meta)};
const W = ${WIDTH};
const H = ${HEIGHT};
const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
const IMGS = {};

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function easeOutCubic(x) { const t = clamp(x, 0, 1); return 1 - Math.pow(1 - t, 3); }
function easeOutBack(x) {
  const t = clamp(x, 0, 1);
  const c1 = 1.45;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}
function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

window.initAssets = async () => {
  await document.fonts.ready;
  const entries = Object.entries(ASSETS_SRC);
  for (const [key, src] of entries) {
    const im = new Image();
    im.src = src;
    await new Promise((res, rej) => {
      im.onload = res;
      im.onerror = () => rej(new Error('Image load failed: ' + key));
    });
    if (im.decode) { try { await im.decode(); } catch {} }
    IMGS[key] = im;
  }
  return true;
};

function roundRectPath(x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawCoverPhoto(img, zoom, panX, panY, alpha = 1) {
  if (!img) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const baseScale = Math.max(W / img.naturalWidth, H / img.naturalHeight);
  const scale = baseScale * zoom;
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  const dx = (W - dw) * (0.5 + panX);
  const dy = (H - dh) * (0.5 + panY);
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();
}

function drawCinematicScrim(topStrength = 0.72, midStrength = 0.24, botStrength = 0.88) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0.0, 'rgba(8, 19, 34, ' + topStrength + ')');
  g.addColorStop(0.28, 'rgba(8, 19, 34, ' + midStrength + ')');
  g.addColorStop(0.58, 'rgba(8, 19, 34, ' + (midStrength + 0.14) + ')');
  g.addColorStop(1.0, 'rgba(7, 17, 31, ' + botStrength + ')');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function drawCircularLogo(cx, cy, radius, ringWidth = 5) {
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, radius + ringWidth, 0, Math.PI * 2);
  const rg = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
  rg.addColorStop(0, '#FCE09B');
  rg.addColorStop(0.5, '#DDA73A');
  rg.addColorStop(1, '#F8D47C');
  ctx.fillStyle = rg;
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  const lg = IMGS.logo;
  // Logodaki dairesel amblemi tam ortalayarak yakınlaştır
  const cropPad = lg.naturalWidth * 0.11;
  ctx.drawImage(
    lg,
    cropPad,
    cropPad,
    lg.naturalWidth - cropPad * 2,
    lg.naturalHeight - cropPad * 2,
    cx - radius,
    cy - radius,
    radius * 2,
    radius * 2
  );
  ctx.restore();
}

function drawTopBroadcastBar(t, sceneIdx) {
  ctx.save();
  const wins = META.sceneWindows || [
    { start: 0, end: 3 },
    { start: 3, end: 6 },
    { start: 6, end: 9 },
    { start: 9, end: 12 },
    { start: 12, end: 15 },
  ];
  const segCount = wins.length;
  const barY = 116;
  const totalW = W - 136;
  const gap = 10;
  const segW = (totalW - gap * (segCount - 1)) / segCount;
  for (let i = 0; i < segCount; i++) {
    const sx = 68 + i * (segW + gap);
    roundRectPath(sx, barY, segW, 7, 4);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.fill();

    const wDur = Math.max(0.1, wins[i].end - wins[i].start);
    const fillRatio = clamp((t - wins[i].start) / wDur, 0, 1);
    if (fillRatio > 0) {
      roundRectPath(sx, barY, segW * fillRatio, 7, 4);
      ctx.fillStyle = '#F6C85F';
      ctx.fill();
    }
  }

  // Kurumsal üst kimlik satırı (ara sahnelerde tam başlık + sesli yayın rozeti)
  if (sceneIdx >= 1 && sceneIdx <= segCount - 2) {
    const hy = 178;
    const badgeW = META.hasVoiceover ? 510 : 470;
    roundRectPath(68, hy - 36, badgeW, 74, 37);
    ctx.fillStyle = 'rgba(11, 25, 44, 0.76)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(246, 200, 95, 0.48)';
    ctx.stroke();

    drawCircularLogo(110, hy + 1, 27, 2.5);
    ctx.font = '800 26px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText("Uzunköprü'de Yaşam", 152, hy - 5);

    ctx.font = '600 17px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#F6C85F';
    ctx.fillText(META.hasVoiceover ? '🔊 Sesli Özel İçerik • Uzunköprü' : '● Yerel Topluluk & Haber', 153, hy + 20);
  }
  ctx.restore();
}

function drawPillTag(cx, cy, text, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = '800 23px "Plus Jakarta Sans", sans-serif';
  const tw = ctx.measureText(text).width;
  const pw = tw + 56;
  const ph = 52;
  roundRectPath(cx - pw / 2, cy - ph / 2, pw, ph, 26);
  ctx.fillStyle = 'rgba(15, 34, 58, 0.82)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(246, 200, 95, 0.78)';
  ctx.stroke();

  ctx.fillStyle = '#FCE29F';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy + 1);
  ctx.restore();
}

function drawFramedCard(img, cx, cy, size, angleDeg, alpha, badgeText) {
  if (!img || alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  ctx.rotate((angleDeg * Math.PI) / 180);

  // Dış gölge + beyaz çerçeve
  ctx.save();
  ctx.shadowColor = 'rgba(4, 12, 24, 0.58)';
  ctx.shadowBlur = 38;
  ctx.shadowOffsetY = 18;
  roundRectPath(-size / 2 - 8, -size / 2 - 8, size + 16, size + 16, 30);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRectPath(-size / 2, -size / 2, size, size, 22);
  ctx.clip();
  ctx.drawImage(img, -size / 2, -size / 2, size, size);
  ctx.restore();

  if (badgeText) {
    ctx.font = '800 21px "Plus Jakarta Sans", sans-serif';
    const bw = ctx.measureText(badgeText).width + 38;
    const bh = 44;
    roundRectPath(-bw / 2, size / 2 - 16, bw, bh, 22);
    ctx.fillStyle = '#0D223A';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#F6C85F';
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, 0, size / 2 + 6);
  }
  ctx.restore();
}

function drawGlassRow(cx, cy, w, h, icon, title, subtitle, progress) {
  if (progress <= 0.01) return;
  const p = easeOutCubic(progress);
  const yOff = (1 - p) * 38;
  ctx.save();
  ctx.globalAlpha = clamp(progress * 1.25, 0, 1);
  ctx.translate(0, yOff);

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.32)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  roundRectPath(cx - w / 2, cy - h / 2, w, h, 26);
  ctx.fillStyle = 'rgba(12, 27, 47, 0.84)';
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.stroke();
  ctx.restore();

  // Sol ikon dairesi
  const icX = cx - w / 2 + 58;
  ctx.beginPath();
  ctx.arc(icX, cy, 31, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(246, 200, 95, 0.22)';
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 31px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(icon, icX, cy + 2);

  ctx.textAlign = 'left';
  if (subtitle) {
    ctx.font = '800 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(title, cx - w / 2 + 110, cy - 14);

    ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#F6C85F';
    ctx.fillText(subtitle, cx - w / 2 + 110, cy + 20);
  } else {
    ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(title, cx - w / 2 + 110, cy + 1);
  }
  ctx.restore();
}

function drawHeadlinePair(line1, line2, y1, size, goldSecondLine, progress) {
  const p = easeOutCubic(progress);
  ctx.save();
  ctx.globalAlpha = clamp(progress * 1.3, 0, 1);
  ctx.translate(0, (1 - p) * 32);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 6;

  ctx.font = '800 ' + size + 'px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(line1, W / 2, y1);

  if (line2) {
    ctx.fillStyle = goldSecondLine ? '#F6C85F' : '#FFFFFF';
    ctx.fillText(line2, W / 2, y1 + size * 1.2);
  }
  ctx.restore();
}

// --- 5 SAHNE ÇİZİMLERİ (TAM 15.0 SANİYE) ---

function renderScene0(lt, dur = 3.0) {
  // 0.0 - 3.0s: Gerçek Tarihi Uzunköprü Taş Köprüsü Gün Batımı + Güçlü Giriş
  const u = clamp(lt / dur, 0, 1);
  drawCoverPhoto(IMGS.bridgeSunset, 1.03 + u * 0.08, -0.08 + u * 0.16, 0.02);
  drawCinematicScrim(0.65, 0.22, 0.88);

  const logoP = easeOutBack(lt / 0.65);
  ctx.save();
  ctx.translate(W / 2, 435);
  ctx.scale(0.75 + 0.25 * logoP, 0.75 + 0.25 * logoP);
  drawCircularLogo(0, 0, 118, 6);
  ctx.restore();

  drawPillTag(W / 2, 645, "📍 TRAKYA'NIN KALBİ • UZUNKÖPRÜ", smoothstep(0.1, 0.55, lt));

  if (META.reelType === 'daily_digest') {
    drawHeadlinePair("Uzunköprü'de", 'Bugün Neler Var?', 775, 76, true, smoothstep(0.18, 0.75, lt));
    drawGlassRow(W / 2, 1085, 850, 108, '📅', META.dateLabel, 'Günlük Şehir Özeti • 15 Saniye', smoothstep(0.45, 1.05, lt));
  } else {
    drawHeadlinePair("Uzunköprü'de", 'Neler Oluyor?', 775, 80, true, smoothstep(0.18, 0.75, lt));

    const subP = smoothstep(0.42, 1.0, lt);
    ctx.save();
    ctx.globalAlpha = subP;
    ctx.translate(0, (1 - easeOutCubic(subP)) * 22);
    ctx.font = '600 36px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#EEF4FC';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 18;
    ctx.fillText('Şehrimizin güncel haberleri, günlük rehberi', W / 2, 995);
    ctx.fillText('ve tüm gelişmeleri tek sayfada!', W / 2, 1048);
    ctx.restore();

    drawGlassRow(
      W / 2,
      1395,
      860,
      106,
      '🌉',
      "Uzunköprü'de Yaşam",
      'Tarihi Şehrimizin Dijital Buluşma Noktası',
      smoothstep(0.6, 1.2, lt)
    );
  }
}

function renderScene1(lt, dur = 3.0) {
  // 3.0 - 6.0s: Gerçek Uzunköprü Çarşı Caddesi + Canlı 08:00 Hava Durumu & 09:00 Nöbetçi Eczane Kartları
  const u = clamp(lt / dur, 0, 1);
  drawCoverPhoto(IMGS.carsiCadde, 1.04 + u * 0.08, 0.06 - u * 0.12, 0.0);
  drawCinematicScrim(0.76, 0.34, 0.9);

  drawPillTag(W / 2, 290, '☀️ HER SABAH DÜZENLİ ŞEHİR REHBERİ', smoothstep(0.05, 0.45, lt));
  drawHeadlinePair('Her Sabah Tam Vaktinde', 'Günlük Rehberiniz', 385, 58, true, smoothstep(0.1, 0.6, lt));

  const c1 = easeOutBack(clamp((lt - 0.18) / 0.65, 0, 1));
  const c2 = easeOutBack(clamp((lt - 0.34) / 0.65, 0, 1));

  drawFramedCard(
    IMGS.weatherCard,
    315,
    795 + (1 - c1) * 90,
    415,
    -4.2,
    clamp((lt - 0.15) * 3, 0, 1),
    '🕗 Her Sabah 08:00'
  );
  drawFramedCard(
    IMGS.pharmacyCard,
    765,
    815 + (1 - c2) * 90,
    415,
    4.2,
    clamp((lt - 0.3) * 3, 0, 1),
    '🕘 Her Sabah 09:00'
  );

  drawGlassRow(
    W / 2,
    1205,
    880,
    106,
    '🌤️',
    'Günlük Hava Durumu',
    META.weatherLine || 'Uzunköprü sabah, öğle ve akşam tahmini',
    smoothstep(0.45, 0.95, lt)
  );
  drawGlassRow(
    W / 2,
    1340,
    880,
    106,
    '💊',
    'Nöbetçi Eczane Bilgisi',
    META.pharmacyLine || 'Güncel nöbetçi eczane adres ve telefonu',
    smoothstep(0.62, 1.12, lt)
  );
}

function renderScene2(lt, dur = 3.0) {
  // 6.0 - 9.0s: Gerçek T.C. Uzunköprü Hükümet Konağı + Doğrulanmış Yerel Haber & Özel İçerikler
  const u = clamp(lt / dur, 0, 1);
  drawCoverPhoto(IMGS.hukumetKonagi, 1.03 + u * 0.08, -0.06 + u * 0.12, -0.02);
  drawCinematicScrim(0.78, 0.36, 0.92);

  drawPillTag(W / 2, 290, '📰 DOĞRU • TARAFSIZ • GERÇEK HABER', smoothstep(0.05, 0.45, lt));
  drawHeadlinePair('Uzunköprü ve Edirne’den', 'Anlık Gündem & Duyurular', 385, 55, true, smoothstep(0.1, 0.6, lt));

  const c1 = easeOutBack(clamp((lt - 0.18) / 0.65, 0, 1));
  const c2 = easeOutBack(clamp((lt - 0.34) / 0.65, 0, 1));

  drawFramedCard(
    IMGS.mapCard,
    755,
    800 + (1 - c2) * 85,
    405,
    4.5,
    clamp((lt - 0.28) * 3, 0, 1),
    '🗺️ Özel İçerikler'
  );
  drawFramedCard(
    IMGS.newsCard,
    330,
    805 + (1 - c1) * 85,
    420,
    -3.5,
    clamp((lt - 0.15) * 3, 0, 1),
    '⚡ Anlık Yerel Haber'
  );

  drawGlassRow(
    W / 2,
    1185,
    880,
    102,
    '🏛️',
    'Belediye & Resmi Kurum Duyuruları',
    'Kaymakamlık, Valilik, kesinti ve resmi açıklamalar',
    smoothstep(0.42, 0.92, lt)
  );
  drawGlassRow(
    W / 2,
    1312,
    880,
    102,
    '📸',
    'Gerçek Olay Fotoğrafları & 5N1K Haber',
    META.newsLine || 'Sadece doğrulanmış, kaliteli yerel gazetecilik',
    smoothstep(0.58, 1.08, lt)
  );
  drawGlassRow(
    W / 2,
    1439,
    880,
    102,
    '💛',
    'Şehrin Vefası, Tarih ve Kültür',
    'Esnafımız, gençlerimizin başarıları ve Uzunköprü tarihi',
    smoothstep(0.74, 1.24, lt)
  );
}

function renderScene3(lt, dur = 3.0) {
  // 9.0 - 12.0s: Gerçek Gündüz Taş Köprü Kemerleri + Uzunköprüspor & Haftalık Yaşam/Burç
  const u = clamp(lt / dur, 0, 1);
  drawCoverPhoto(IMGS.kopruGunduz, 1.04 + u * 0.08, 0.05 - u * 0.1, 0.0);
  drawCinematicScrim(0.76, 0.32, 0.9);

  drawPillTag(W / 2, 290, '⚽ UZUNKÖPRÜSPOR & SOSYAL YAŞAM', smoothstep(0.05, 0.45, lt));
  drawHeadlinePair('Takımımızın Heyecanı,', 'Haftalık Yaşam Rehberi', 385, 57, true, smoothstep(0.1, 0.6, lt));

  const c1 = easeOutBack(clamp((lt - 0.18) / 0.65, 0, 1));
  const c2 = easeOutBack(clamp((lt - 0.34) / 0.65, 0, 1));

  drawFramedCard(
    IMGS.sportCard,
    315,
    800 + (1 - c1) * 90,
    415,
    -4.0,
    clamp((lt - 0.15) * 3, 0, 1),
    '⚽ Uzunköprüspor'
  );
  drawFramedCard(
    IMGS.horoscopeCard,
    765,
    815 + (1 - c2) * 90,
    415,
    4.0,
    clamp((lt - 0.3) * 3, 0, 1),
    '✨ Pazar 20:00'
  );

  drawGlassRow(
    W / 2,
    1205,
    880,
    106,
    '🏆',
    'Fikstür, Maç Sonucu & Puan Durumu',
    'Sarı-Yeşil temsilcimizin tüm maçları anında sayfada',
    smoothstep(0.45, 0.95, lt)
  );
  drawGlassRow(
    W / 2,
    1340,
    880,
    106,
    '🌟',
    'Haftalık Burç Yorumları & Etkinlikler',
    'Her Pazar 20:00’de 12 burç özel albümü ve kültür takvimi',
    smoothstep(0.62, 1.12, lt)
  );
}

function renderScene4(lt, dur = 3.0) {
  // 12.0 - 15.0s: Gerçek Tarihi Telli Çeşme & Taş Köprü Kapanış — Beğenin & Takip Edin Daveti
  const u = clamp(lt / dur, 0, 1);
  drawCoverPhoto(IMGS.telliCesme, 1.03 + u * 0.07, 0.0, -0.04 + u * 0.08);
  drawCinematicScrim(0.8, 0.62, 0.92);

  const logoP = easeOutBack(clamp(lt / 0.6, 0, 1));
  ctx.save();
  ctx.translate(W / 2, 415);
  ctx.scale(0.82 + 0.18 * logoP, 0.82 + 0.18 * logoP);
  drawCircularLogo(0, 0, 122, 6);
  ctx.restore();

  drawPillTag(W / 2, 625, '🤝 AİLEMİZE SİZ DE KATILIN', smoothstep(0.08, 0.5, lt));
  drawHeadlinePair('Şehrimizden Habersiz', 'Kalmayın!', 745, 72, true, smoothstep(0.15, 0.68, lt));

  const subP = smoothstep(0.35, 0.85, lt);
  ctx.save();
  ctx.globalAlpha = subP;
  ctx.font = '600 34px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#E8F0FA';
  ctx.textAlign = 'center';
  ctx.fillText('Uzunköprü’den tüm haber ve duyurular için', W / 2, 955);
  ctx.fillText('sayfamızı hemen beğenin ve takip edin.', W / 2, 1005);
  ctx.restore();

  // Canlı nabız (pulse) efektli altın "Sayfayı Beğen & Takip Et" davet butonu
  const btnEntry = easeOutBack(clamp((lt - 0.42) / 0.55, 0, 1));
  const pulse = lt > 1.0 ? 1 + 0.032 * Math.sin((lt - 1.0) * 7.5) : 1;
  ctx.save();
  ctx.globalAlpha = clamp((lt - 0.38) * 3, 0, 1);
  ctx.translate(W / 2, 1175 + (1 - btnEntry) * 55);
  ctx.scale(pulse, pulse);

  ctx.save();
  ctx.shadowColor = 'rgba(246, 200, 95, 0.48)';
  ctx.shadowBlur = 36;
  ctx.shadowOffsetY = 10;
  roundRectPath(-415, -68, 830, 136, 68);
  const bg = ctx.createLinearGradient(-415, -68, 415, 68);
  bg.addColorStop(0, '#FCE39D');
  bg.addColorStop(0.5, '#F4BE46');
  bg.addColorStop(1, '#E2A225');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#FFF5D6';
  ctx.stroke();
  ctx.restore();

  ctx.font = '800 40px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#0A1A2F';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('👍  Sayfayı Beğen & Takip Et', 0, 2);
  ctx.restore();

  // Alt özet şeridi
  const ftP = smoothstep(0.65, 1.15, lt);
  ctx.save();
  ctx.globalAlpha = ftP;
  ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#F6C85F';
  ctx.textAlign = 'center';
  ctx.fillText('Hava Durumu  •  Nöbetçi Eczane  •  Haber  •  Uzunköprüspor', W / 2, 1355);

  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.fillText('facebook.com/uzunkoprudeyasam', W / 2, 1402);
  ctx.restore();
}

function drawVillageChipGrid(names, startY, lt) {
  const colW = 422;
  const chipH = 82;
  const gapX = 28;
  const gapY = 20;
  const leftX = (W - (colW * 2 + gapX)) / 2;

  for (let i = 0; i < names.length; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const delay = 0.14 + row * 0.09 + col * 0.045;
    const prog = clamp((lt - delay) / 0.48, 0, 1);
    if (prog <= 0.01) continue;

    const sc = 0.86 + 0.14 * easeOutBack(prog);
    const cx = leftX + col * (colW + gapX) + colW / 2;
    const cy = startY + row * (chipH + gapY) + chipH / 2;

    ctx.save();
    ctx.globalAlpha = clamp(prog * 1.35, 0, 1);
    ctx.translate(cx, cy + (1 - easeOutCubic(prog)) * 22);
    ctx.scale(sc, sc);

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.36)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    roundRectPath(-colW / 2, -chipH / 2, colW, chipH, 24);
    ctx.fillStyle = 'rgba(11, 27, 46, 0.86)';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = 'rgba(246, 200, 95, 0.52)';
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(-colW / 2 + 44, 0, 21, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(246, 200, 95, 0.22)';
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('📍', -colW / 2 + 44, 1);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 29px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(names[i], -colW / 2 + 80, 1);
    ctx.restore();
  }
}

function renderVillageScene0(lt, dur = 3.0) {
  // 0.0 - 3.0s: Gerçek Karapınar Köyü (Uzunköprü) DSLR Panoraması + Büyük Soru Başlığı
  const u = clamp(lt / dur, 0, 1);
  drawCoverPhoto(IMGS.koyKarapinar, 1.04 + u * 0.09, -0.1 + u * 0.2, -0.02);
  drawCinematicScrim(0.68, 0.26, 0.88);

  const logoP = easeOutBack(lt / 0.62);
  ctx.save();
  ctx.translate(W / 2, 395);
  ctx.scale(0.76 + 0.24 * logoP, 0.76 + 0.24 * logoP);
  drawCircularLogo(0, 0, 112, 6);
  ctx.restore();

  drawPillTag(W / 2, 595, "💬 UZUNKÖPRÜ'YE SORUYORUZ!", smoothstep(0.08, 0.5, lt));

  const hp = smoothstep(0.16, 0.72, lt);
  ctx.save();
  ctx.globalAlpha = hp;
  ctx.translate(0, (1 - easeOutCubic(hp)) * 30);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 6;

  ctx.font = '800 74px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('İlçemizin', W / 2, 720);
  ctx.fillStyle = '#F6C85F';
  ctx.fillText('En Güzel Köyü', W / 2, 812);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('Sizce Hangisi?', W / 2, 904);
  ctx.restore();

  const subP = smoothstep(0.45, 0.98, lt);
  ctx.save();
  ctx.globalAlpha = subP;
  ctx.font = '600 34px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#EEF5FF';
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 16;
  ctx.fillText('Tatlı rekabet başlasın! Köyünü ve mahalleni', W / 2, 1045);
  ctx.fillText('yorumlarda en üste taşımaya hazır mısın?', W / 2, 1095);
  ctx.restore();

  drawGlassRow(
    W / 2,
    1395,
    880,
    108,
    '🌾',
    '53 Köyümüz • Kırcasalih Beldemiz',
    'Çöpköy, Yeniköy ve Tüm Merkez Mahallelerimizle',
    smoothstep(0.6, 1.15, lt)
  );
}

function renderVillageScene1(lt, dur = 3.0) {
  // 3.0 - 6.0s: Gerçek Çalıköy (Uzunköprü) DSLR Fotoğrafı + 12 Resmi Köyümüz (1. Grup)
  const u = clamp(lt / dur, 0, 1);
  drawCoverPhoto(IMGS.koyCalikoy, 1.04 + u * 0.08, 0.08 - u * 0.16, 0.0);
  drawCinematicScrim(0.76, 0.34, 0.9);

  drawPillTag(W / 2, 285, '🏡 BEREKETLİ TOPRAKLAR • GÜZEL İNSANLAR', smoothstep(0.04, 0.42, lt));
  drawHeadlinePair('Doğası ve Sıcaklığıyla', 'Güzel Köylerimiz', 380, 56, true, smoothstep(0.08, 0.55, lt));

  drawVillageChipGrid(
    [
      'Kurtbey',
      'Hamidiye',
      'Eskiköy',
      'Altınyazı',
      'Kavacık',
      'Çakmakköy',
      'Dereköy',
      'Değirmenci',
      'Karapınar',
      'Çalıköy',
      'Salarlı',
      'Maksutlu',
    ],
    545,
    lt
  );

  const noteP = smoothstep(0.75, 1.25, lt);
  ctx.save();
  ctx.globalAlpha = noteP;
  ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#FCE39D';
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 14;
  ctx.fillText('Sizin köyünüz listede geçti mi? Bekleyin, devamı var! 👇', W / 2, 1225);
  ctx.restore();

  drawGlassRow(
    W / 2,
    1365,
    880,
    104,
    '📸',
    'Gerçek Uzunköprü Kırsalı',
    'Ayçiçeği ve buğday tarlalarıyla Trakya’nın incisi',
    smoothstep(0.65, 1.15, lt)
  );
}

function renderVillageScene2(lt, dur = 3.0) {
  // 6.0 - 9.0s: Gerçek Uzunköprü Çeltik Ovası DSLR Fotoğrafı + 12 Resmi Köyümüz (2. Grup) + Kırcasalih & Mahalleler
  const u = clamp(lt / dur, 0, 1);
  drawCoverPhoto(IMGS.koyOvasi, 1.04 + u * 0.08, -0.07 + u * 0.14, 0.0);
  drawCinematicScrim(0.78, 0.36, 0.92);

  drawPillTag(W / 2, 285, '🌻 ERGENE OVASI’NDAN MERİÇ SINIRINA', smoothstep(0.04, 0.42, lt));
  drawHeadlinePair('Her Birinin Yeri', 'Gönlümüzde Ayrı!', 380, 58, true, smoothstep(0.08, 0.55, lt));

  drawVillageChipGrid(
    [
      'Sipahi',
      'Gazimehmet',
      'Bayramlı',
      'Harmanlı',
      'Balaban',
      'Başağıl',
      'Yağmurca',
      'Hasanpınar',
      'Kırkkavak',
      'Süleymaniye',
      'Türkobası',
      'Ömerbey',
    ],
    545,
    lt
  );

  drawGlassRow(
    W / 2,
    1255,
    880,
    106,
    '🌟',
    'Kırcasalih Beldemiz & 53 Köyümüz',
    'Alıç, Aslıhan, Bıldır, Danişment, Elmalı, Gemici, Kadıköy, Malkoç...',
    smoothstep(0.62, 1.12, lt)
  );
  drawGlassRow(
    W / 2,
    1388,
    880,
    106,
    '🏘️',
    'Ve Merkez Mahallelerimiz',
    'Çöpköy, Yeniköy, Aşçıoğlu, Muradiye, Cumhuriyet ve tüm mahallelerimiz!',
    smoothstep(0.76, 1.24, lt)
  );
}

function renderVillageScene3(lt, dur = 3.0) {
  // 9.0 - 12.0s: Gerçek Gündüz Taş Köprü & Yeşil Ergene Kıyısı + Haritamız + Duygusal Yorum Soruları
  const u = clamp(lt / dur, 0, 1);
  drawCoverPhoto(IMGS.kopruGunduz, 1.04 + u * 0.08, 0.05 - u * 0.1, 0.0);
  drawCinematicScrim(0.76, 0.34, 0.91);

  drawPillTag(W / 2, 285, '❤️ MEMLEKET HASRETİ & KÖY HAVASI', smoothstep(0.04, 0.42, lt));
  drawHeadlinePair('Sizin Köyünüzü', 'Özel Kılan Ne?', 380, 60, true, smoothstep(0.08, 0.55, lt));

  const mapP = easeOutBack(clamp((lt - 0.16) / 0.62, 0, 1));
  drawFramedCard(
    IMGS.mapCard,
    W / 2,
    745 + (1 - mapP) * 75,
    365,
    -2.2,
    clamp((lt - 0.14) * 3, 0, 1),
    "💚 Trakya'nın Kalbi Uzunköprü"
  );

  drawGlassRow(
    W / 2,
    1095,
    880,
    104,
    '☕',
    'Köy Kahvesinin Samimi Muhabbeti mi?',
    'Misafirperver insanları ve sıcacık komşuluğu',
    smoothstep(0.38, 0.88, lt)
  );
  drawGlassRow(
    W / 2,
    1224,
    880,
    104,
    '🌳',
    'Doğası, Havası ve Bereketli Toprağı mı?',
    'Bağları, bahçeleri ve huzur veren manzarası',
    smoothstep(0.54, 1.04, lt)
  );
  drawGlassRow(
    W / 2,
    1353,
    880,
    104,
    '🏡',
    'Çocukluk Anıları ve Sıla Hasreti mi?',
    'Bayramları, düğünleri ve unutulmaz hatıraları',
    smoothstep(0.7, 1.2, lt)
  );
}

function renderVillageScene4(lt, dur = 3.0) {
  // 12.0 - 15.0s: Gerçek Gün Batımı Tarihi Taş Köprü — Yoruma Yaz, Hemşehrini Etiketle & Takip Et!
  const u = clamp(lt / dur, 0, 1);
  drawCoverPhoto(IMGS.bridgeSunset, 1.03 + u * 0.08, -0.05 + u * 0.1, 0.0);
  drawCinematicScrim(0.76, 0.54, 0.92);

  const logoP = easeOutBack(clamp(lt / 0.58, 0, 1));
  ctx.save();
  ctx.translate(W / 2, 400);
  ctx.scale(0.82 + 0.18 * logoP, 0.82 + 0.18 * logoP);
  drawCircularLogo(0, 0, 118, 6);
  ctx.restore();

  drawPillTag(W / 2, 610, '🏆 YORUMLARDA BULUŞALIM!', smoothstep(0.08, 0.48, lt));
  drawHeadlinePair('Köyünü Yoruma Yaz,', 'Hemşehrini Etiketle!', 730, 64, true, smoothstep(0.14, 0.66, lt));

  const subP = smoothstep(0.34, 0.85, lt);
  ctx.save();
  ctx.globalAlpha = subP;
  ctx.font = '600 34px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#EEF5FF';
  ctx.textAlign = 'center';
  ctx.fillText('Bakalım yorumlarda en çok hangi köyümüz', W / 2, 945);
  ctx.fillText('ve mahallemiz destek alacak? 👇', W / 2, 995);
  ctx.restore();

  const btnEntry = easeOutBack(clamp((lt - 0.42) / 0.55, 0, 1));
  const pulse = lt > 1.0 ? 1 + 0.032 * Math.sin((lt - 1.0) * 7.5) : 1;
  ctx.save();
  ctx.globalAlpha = clamp((lt - 0.38) * 3, 0, 1);
  ctx.translate(W / 2, 1170 + (1 - btnEntry) * 55);
  ctx.scale(pulse, pulse);

  ctx.save();
  ctx.shadowColor = 'rgba(246, 200, 95, 0.48)';
  ctx.shadowBlur = 36;
  ctx.shadowOffsetY = 10;
  roundRectPath(-425, -68, 850, 136, 68);
  const bg = ctx.createLinearGradient(-425, -68, 425, 68);
  bg.addColorStop(0, '#FCE39D');
  bg.addColorStop(0.5, '#F4BE46');
  bg.addColorStop(1, '#E2A225');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#FFF5D6';
  ctx.stroke();
  ctx.restore();

  ctx.font = '800 38px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#0A1A2F';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('💬  Köyünü Yaz & Sayfayı Takip Et', 0, 2);
  ctx.restore();

  const ftP = smoothstep(0.65, 1.15, lt);
  ctx.save();
  ctx.globalAlpha = ftP;
  ctx.font = '700 25px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#F6C85F';
  ctx.textAlign = 'center';
  ctx.fillText("Uzunköprü'de Yaşam • Şehrimizin ve Köylerimizin Sesi", W / 2, 1352);

  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.84)';
  ctx.fillText('facebook.com/uzunkoprudeyasam', W / 2, 1398);
  ctx.restore();
}

// --- "UZUNKÖPRÜ HAKKINDA BİLMENİZ GEREKEN 5 BÜYÜK GERÇEK" (6 SAHNELİ SESLİ BELGESEL) ---

function drawFactHeroBox(cx, cy, w, h, kicker, bigStat, midLine, subLine, progress) {
  if (progress <= 0.01) return;
  const p = easeOutBack(clamp(progress, 0, 1));
  ctx.save();
  ctx.globalAlpha = clamp(progress * 1.35, 0, 1);
  ctx.translate(cx, cy + (1 - easeOutCubic(clamp(progress, 0, 1))) * 46);
  ctx.scale(0.9 + 0.1 * p, 0.9 + 0.1 * p);

  ctx.save();
  ctx.shadowColor = 'rgba(4, 10, 22, 0.62)';
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 16;
  roundRectPath(-w / 2, -h / 2, w, h, 36);
  const bg = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  bg.addColorStop(0, 'rgba(14, 32, 56, 0.92)');
  bg.addColorStop(1, 'rgba(8, 20, 36, 0.95)');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = 'rgba(246, 200, 95, 0.78)';
  ctx.stroke();
  ctx.restore();

  // Üst altın ince vurgu çizgisi
  roundRectPath(-140, -h / 2 + 22, 280, 5, 3);
  ctx.fillStyle = 'rgba(246, 200, 95, 0.65)';
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#FCE29F';
  ctx.fillText(kicker, 0, -h / 2 + 64);

  ctx.save();
  ctx.shadowColor = 'rgba(246, 200, 95, 0.28)';
  ctx.shadowBlur = 24;
  ctx.font = '800 80px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#F6C85F';
  ctx.fillText(bigStat, 0, -16);
  ctx.restore();

  ctx.font = '800 37px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(midLine, 0, 72);

  ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#CFE0F5';
  ctx.fillText(subLine, 0, 126);

  ctx.restore();
}

function drawArchivalPhotoFrame(img, cx, cy, w, h, badgeText, progress) {
  if (!img || progress <= 0.01) return;
  const p = easeOutBack(clamp(progress, 0, 1));
  ctx.save();
  ctx.globalAlpha = clamp(progress * 1.35, 0, 1);
  ctx.translate(cx, cy + (1 - easeOutCubic(clamp(progress, 0, 1))) * 44);
  ctx.scale(0.9 + 0.1 * p, 0.9 + 0.1 * p);

  ctx.save();
  ctx.shadowColor = 'rgba(4, 12, 24, 0.65)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 18;
  roundRectPath(-w / 2 - 10, -h / 2 - 10, w + 20, h + 20, 28);
  ctx.fillStyle = '#FAF3E3';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#F6C85F';
  ctx.stroke();
  ctx.restore();

  ctx.save();
  roundRectPath(-w / 2, -h / 2, w, h, 20);
  ctx.clip();
  // Tam çerçeveye kırpmadan/taşmadan (cover ama yatay orana birebir uyumlu) çiz
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();

  if (badgeText) {
    ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
    const bw = ctx.measureText(badgeText).width + 48;
    const bh = 48;
    roundRectPath(-bw / 2, h / 2 - 16, bw, bh, 24);
    ctx.fillStyle = '#0D223A';
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#F6C85F';
    ctx.stroke();

    ctx.fillStyle = '#FCE39D';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, 0, h / 2 + 8);
  }
  ctx.restore();
}

function renderFactScene0(lt, dur = 4.5) {
  // Sahne 0: Tarihi Taş Köprü Gün Batımı + "Uzunköprü Hakkında Bilmeniz Gereken 5 Büyük Gerçek" Girişi
  const u = clamp(lt / dur, 0, 1);
  drawCoverPhoto(IMGS.bridgeSunset, 1.03 + u * 0.09, -0.09 + u * 0.18, 0.01);
  drawCinematicScrim(0.68, 0.28, 0.9);

  const logoP = easeOutBack(clamp(lt / 0.65, 0, 1));
  ctx.save();
  ctx.translate(W / 2, 385);
  ctx.scale(0.76 + 0.24 * logoP, 0.76 + 0.24 * logoP);
  drawCircularLogo(0, 0, 116, 6);
  ctx.restore();

  drawPillTag(W / 2, 585, '🎙️ SESLİ ÖZEL DOSYA • TARİH & KÜLTÜR', smoothstep(0.08, 0.5, lt));

  const hp = smoothstep(0.16, 0.72, lt);
  ctx.save();
  ctx.globalAlpha = hp;
  ctx.translate(0, (1 - easeOutCubic(hp)) * 32);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 6;

  ctx.font = '800 64px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('Uzunköprü Hakkında', W / 2, 700);
  ctx.fillText('Bilmeniz Gereken', W / 2, 782);

  ctx.font = '800 78px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#F6C85F';
  ctx.fillText('5 Büyük Gerçek!', W / 2, 878);
  ctx.restore();

  const subP = smoothstep(0.45, 1.0, lt);
  ctx.save();
  ctx.globalAlpha = subP;
  ctx.font = '600 34px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#EEF5FF';
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 16;
  ctx.fillText('Asırlık taş köprümüzden bereketli ovamıza,', W / 2, 1015);
  ctx.fillText('kaç tanesini biliyordunuz? Sonuna kadar izleyin!', W / 2, 1066);
  ctx.restore();

  drawGlassRow(
    W / 2,
    1365,
    880,
    110,
    '🌉',
    "1443'ten Günümüze Tarihi Şehrimiz",
    'Gerçek Arşiv Fotoğrafları ve Doğrulanmış Tarihi Bilgiler',
    smoothstep(0.6, 1.15, lt)
  );
}

function renderFactScene1(lt, dur = 9.0) {
  // Sahne 1 (Gerçek #1): 1.392 Metre & 174 Kemer — Dünyanın En Uzun Taş Köprüsü
  const u = clamp(lt / dur, 0, 1);
  drawCoverPhoto(IMGS.kopruGunduz, 1.03 + u * 0.09, 0.06 - u * 0.12, 0.0);
  drawCinematicScrim(0.78, 0.36, 0.91);

  drawPillTag(W / 2, 290, '🏛️ GERÇEK #1 • DÜNYA MİMARLIK REKORU', smoothstep(0.04, 0.42, lt));
  drawHeadlinePair('Dünyanın En Uzun', 'Taş Köprüsü!', 382, 62, true, smoothstep(0.08, 0.55, lt));

  drawFactHeroBox(
    W / 2,
    745,
    860,
    340,
    'ERGENE NEHRİ ÜZERİNDE ASIRLIK MÜHENDİSLİK HARİKASI',
    '1.392 METRE',
    '174 Taş Kemer  •  1427 – 1443',
    "Başmimar Muslihiddin Usta'nın Ölümsüz Eseri",
    clamp((lt - 0.16) / 0.62, 0, 1)
  );

  drawGlassRow(
    W / 2,
    1095,
    880,
    108,
    '🌍',
    'Dünyada Birinci Sırada',
    'Üzerinde hâlâ ulaşım sağlanan dünyanın en uzun taş köprüsü',
    smoothstep(0.42, 0.95, lt)
  );
  drawGlassRow(
    W / 2,
    1230,
    880,
    108,
    '🧱',
    'Tam 16 Yılda İnşa Edildi',
    'Ergene Nehri taşkınlarına dayanacak özel kemer mimarisi',
    smoothstep(0.62, 1.15, lt)
  );
}

function renderFactScene2(lt, dur = 9.0) {
  // Sahne 2 (Gerçek #2): 1443 — Osmanlı'nın Rumeli'de Kurduğu İlk Türk Şehri + Gerçek 1908 Arşiv Fotoğrafı
  const u = clamp(lt / dur, 0, 1);
  drawCoverPhoto(IMGS.hukumetKonagi, 1.03 + u * 0.08, -0.06 + u * 0.12, -0.02);
  drawCinematicScrim(0.8, 0.42, 0.92);

  drawPillTag(W / 2, 290, '📜 GERÇEK #2 • TARİHİ KURULUŞ (1443)', smoothstep(0.04, 0.42, lt));
  drawHeadlinePair("Rumeli'de Kurulan", 'İlk Türk Şehri!', 382, 60, true, smoothstep(0.08, 0.55, lt));

  drawArchivalPhotoFrame(
    IMGS.kopru1908,
    W / 2,
    732,
    860,
    346,
    '📸 1908 Gerçek Arşiv Fotoğrafı • Cisr-i Ergene',
    clamp((lt - 0.16) / 0.65, 0, 1)
  );

  drawGlassRow(
    W / 2,
    1095,
    880,
    108,
    '👑',
    '1443 • Sultan II. Murad Han Kurdu',
    'Köprü başına cami, imaret ve hamam külliyesi inşa edildi',
    smoothstep(0.45, 0.98, lt)
  );
  drawGlassRow(
    W / 2,
    1230,
    880,
    108,
    '🕌',
    'Tarihi Adı: Cisr-i Ergene',
    "Osmanlı'nın Avrupa yakasında sıfırdan kurduğu ilk Türk şehri",
    smoothstep(0.65, 1.18, lt)
  );
}

function renderFactScene3(lt, dur = 8.5) {
  // Sahne 3 (Gerçek #3): 2015 UNESCO Dünya Kültür Mirası Geçici Listesi & Aslan-Fil Taş Kabartmaları
  const u = clamp(lt / dur, 0, 1);
  drawCoverPhoto(IMGS.telliCesme, 1.03 + u * 0.08, 0.0, -0.04 + u * 0.08);
  drawCinematicScrim(0.8, 0.42, 0.92);

  drawPillTag(W / 2, 290, '🏛️ GERÇEK #3 • DÜNYA KÜLTÜR MİRASI', smoothstep(0.04, 0.42, lt));
  drawHeadlinePair('2015 Yılından Beri', 'UNESCO Listesinde!', 382, 60, true, smoothstep(0.08, 0.55, lt));

  drawFactHeroBox(
    W / 2,
    745,
    860,
    340,
    'BİRLEŞMİŞ MİLLETLER DÜNYA MİRASI ADAYI',
    'UNESCO 2015',
    'Dünya Kültür Mirası Geçici Listesi',
    '13 Nisan 2015  •  Resmi Miras Kayıt No: 6042',
    clamp((lt - 0.16) / 0.62, 0, 1)
  );

  drawGlassRow(
    W / 2,
    1095,
    880,
    108,
    '🦁',
    'Aslan, Fil ve Kuş Taş Kabartmaları',
    'Kemer taşlarına işlenmiş 600 yıllık güç ve bereket simgeleri',
    smoothstep(0.42, 0.95, lt)
  );
  drawGlassRow(
    W / 2,
    1230,
    880,
    108,
    '⛲',
    'Tarihi Telli Çeşme & Hürriyet Anıtı',
    "Asırlık meydan çeşmemiz ve 1908 tarihli Özgürlük Anıtı mirasımız",
    smoothstep(0.62, 1.15, lt)
  );
}

function renderFactScene4(lt, dur = 8.5) {
  // Sahne 4 (Gerçek #4): Türkiye'nin Çeltik ve Ayçiçeği Üretim Üssü (53 Köy + Kırcasalih)
  const u = clamp(lt / dur, 0, 1);
  drawCoverPhoto(IMGS.koyOvasi, 1.03 + u * 0.09, -0.08 + u * 0.16, 0.0);
  drawCinematicScrim(0.78, 0.36, 0.92);

  drawPillTag(W / 2, 290, '🌾 GERÇEK #4 • BEREKETLİ TOPRAKLAR', smoothstep(0.04, 0.42, lt));
  drawHeadlinePair("Türkiye'nin Çeltik ve", 'Ayçiçeği Üssü!', 382, 58, true, smoothstep(0.08, 0.55, lt));

  drawFactHeroBox(
    W / 2,
    745,
    860,
    340,
    "ERGENE HAVZASI'NIN ALTIN BEREKETİ",
    '53 KÖY • 1 BELDE',
    'Çeltik & Ayçiçeği Başkenti',
    'Kırcasalih Beldemiz ve 53 Köyümüzle Dev Tarımsal Üretim',
    clamp((lt - 0.16) / 0.62, 0, 1)
  );

  drawGlassRow(
    W / 2,
    1095,
    880,
    108,
    '🌾',
    'Türkiye Pirinç Üretiminin Kalbi',
    'Ergene ve Meriç sularıyla beslenen birinci sınıf çeltik ovası',
    smoothstep(0.42, 0.95, lt)
  );
  drawGlassRow(
    W / 2,
    1230,
    880,
    108,
    '🌻',
    'Ayçiçeği, Buğday & Organize Sanayi',
    "Tarım ve tarıma dayalı sanayide Doğu Trakya'nın lokomotifi",
    smoothstep(0.62, 1.15, lt)
  );
}

function renderFactScene5(lt, dur = 9.0) {
  // Sahne 5 (Gerçek #5 + Takip Çağrısı): Doğu Trakya'nın Kalbi & 1873 Avrupa Demiryolu Sınır Kapısı + Sayfayı Takip Et
  const u = clamp(lt / dur, 0, 1);
  drawCoverPhoto(IMGS.carsiCadde, 1.03 + u * 0.08, 0.05 - u * 0.1, 0.0);
  drawCinematicScrim(0.8, 0.48, 0.93);

  drawPillTag(W / 2, 245, "🗺️ GERÇEK #5 • DOĞU TRAKYA'NIN TAM KALBİ", smoothstep(0.04, 0.42, lt));
  drawHeadlinePair("Avrupa'ya Açılan", 'Tarihi Kavşak!', 335, 58, true, smoothstep(0.08, 0.55, lt));

  const mapP = easeOutBack(clamp((lt - 0.15) / 0.62, 0, 1));
  drawFramedCard(
    IMGS.mapCard,
    W / 2,
    675 + (1 - mapP) * 70,
    350,
    -2.0,
    clamp((lt - 0.12) * 3, 0, 1),
    '🚂 1873 Tarihi Demiryolu & Sınır Kapısı'
  );

  drawGlassRow(
    W / 2,
    995,
    880,
    108,
    '📍',
    "Doğu Trakya'nın Stratejik Kavşağı",
    "1873 Şark Demiryolları garıyla Türkiye'nin Avrupa'ya açılan kapısı",
    smoothstep(0.38, 0.9, lt)
  );

  // Canlı nabız (pulse) efektli altın "Sayfayı Beğen & Takip Et" butonu
  const btnEntry = easeOutBack(clamp((lt - 0.55) / 0.55, 0, 1));
  const pulse = lt > 1.2 ? 1 + 0.032 * Math.sin((lt - 1.2) * 6.5) : 1;
  ctx.save();
  ctx.globalAlpha = clamp((lt - 0.5) * 2.8, 0, 1);
  ctx.translate(W / 2, 1175 + (1 - btnEntry) * 55);
  ctx.scale(pulse, pulse);

  ctx.save();
  ctx.shadowColor = 'rgba(246, 200, 95, 0.5)';
  ctx.shadowBlur = 36;
  ctx.shadowOffsetY = 10;
  roundRectPath(-425, -66, 850, 132, 66);
  const bg = ctx.createLinearGradient(-425, -66, 425, 66);
  bg.addColorStop(0, '#FCE39D');
  bg.addColorStop(0.5, '#F4BE46');
  bg.addColorStop(1, '#E2A225');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#FFF5D6';
  ctx.stroke();
  ctx.restore();

  ctx.font = '800 40px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#0A1A2F';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('👍  Sayfayı Beğen & Takip Et', 0, 2);
  ctx.restore();

  const ftP = smoothstep(0.75, 1.25, lt);
  ctx.save();
  ctx.globalAlpha = ftP;
  ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#F6C85F';
  ctx.textAlign = 'center';
  ctx.fillText('Siz kaç tanesini biliyordunuz? Yorumlara yazın! 👇', W / 2, 1335);

  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText("Uzunköprü'de Yaşam  •  facebook.com/uzunkoprudeyasam", W / 2, 1382);
  ctx.restore();
}

function makeCustomSceneRenderer(sc, idx, total) {
  const validBgs = ['bridgeSunset', 'kopruGunduz', 'hukumetKonagi', 'telliCesme', 'carsiCadde', 'koyKarapinar', 'koyCalikoy', 'koyOvasi'];
  const bgKey = validBgs.includes(sc.bgKey) ? sc.bgKey : validBgs[idx % validBgs.length];
  return function (lt, dur = 6.0) {
    const u = clamp(lt / dur, 0, 1);
    const panDir = idx % 2 === 0 ? -0.07 + u * 0.14 : 0.07 - u * 0.14;
    drawCoverPhoto(IMGS[bgKey], 1.03 + u * 0.09, panDir, 0.0);

    if (idx === 0) {
      drawCinematicScrim(0.68, 0.3, 0.9);
      const logoP = easeOutBack(clamp(lt / 0.65, 0, 1));
      ctx.save();
      ctx.translate(W / 2, 395);
      ctx.scale(0.76 + 0.24 * logoP, 0.76 + 0.24 * logoP);
      drawCircularLogo(0, 0, 116, 6);
      ctx.restore();

      drawPillTag(W / 2, 595, sc.pillTag || '🎙️ UZUNKÖPRÜ ÖZEL REELS', smoothstep(0.08, 0.5, lt));
      drawHeadlinePair(sc.headline1 || "Uzunköprü'de", sc.headline2 || 'Özel Dosya', 735, 68, true, smoothstep(0.16, 0.72, lt));

      const subP = smoothstep(0.42, 0.98, lt);
      ctx.save();
      ctx.globalAlpha = subP;
      ctx.font = '600 34px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#EEF5FF';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 16;
      if (sc.subtitle1) ctx.fillText(sc.subtitle1, W / 2, 985);
      if (sc.subtitle2) ctx.fillText(sc.subtitle2, W / 2, 1036);
      ctx.restore();

      drawGlassRow(
        W / 2,
        1365,
        880,
        110,
        sc.row1Icon || '🌉',
        sc.row1Title || "Uzunköprü'de Yaşam",
        sc.row1Sub || 'Sonuna kadar izleyin, yorumlarda buluşalım!',
        smoothstep(0.58, 1.15, lt)
      );
      return;
    }

    if (idx === total - 1) {
      drawCinematicScrim(0.8, 0.5, 0.93);
      drawPillTag(W / 2, 250, sc.pillTag || "💛 UZUNKÖPRÜ'DE YAŞAM", smoothstep(0.04, 0.42, lt));
      drawHeadlinePair(sc.headline1 || 'Şehrimizden', sc.headline2 || 'Habersiz Kalmayın!', 340, 58, true, smoothstep(0.08, 0.55, lt));

      if (sc.useMapCard) {
        const mapP = easeOutBack(clamp((lt - 0.15) / 0.62, 0, 1));
        drawFramedCard(IMGS.mapCard, W / 2, 680 + (1 - mapP) * 70, 345, -2.0, clamp((lt - 0.12) * 3, 0, 1), sc.heroMidLine || "Trakya'nın Kalbi Uzunköprü");
      } else {
        const logoP = easeOutBack(clamp((lt - 0.15) / 0.6, 0, 1));
        ctx.save();
        ctx.translate(W / 2, 660);
        ctx.scale(0.82 + 0.18 * logoP, 0.82 + 0.18 * logoP);
        drawCircularLogo(0, 0, 118, 6);
        ctx.restore();
      }

      drawGlassRow(
        W / 2,
        995,
        880,
        108,
        sc.row1Icon || '📍',
        sc.row1Title || "Uzunköprü'nün Dijital Sesi",
        sc.row1Sub || 'Güncel haberler, tarih, kültür ve şehir rehberi',
        smoothstep(0.36, 0.88, lt)
      );

      const btnEntry = easeOutBack(clamp((lt - 0.52) / 0.55, 0, 1));
      const pulse = lt > 1.2 ? 1 + 0.032 * Math.sin((lt - 1.2) * 6.5) : 1;
      ctx.save();
      ctx.globalAlpha = clamp((lt - 0.48) * 2.8, 0, 1);
      ctx.translate(W / 2, 1175 + (1 - btnEntry) * 55);
      ctx.scale(pulse, pulse);
      roundRectPath(-425, -66, 850, 132, 66);
      const bg = ctx.createLinearGradient(-425, -66, 425, 66);
      bg.addColorStop(0, '#FCE39D');
      bg.addColorStop(0.5, '#F4BE46');
      bg.addColorStop(1, '#E2A225');
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.font = '800 40px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#0A1A2F';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('👍  Sayfayı Beğen & Takip Et', 0, 2);
      ctx.restore();

      const ftP = smoothstep(0.72, 1.2, lt);
      ctx.save();
      ctx.globalAlpha = ftP;
      ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#F6C85F';
      ctx.textAlign = 'center';
      ctx.fillText(sc.ctaQuestion || 'Siz ne düşünüyorsunuz? Yorumlara yazın! 👇', W / 2, 1335);
      ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillText("Uzunköprü'de Yaşam  •  facebook.com/uzunkoprudeyasam", W / 2, 1382);
      ctx.restore();
      return;
    }

    drawCinematicScrim(0.79, 0.38, 0.92);
    drawPillTag(W / 2, 290, sc.pillTag || `📌 BÖLÜM #${idx}`, smoothstep(0.04, 0.42, lt));
    drawHeadlinePair(sc.headline1 || 'Uzunköprü', sc.headline2 || 'Özel', 382, 58, true, smoothstep(0.08, 0.55, lt));

    if (sc.use1908Archive) {
      drawArchivalPhotoFrame(IMGS.kopru1908, W / 2, 732, 860, 346, '📸 1908 Gerçek Arşiv Fotoğrafı • Cisr-i Ergene', clamp((lt - 0.16) / 0.65, 0, 1));
    } else if (sc.useMapCard) {
      const mapP = easeOutBack(clamp((lt - 0.16) / 0.62, 0, 1));
      drawFramedCard(IMGS.mapCard, W / 2, 740 + (1 - mapP) * 70, 355, -2.0, clamp((lt - 0.14) * 3, 0, 1), sc.heroMidLine || "Doğu Trakya'nın Kalbi");
    } else {
      drawFactHeroBox(
        W / 2,
        745,
        860,
        340,
        sc.heroKicker || "UZUNKÖPRÜ'DE YAŞAM ÖZEL",
        sc.heroBigStat || `#${idx}`,
        sc.heroMidLine || '',
        sc.heroSubLine || '',
        clamp((lt - 0.16) / 0.62, 0, 1)
      );
    }

    if (sc.row1Title) {
      drawGlassRow(W / 2, 1095, 880, 108, sc.row1Icon || '✨', sc.row1Title, sc.row1Sub || '', smoothstep(0.42, 0.95, lt));
    }
    if (sc.row2Title) {
      drawGlassRow(W / 2, 1230, 880, 108, sc.row2Icon || '📌', sc.row2Title, sc.row2Sub || '', smoothstep(0.62, 1.15, lt));
    }
  };
}

const SCENES =
  META.customSpec && Array.isArray(META.customSpec.scenes)
    ? META.customSpec.scenes.map((sc, idx, arr) => makeCustomSceneRenderer(sc, idx, arr.length))
    : META.reelType === 'five_facts'
      ? [renderFactScene0, renderFactScene1, renderFactScene2, renderFactScene3, renderFactScene4, renderFactScene5]
      : META.reelType === 'villages_poll'
        ? [renderVillageScene0, renderVillageScene1, renderVillageScene2, renderVillageScene3, renderVillageScene4]
        : [renderScene0, renderScene1, renderScene2, renderScene3, renderScene4];

// Sahne geçişlerinde yumuşak 0.35 sn sinematik cross-fade için ara tampon
const offCv = document.createElement('canvas');
offCv.width = W;
offCv.height = H;
const offCtx = offCv.getContext('2d');

window.renderFrame = (t) => {
  const maxDur = META.durationSec || 15;
  const wins = META.sceneWindows || SCENES.map((_, i) => ({ start: i * 3, end: (i + 1) * 3 }));
  const clampedT = clamp(t, 0, maxDur - 0.001);

  let idx = wins.length - 1;
  for (let i = 0; i < wins.length; i++) {
    if (clampedT >= wins[i].start && clampedT < wins[i].end) {
      idx = i;
      break;
    }
  }
  const win = wins[idx];
  const localT = clampedT - win.start;
  const sceneDur = Math.max(0.5, win.end - win.start);

  ctx.clearRect(0, 0, W, H);
  SCENES[idx](localT, sceneDur);

  // Sahne başında (ilk 0.34 sn) bir önceki sahneden pürüzsüz geçiş
  const fadeDur = 0.34;
  if (idx > 0 && localT < fadeDur) {
    const prevAlpha = 1 - smoothstep(0, fadeDur, localT);
    const prevWin = wins[idx - 1];
    const prevDur = Math.max(0.5, prevWin.end - prevWin.start);
    offCtx.clearRect(0, 0, W, H);
    offCtx.drawImage(cv, 0, 0);

    ctx.clearRect(0, 0, W, H);
    SCENES[idx - 1](prevDur, prevDur);
    ctx.save();
    ctx.globalAlpha = 1 - prevAlpha;
    ctx.drawImage(offCv, 0, 0);
    ctx.restore();
  }

  drawTopBroadcastBar(clampedT, idx);
};

(async () => {
  try {
    await window.initAssets();
    await fetch('/ready', { method: 'POST' });
    for (let f = 0; f < ${totalFrames}; f++) {
      window.renderFrame(f / ${FPS});
      const blob = await new Promise((resolve) => cv.toBlob(resolve, 'image/jpeg', 0.93));
      const buf = await blob.arrayBuffer();
      const r = await fetch('/frame?f=' + f, {
        method: 'POST',
        headers: { 'Content-Type': 'image/jpeg' },
        body: buf,
      });
      if (!r.ok) throw new Error('Frame upload HTTP ' + r.status);
    }
    await fetch('/done', { method: 'POST' });
  } catch (err) {
    await fetch('/error', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: String(err && err.stack ? err.stack : err),
    }).catch(() => {});
  }
})();
</script>
</body>
</html>`;
}

async function renderReelMp4({ htmlContent, wavPath, mp4Path, previewDir, totalFrames, snapshotFrames }) {
  const chromeBin = findChromeBinary();
  if (!chromeBin) throw new Error('Google Chrome bulunamadı!');

  fs.mkdirSync(previewDir, { recursive: true });
  const tmpProfile = path.join(os.tmpdir(), `uzk_reel_chrome_${Date.now()}`);
  fs.mkdirSync(tmpProfile, { recursive: true });

  const ffArgs = [
    '-y',
    '-f',
    'image2pipe',
    '-vcodec',
    'mjpeg',
    '-framerate',
    String(FPS),
    '-i',
    '-',
    '-i',
    wavPath,
    '-c:v',
    'libx264',
    '-preset',
    'medium',
    '-crf',
    '18',
    '-profile:v',
    'high',
    '-level',
    '4.1',
    '-pix_fmt',
    'yuv420p',
    '-r',
    String(FPS),
    '-movflags',
    '+faststart',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-ar',
    '44100',
    '-shortest',
    mp4Path,
  ];

  const ff = spawn('ffmpeg', ffArgs, { stdio: ['pipe', 'ignore', 'pipe'] });
  let ffStderr = '';
  ff.stderr.on('data', (chunk) => {
    ffStderr += chunk.toString();
  });

  const ffDone = new Promise((resolve, reject) => {
    ff.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg hata kodu ${code}: ${ffStderr.slice(-600)}`));
    });
    ff.on('error', reject);
  });

  let resolveRender;
  let rejectRender;
  const renderPromise = new Promise((res, rej) => {
    resolveRender = res;
    rejectRender = rej;
  });

  const t0 = Date.now();
  const server = http.createServer((req, res) => {
    const u = new URL(req.url || '/', 'http://127.0.0.1');
    if (req.method === 'GET' && u.pathname === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(htmlContent);
      return;
    }
    if (req.method === 'POST' && u.pathname === '/ready') {
      console.log('✅ Tüm gerçek Uzunköprü fotoğrafları, fontlar ve canlı kartlar belleğe yüklendi.');
      res.writeHead(200);
      res.end('ok');
      return;
    }
    if (req.method === 'POST' && u.pathname === '/frame') {
      const f = Number(u.searchParams.get('f') || '0');
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const jpgBuf = Buffer.concat(chunks);
        if (snapshotFrames.has(f)) {
          fs.writeFileSync(path.join(previewDir, snapshotFrames.get(f)), jpgBuf);
        }
        if ((f + 1) % 150 === 0 || f + 1 === totalFrames) {
          console.log(`🎬 Kare üretildi: ${f + 1}/${totalFrames} (${((Date.now() - t0) / 1000).toFixed(1)} sn)`);
        }
        const ok = ff.stdin.write(jpgBuf);
        if (ok) {
          res.writeHead(200);
          res.end('ok');
        } else {
          ff.stdin.once('drain', () => {
            res.writeHead(200);
            res.end('ok');
          });
        }
      });
      return;
    }
    if (req.method === 'POST' && u.pathname === '/done') {
      res.writeHead(200);
      res.end('ok');
      resolveRender();
      return;
    }
    if (req.method === 'POST' && u.pathname === '/error') {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        res.writeHead(200);
        res.end('ok');
        rejectRender(new Error(`Tarayıcı render hatası: ${Buffer.concat(chunks).toString('utf8')}`));
      });
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((res) => server.listen(0, '127.0.0.1', res));
  const port = server.address().port;

  const chromeProc = spawn(
    chromeBin,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--no-first-run',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      `--user-data-dir=${tmpProfile}`,
      `--window-size=${WIDTH},${HEIGHT}`,
      `http://127.0.0.1:${port}/`,
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] }
  );

  let chromeErr = '';
  chromeProc.stderr.on('data', (d) => {
    chromeErr += d.toString();
  });

  const renderTimeoutMs = Math.max(180000, totalFrames * 180);
  const timeoutId = setTimeout(() => {
    rejectRender(new Error(`Reels render zaman aşımı (${Math.round(renderTimeoutMs / 1000)} sn). Chrome stderr: ${chromeErr.slice(-400)}`));
  }, renderTimeoutMs);

  try {
    await renderPromise;
    clearTimeout(timeoutId);
    ff.stdin.end();
    await ffDone;
    const stat = fs.statSync(mp4Path);
    console.log(`✅ ${(totalFrames / FPS).toFixed(1)} sn Full HD Reels MP4 hazır: ${mp4Path} (${(stat.size / (1024 * 1024)).toFixed(2)} MB)`);
  } finally {
    clearTimeout(timeoutId);
    try { server.close(); } catch {}
    try { chromeProc.kill('SIGKILL'); } catch {}
    try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch {}
  }
}

async function publishFacebookReel(mp4Path, description, scheduleUnix = null) {
  const mp4Buf = fs.readFileSync(mp4Path);
  console.log(
    `🚀 Facebook Reels yükleme oturumu başlatılıyor (${mp4Buf.length} bytes, mod: ${scheduleUnix ? 'SCHEDULED @ ' + scheduleUnix : 'PUBLISHED'})...`
  );

  // 1. Aşama: Start
  const startRes = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/video_reels`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      upload_phase: 'start',
      access_token: fbToken,
    }),
  });
  const startData = await startRes.json();
  if (!startRes.ok || startData.error || !startData.video_id) {
    throw new Error(`Reels start hatası: ${startData?.error?.message || JSON.stringify(startData)}`);
  }

  const videoId = startData.video_id;
  const uploadUrl = startData.upload_url || `https://rupload.facebook.com/video-upload/${GRAPH_VERSION}/${videoId}`;
  console.log(`Reels video_id alındı: ${videoId} -> Binary MP4 yükleniyor...`);

  // 2. Aşama: Binary Upload
  const upRes = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      Authorization: `OAuth ${fbToken}`,
      offset: '0',
      file_size: String(mp4Buf.length),
      'Content-Type': 'application/octet-stream',
    },
    body: mp4Buf,
  });
  const upData = await upRes.json();
  if (!upRes.ok || upData.error || upData.success === false) {
    throw new Error(`Reels binary upload hatası: ${upData?.error?.message || JSON.stringify(upData)}`);
  }

  // 3. Aşama: Finish & Publish / Schedule
  const finishParams = new URLSearchParams({
    access_token: fbToken,
    video_id: videoId,
    upload_phase: 'finish',
    video_state: scheduleUnix ? 'SCHEDULED' : 'PUBLISHED',
    description,
  });
  if (scheduleUnix) {
    finishParams.set('scheduled_publish_time', String(scheduleUnix));
  }

  const finRes = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/video_reels`, {
    method: 'POST',
    body: finishParams,
  });
  let finData = await finRes.json();
  let finalVideoId = videoId;

  if ((!finRes.ok || finData.error) && scheduleUnix) {
    console.warn(
      `⚠️ video_reels SCHEDULED yanıtı (${finData?.error?.message || finRes.status}) -> graph-video /{page_id}/videos planlı yükleme yedeğine geçiliyor...`
    );
    const form = new FormData();
    form.append('access_token', fbToken);
    form.append('published', 'false');
    form.append('scheduled_publish_time', String(scheduleUnix));
    form.append('description', description);
    form.append('source', new Blob([mp4Buf], { type: 'video/mp4' }), 'uzunkoprude-yasam-reel.mp4');

    const gvRes = await fetch(`https://graph-video.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/videos`, {
      method: 'POST',
      body: form,
    });
    const gvData = await gvRes.json();
    if (!gvRes.ok || gvData.error || !gvData.id) {
      throw new Error(`Planlı video yedek yükleme hatası: ${gvData?.error?.message || JSON.stringify(gvData)}`);
    }
    finData = gvData;
    finalVideoId = gvData.id;
  } else if (!finRes.ok || finData.error) {
    throw new Error(`Reels finish hatası: ${finData?.error?.message || JSON.stringify(finData)}`);
  }
  console.log('✅ Reels finish komutu tamamlandı:', JSON.stringify(finData));

  // İşlenme ve planlanma durumunu doğrula
  let confirmedResult = null;
  for (let i = 0; i < 8; i++) {
    await sleep(3500);
    try {
      const stRes = await fetch(
        `https://graph.facebook.com/${GRAPH_VERSION}/${finalVideoId}?fields=id,permalink_url,status,published,scheduled_publish_time&access_token=${encodeURIComponent(fbToken)}`
      );
      const stData = await stRes.json();
      const vStatus = stData?.status?.video_status || 'processing';
      console.log(
        `Reels işlenme durumu (${i + 1}/8): ${vStatus} | published=${stData?.published} | scheduled=${stData?.scheduled_publish_time || '-'}${stData?.permalink_url ? ' | ' + stData.permalink_url : ''}`
      );
      if (vStatus === 'ready') {
        confirmedResult = {
          videoId: finalVideoId,
          postId: finData.post_id || finalVideoId,
          permalink: stData.permalink_url || `https://www.facebook.com/reel/${finalVideoId}`,
          scheduledPublishTime: stData?.scheduled_publish_time || scheduleUnix,
          published: stData?.published,
        };
        break;
      }
    } catch {}
  }

  if (scheduleUnix) {
    try {
      const spRes = await fetch(
        `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/scheduled_posts?fields=id,scheduled_publish_time,created_time&limit=5&access_token=${encodeURIComponent(fbToken)}`
      );
      const spData = await spRes.json();
      console.log('📋 Sayfa Planlı Gönderiler Listesi (scheduled_posts):', JSON.stringify(spData?.data || spData));
    } catch {}
  }

  return (
    confirmedResult || {
      videoId: finalVideoId,
      postId: finData.post_id || finalVideoId,
      permalink: `https://www.facebook.com/reel/${finalVideoId}`,
      scheduledPublishTime: scheduleUnix,
    }
  );
}

function buildReelCaption(meta) {
  if (reelType === 'five_facts') {
    return [
      '🏛️ UZUNKÖPRÜ HAKKINDA BİLMENİZ GEREKEN 5 BÜYÜK GERÇEK! 🌉🎙️',
      '',
      'Tarihi, bereketi ve stratejik konumuyla gurur duyduğumuz şehrimiz Uzunköprü’yü özel kılan 5 büyük gerçek:',
      '',
      '1️⃣ 1.392 metre uzunluğu ve 174 taş kemeriyle dünyanın üzerinde hâlâ ulaşım sağlanan en uzun taş köprüsü buradadır.',
      '2️⃣ 1443 yılında Sultan II. Murad tarafından kurulan Uzunköprü (Cisr-i Ergene), Osmanlı’nın Rumeli’de sıfırdan kurduğu ilk Türk şehridir.',
      '3️⃣ Kemerlerindeki aslan ve fil taş kabartmalarıyla ünlü tarihi köprümüz, 2015’ten beri UNESCO Dünya Kültür Mirası Geçici Listesi’ndedir.',
      '4️⃣ 53 köyü, Kırcasalih beldesi ve bereketli Ergene Ovası ile Türkiye’nin en büyük çeltik ve ayçiçeği üretim merkezlerinden biridir.',
      '5️⃣ Doğu Trakya’nın tam kalbindeki kavşak konumu ve 1873 tarihli demiryolu sınır kapısıyla Türkiye’nin Avrupa’ya açılan tarihi kapısıdır.',
      '',
      '👇 Siz bu 5 büyük gerçekten kaç tanesini biliyordunuz? Şehrimizin en çok hangi özelliği sizi gururlandırıyor? Yorumlarda buluşalım!',
      '',
      'Şehrimizden özel içerikler ve anlık haberler için sayfamızı beğenip takip etmeyi unutmayın! 👍💛',
      '',
      '#UzunköprüdeYaşam #Uzunköprü #TarihiUzunköprü #Edirne #Trakya #UNESCO #CisriErgene #DoğuTrakya #Tarih #Reels',
    ].join('\n');
  }

  if (reelType === 'villages_poll') {
    return [
      '💬 UZUNKÖPRÜ’YE SORUYORUZ: İlçemizin En Güzel Köyü Sizce Hangisi? 🌾🏡',
      '',
      'Ergene Ovası’ndan Meriç sınırına kadar; doğası, bereketli toprakları, köy kahvesinin sıcacık muhabbeti ve güzel insanlarıyla 53 köyümüzün, Kırcasalih beldemizin ve tüm mahallelerimizin yeri gönlümüzde ayrı! 💛',
      '',
      '👇 Söz sizde Uzunköprü! Sizin köyünüz veya mahalleniz hangisi? Köyünüzü özel kılan en güzel özelliği yorumlara yazın, hemşehrilerinizi etiketleyin; bakalım yorumlarda hangi köyümüz birinci çıkacak! 🏆',
      '',
      'Şehrimizden ve köylerimizden tüm haberler için sayfamızı takip etmeyi unutmayın! 👍',
      '',
      '#UzunköprüdeYaşam #Uzunköprü #UzunköprüKöyleri #Edirne #Trakya #Kırcasalih #Kurtbey #Çöpköy #Yeniköy #Hamidiye #Reels',
    ].join('\n');
  }

  if (reelType === 'daily_digest') {
    return [
      `🌉 Uzunköprü’de Bugün Neler Var? (${meta.dateLabel})`,
      '',
      '☀️ Her sabah 08:00 Günlük Hava Durumu',
      '💊 Her sabah 09:00 Nöbetçi Eczane Rehberi',
      '📰 Uzunköprü ve Edirne’den anlık, doğru yerel haberler',
      '⚽ Uzunköprüspor maç takvimi, sonuçlar ve puan durumu',
      '',
      'Şehrimizden habersiz kalmamak için sayfamızı beğenmeyi ve takip etmeyi unutmayın! 👍💛',
      '',
      '#UzunköprüdeYaşam #Uzunköprü #Edirne #Trakya #Keşan #Havsa #İpsala #Meriç #Uzunköprüspor #Reels',
    ].join('\n');
  }

  return [
    "🌉 Uzunköprü'nün Dijital Buluşma Noktası: Uzunköprü'de Yaşam!",
    '',
    'Sayfamızda sizler için her gün düzenli olarak;',
    '☀️ 08:00 Günlük Hava Durumu',
    '💊 09:00 Nöbetçi Eczane Rehberi',
    '📰 Uzunköprü ve Edirne genelinden doğru, tarafsız anlık haberler ve resmi duyurular',
    '⚽ Uzunköprüspor maç programı, canlı sonuçlar ve puan durumu',
    '✨ Tarih, kültür, şehrin vefası ve haftalık yaşam içerikleri paylaşıyoruz.',
    '',
    'Şehrimizde olup bitenlerden anında haberdar olmak için sayfamızı beğenip takip ederek ailemize katılın! 👍💛',
    '',
    '#UzunköprüdeYaşam #Uzunköprü #Edirne #DoğuTrakya #Uzunköprüspor #YerelHaber #Trakya #Reels',
  ].join('\n');
}

async function main() {
  if (!dryRun && (!pageId || !fbToken)) {
    throw new Error('FB_PAGE_ID veya FB_PAGE_ACCESS_TOKEN tanımlı değil!');
  }

  const scheduleUnix = parseScheduleUnix(scheduleAtRaw);
  if (scheduleUnix) {
    const trDate = new Date((scheduleUnix + 3 * 3600) * 1000).toISOString().replace('T', ' ').slice(0, 19);
    console.log(`🗓️ Planlı Reels yayını aktif: ${trDate} TR (Unix: ${scheduleUnix})`);
  }

  fs.mkdirSync(outDir, { recursive: true });

  const [weatherObj, pharmacyObj, groupObj] = await Promise.all([
    fetchUzunkopruWeather().catch(() => null),
    fetchUzunkopruPharmacy().catch(() => null),
    fetchUzunkopruGroupData().catch(() => null),
  ]);

  const [weatherCard, pharmacyCard, sportCard] = await Promise.all([
    weatherObj
      ? renderWeatherCardBuffer(weatherObj, 'post').then((b) => `data:image/png;base64,${b.toString('base64')}`).catch(() => readLocalAssetDataUri('public/assets/reels/sample-map.png', 'image/png'))
      : Promise.resolve(readLocalAssetDataUri('public/assets/reels/sample-map.png', 'image/png')),
    pharmacyObj
      ? renderPharmacyCardBuffer(pharmacyObj, 'post').then((b) => `data:image/png;base64,${b.toString('base64')}`).catch(() => readLocalAssetDataUri('public/assets/reels/sample-news.png', 'image/png'))
      : Promise.resolve(readLocalAssetDataUri('public/assets/reels/sample-news.png', 'image/png')),
    groupObj
      ? renderStandingsCardBuffer(groupObj.standings, groupObj.nextMatch, 'post').then((b) => `data:image/png;base64,${b.toString('base64')}`).catch(() => readLocalAssetDataUri('public/assets/reels/sample-news.png', 'image/png'))
      : Promise.resolve(readLocalAssetDataUri('public/assets/reels/sample-news.png', 'image/png')),
  ]);
  const weatherJson = weatherObj;
  const pharmacyJson = pharmacyObj;

  let latestNewsTitle = '';
  try {
    const pubNews = JSON.parse(fs.readFileSync('data/published-news.json', 'utf8'));
    const valid = (pubNews.published || []).filter((x) => x.cardTitle && x.cardTitle !== 'SKIPPED');
    if (valid.length > 0) latestNewsTitle = valid[valid.length - 1].title || '';
  } catch {}

  const trNow = new Date(Date.now() + 3 * 3600 * 1000);
  const trMonths = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const dateLabel = `${trNow.getUTCDate()} ${trMonths[trNow.getUTCMonth()]} ${trNow.getUTCFullYear()}`;

  const weatherLine =
    weatherJson?.current?.temp !== undefined
      ? `Bugün Uzunköprü: ${Math.round(weatherJson.current.temp)}°C • Günlük & saatlik tahmin`
      : 'Uzunköprü sabah, öğle ve akşam hava tahmini';

  const pharmacyName = pharmacyJson?.pharmacies?.[0]?.name || pharmacyJson?.pharmacy?.name || '';
  const pharmacyLine = pharmacyName
    ? `Bugün Nöbetçi: ${pharmacyName} (Adres & Telefon)`
    : 'Güncel nöbetçi eczane adres ve telefon bilgisi';

  const assets = {
    logo: readLocalAssetDataUri('public/assets/reels/logo-hd.jpg', 'image/jpeg'),
    bridgeSunset: readLocalAssetDataUri('public/assets/reels/bridge-sunset.jpg', 'image/jpeg'),
    carsiCadde: readLocalAssetDataUri('public/assets/reels/carsi-cadde.jpg', 'image/jpeg'),
    hukumetKonagi: readLocalAssetDataUri('public/assets/reels/hukumet-konagi.jpg', 'image/jpeg'),
    kopruGunduz: readLocalAssetDataUri('public/assets/reels/kopru-gunduz.jpg', 'image/jpeg'),
    kopru1908: readLocalAssetDataUri('public/assets/reels/kopru-1908.jpg', 'image/jpeg'),
    telliCesme: readLocalAssetDataUri('public/assets/reels/telli-cesme.jpg', 'image/jpeg'),
    koyKarapinar: readLocalAssetDataUri('public/assets/reels/koy-karapinar.jpg', 'image/jpeg'),
    koyCalikoy: readLocalAssetDataUri('public/assets/reels/koy-calikoy.jpg', 'image/jpeg'),
    koyOvasi: readLocalAssetDataUri('public/assets/reels/koy-ovasi.jpg', 'image/jpeg'),
    weatherCard,
    pharmacyCard,
    sportCard,
    newsCard: readLocalAssetDataUri('public/assets/reels/sample-news.png', 'image/png'),
    mapCard: readLocalAssetDataUri('public/assets/reels/sample-map.png', 'image/png'),
    horoscopeCard: readLocalAssetDataUri('public/assets/reels/sample-horoscope.png', 'image/png'),
  };

  const baseMeta = {
    reelType,
    dateLabel,
    weatherLine,
    pharmacyLine,
    newsLine:
      reelType === 'daily_digest' && latestNewsTitle
        ? latestNewsTitle.slice(0, 52)
        : 'Sadece doğrulanmış, fotoğraflı yerel habercilik',
  };

  let customSpec = null;
  if (reelType === 'custom_topic' || customTopic) {
    if (!customTopic) throw new Error('REEL_TYPE=custom_topic seçildiğinde CUSTOM_TOPIC boş olamaz!');
    customSpec = await generateCustomTopicReelSpec(customTopic);
  }

  // Türkçe Stüdyo Seslendirme + Sahne Senkronizasyonu
  const voParagraphs = customSpec ? customSpec.scenes.map((s) => s.voiceover) : buildVoiceoverParagraphs(reelType, baseMeta);
  const sceneCount = voParagraphs.length;
  const voiceover = await synthesizeTurkishVoiceover(voParagraphs, voiceGender);

  let durationSec;
  let sceneWindows;
  if (voiceover) {
    const synced = detectSceneWindowsFromPcm(voiceover.pcmBuf, voiceover.sampleRate, voParagraphs);
    durationSec = synced.totalDurationSec;
    sceneWindows = synced.sceneWindows;
  } else {
    const perScene = reelType === 'five_facts' || customSpec ? 4.0 : 3.0;
    durationSec = sceneCount * perScene;
    sceneWindows = Array.from({ length: sceneCount }, (_, i) => ({
      start: i * perScene,
      end: (i + 1) * perScene,
    }));
  }

  const totalFrames = Math.round(durationSec * FPS);
  const snapshotFrames = new Map();
  sceneWindows.forEach((w, i) => {
    const snapSec = Math.min(w.end - 0.25, w.start + Math.min(2.0, (w.end - w.start) * 0.55));
    const frameIdx = Math.max(0, Math.min(totalFrames - 1, Math.round(snapSec * FPS)));
    snapshotFrames.set(frameIdx, `scene_${i + 1}.jpg`);
  });

  const meta = {
    ...baseMeta,
    customSpec,
    durationSec,
    sceneWindows,
    hasVoiceover: Boolean(voiceover),
    voiceName: voiceover?.voiceName || null,
  };

  const wavPath = path.join(outDir, 'uzunkopru-reel-audio.wav');
  const mp4Path = path.join(outDir, 'uzunkoprude-yasam-reel.mp4');
  const previewDir = path.join(outDir, 'frames');

  generateWarmAcousticWav(wavPath, durationSec, customSpec ? 'five_facts' : reelType, sceneWindows, voiceover);
  const htmlContent = buildReelRendererHtml(assets, meta, totalFrames);

  await renderReelMp4({ htmlContent, wavPath, mp4Path, previewDir, totalFrames, snapshotFrames });
  try { fs.unlinkSync(wavPath); } catch {}

  const caption = customSpec?.caption ? customSpec.caption : buildReelCaption(meta);
  console.log('=== REELS AÇIKLAMA METNİ ===\n' + caption);
  const topicLabel = customTopic || reelType;

  if (dryRun) {
    console.log(`[DRY RUN] ${durationSec.toFixed(1)} sn Reels MP4 ve ${sceneCount} sahne önizleme karesi üretildi; Facebook yüklemesi atlandı.`);
    await notifyTelegramReelDone({ mp4Path, topicLabel, pub: null, scheduleUnix, dryRunMode: true, durationSec });
    return;
  }

  const pub = await publishFacebookReel(mp4Path, caption, scheduleUnix);
  if (scheduleUnix) {
    console.log(`🗓️ FACEBOOK REELS TASLAK/PLANLI OLARAK YÜKLENDİ! Video ID: ${pub.videoId} | Yayın Zamanı (Unix): ${pub.scheduledPublishTime}`);
  } else {
    console.log(`🎉 FACEBOOK REELS YAYINLANDI! Video ID: ${pub.videoId} | Link: ${pub.permalink}`);
  }
  await notifyTelegramReelDone({ mp4Path, topicLabel, pub, scheduleUnix, dryRunMode: false, durationSec });
}

main().catch((err) => {
  console.error('❌ Reels Hatası:', err.message);
  process.exit(1);
});
