import fs from 'node:fs';
import { dedupeNewsItems, isSameNewsEvent, isClickbaitTitle, isSocialNoiseSource } from '../api/_lib/newsDedupe.js';
import { getIstanbulNow, runScheduledTask } from './daily-tasks.mjs';

const GRAPH_VERSION = 'v22.0';
const STATE_FILE = 'data/published-news.json';
const GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash-lite'];

const appUrl = (process.env.APP_URL || 'https://uzunkoprudeyasam.vercel.app').replace(/\/$/, '');
const pageId = process.env.FB_PAGE_ID;
const fbToken = process.env.FB_PAGE_ACCESS_TOKEN;
const geminiKeys = (process.env.GEMINI_API_KEY || '')
  .split(',')
  .map((k) => k.trim())
  .filter(Boolean);
const mode = process.env.MODE || 'both';
const dryRun = process.env.DRY_RUN === 'true';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const RSS_FEEDS = [
  { name: 'Hudut Gazetesi', url: 'https://www.hudutgazetesi.com/rss', isGoogle: false },
  { name: 'Edirne Haber', url: 'https://www.edirnehaber.org/rss', isGoogle: false },
  { name: 'Edirne Ahval', url: 'https://www.edirneahval.com/rss', isGoogle: false },
  { name: 'Batı Ekspres', url: 'https://www.batiekspres.com/rss', isGoogle: false },
  { name: 'Edirne Sonhaber', url: 'https://www.edirnesonhaber.com/rss', isGoogle: false },
  {
    name: 'Google Haberler',
    url: 'https://news.google.com/rss/search?q=Uzunk%C3%B6pr%C3%BC+when:1d&hl=tr&gl=TR&ceid=TR:tr',
    isGoogle: true,
  },
];

const BLOCKED_RE =
  /hava durumu|saatlik hava|namaz vakit|imsakiye|nöbetçi eczane|günlük burç|altın fiyat|döviz kuru|sayısal loto|şans topu|süper loto|uzunköprüspor.*puan durumu/i;

function decodeEntities(str = '') {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&#8217;|&#039;|&apos;/g, "'")
    .replace(/&#8220;|&#8221;|&quot;/g, '"')
    .replace(/&#8211;|&#8212;/g, '–')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeKey(str = '') {
  return str
    .toLocaleLowerCase('tr-TR')
    .replace(/[^a-zçğıöşü0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function wordOverlap(a, b) {
  const setA = new Set(normalizeKey(a).split(' ').filter((w) => w.length > 3));
  const setB = new Set(normalizeKey(b).split(' ').filter((w) => w.length > 3));
  if (setA.size === 0 || setB.size === 0) return 0;
  let hit = 0;
  for (const w of setA) if (setB.has(w)) hit++;
  return hit / Math.min(setA.size, setB.size);
}

function readState() {
  try {
    const s = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    return { published: Array.isArray(s.published) ? s.published : [], lastUpdated: s.lastUpdated || null };
  } catch {
    return { published: [], lastUpdated: null };
  }
}

function parseRssItems(xml, feed) {
  const items = [];
  const itemRe = /<item>([\s\S]*?)<\/item>/gi;
  let m;
  while ((m = itemRe.exec(xml)) !== null) {
    const block = m[1];
    let title = decodeEntities(block.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || '');
    const link = decodeEntities(block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] || '');
    const pubDate = decodeEntities(block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] || '');
    const desc = decodeEntities(
      block.match(/<content:encoded>([\s\S]*?)<\/content:encoded>/i)?.[1] ||
        block.match(/<description>([\s\S]*?)<\/description>/i)?.[1] ||
        ''
    );
    const sourceTag = decodeEntities(block.match(/<source[^>]*>([\s\S]*?)<\/source>/i)?.[1] || '');
    if (!title || !link) continue;

    let source = feed.name;
    if (feed.isGoogle) {
      if (sourceTag) source = sourceTag.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
      const lastDash = title.lastIndexOf(' - ');
      if (lastDash > 10) title = title.slice(0, lastDash).trim();
    }

    const titleLow = title.toLocaleLowerCase('tr-TR');
    const descLow = desc.toLocaleLowerCase('tr-TR');
    if (BLOCKED_RE.test(titleLow)) continue;
    if (!titleLow.includes('uzunköprü') && !descLow.includes('uzunköprü')) continue;
    if (feed.isGoogle && !titleLow.includes('uzunköprü')) continue;
    if (feed.isGoogle && (isClickbaitTitle(title) || isSocialNoiseSource(source))) continue;

    const ts = pubDate ? Date.parse(pubDate) : Date.now();
    const ageHours = (Date.now() - (Number.isNaN(ts) ? Date.now() : ts)) / 3600000;
    if (ageHours > 48) continue;

    items.push({
      title,
      link,
      source,
      isGoogle: feed.isGoogle,
      timestamp: Number.isNaN(ts) ? Date.now() : ts,
      body: desc.slice(0, 2600),
    });
  }
  return items;
}

async function fetchArticleBody(item) {
  if (item.body && item.body.length > 220) return item.body;
  if (item.isGoogle) return item.body || item.title;
  try {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), 7000);
    const r = await fetch(item.link, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0' },
    });
    clearTimeout(t);
    if (!r.ok) return item.body || item.title;
    const html = await r.text();
    const ps = [];
    const pRe = /<p[^>]*>([\s\S]*?)<\/p>/gi;
    let pm;
    while ((pm = pRe.exec(html)) !== null) {
      const text = decodeEntities(pm[1]);
      if (text.length >= 45 && !/çerez|cookie|abone ol|tüm hakları|reklam/i.test(text)) {
        ps.push(text);
      }
      if (ps.join(' ').length > 2200) break;
    }
    return ps.length > 0 ? ps.join('\n').slice(0, 2500) : item.body || item.title;
  } catch {
    return item.body || item.title;
  }
}

async function callGeminiEditor(item, articleText, recentTitles) {
  if (geminiKeys.length === 0) {
    throw new Error('GEMINI_API_KEY GitHub Secret tanımlı değil!');
  }

  const prompt = [
    'Sen "Uzunköprü\'de Yaşam" Facebook sayfasının yerel haber editörüsün.',
    'Aşağıdaki haberi incele ve SADECE geçerli bir JSON objesi döndür.',
    '',
    'KURALLAR:',
    '1. Haber doğrudan Edirne\'nin Uzunköprü ilçesini ilgilendirmiyorsa veya hava durumu/nöbetçi eczane/reklam/spam niteliğindeyse "shouldPublish": false yap.',
    '2. Haber, aşağıdaki SON PAYLAŞILAN BAŞLIKLAR listesindeki herhangi bir olayla AYNI olayı anlatıyorsa (farklı siteden gelmiş olsa bile) "shouldPublish": false ve "skipReason": "duplicate" yap.',
    '3. Haberde GEÇMEYEN hiçbir bilgi, sayı, isim veya detay UYDURMA. Sadece verilen metne sadık kalarak %100 özgün, akıcı, tarafsız, saygılı Türkçe bir haber metni yaz.',
    '4. "cardTitle": Görsel haber kartı için vurucu, sade ve okunaklı başlık (toplam 3-8 kelime, satır bölmek için \\n kullan, en fazla 3 satır, TÜMÜ BÜYÜK HARF YAPMA, normal başlık düzeninde ve %100 doğru Türkçe imla ile yaz; kısaltma/uydurma/bozuk kelime kullanma).',
    '5. "cardSubtitle": Karttaki renkli alt başlık (mutlaka anlamlı, eksiksiz, yüklemi tam tek bir Türkçe cümle; 5-12 kelime, asla yarım veya virgülle biten ifade yazma).',
    '6. "accent": Haber türüne göre sadece biri: "red" (asayiş, kaza, operasyon, son dakika), "navy" (belediye, kaymakamlık, atama, resmi duyuru), "green" (spor, başarı, yatırım, müjde), "gold" (kültür, tarih, tarım, etkinlik).',
    '7. "facebookPost": Facebook gönderisi için 2 kısa paragraflık özgün Türkçe haber özeti + en alta uygun 4-5 yerel etiket (#Uzunköprü #UzunköprüdeYaşam #Edirne vb.).',
    '',
    'SON PAYLAŞILAN BAŞLIKLAR:',
    recentTitles.length > 0 ? recentTitles.map((t, i) => `${i + 1}. ${t}`).join('\n') : '(Henüz yok)',
    '',
    'ADAY HABER:',
    `Kaynak: ${item.source}`,
    `Başlık: ${item.title}`,
    `Metin: ${articleText}`,
    '',
    'İSTENEN JSON FORMATI:',
    '{"shouldPublish":true,"skipReason":"","cardTitle":"Satır 1\\nSatır 2","cardSubtitle":"Kısa özet","accent":"red","facebookPost":"Özgün haber metni..."}',
  ].join('\n');

  let lastErr = null;
  for (const key of geminiKeys) {
    for (const modelName of GEMINI_MODELS) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(key)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: {
                  temperature: 0.3,
                  responseMimeType: 'application/json',
                },
              }),
            }
          );
          const data = await res.json();
          if (!res.ok || data.error) {
            const msg = data?.error?.message || `HTTP ${res.status}`;
            if ((res.status === 503 || res.status === 429 || /high demand|overloaded|quota/i.test(msg)) && attempt === 0) {
              await sleep(2500);
              continue;
            }
            throw new Error(`${modelName}: ${msg}`);
          }
          const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          const cleaned = rawText.replace(/^```json\s*/i, '').replace(/\s*```$/, '').trim();
          return JSON.parse(cleaned);
        } catch (err) {
          lastErr = err;
        }
      }
    }
  }
  throw new Error(`Gemini API hatası: ${lastErr?.message || 'Bilinmeyen hata'}`);
}

async function fetchPng(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Haber kartı üretilemedi: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

async function fbPostPhoto(pngBuffer, { message, published }) {
  const form = new FormData();
  form.append('source', new Blob([pngBuffer], { type: 'image/png' }), published ? 'haber-post.png' : 'haber-story.png');
  form.append('published', published ? 'true' : 'false');
  if (message) form.append('message', message);
  form.append('access_token', fbToken);

  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${pageId}/photos`, {
    method: 'POST',
    body: form,
  });
  const data = await res.json();
  if (!res.ok || data.error) throw new Error(`Facebook fotoğraf hatası: ${data?.error?.message || res.status}`);
  return data;
}

async function fbPublishStory(pngBuffer) {
  const uploaded = await fbPostPhoto(pngBuffer, { published: false });
  await sleep(2500);
  const publishOnce = async () => {
    const params = new URLSearchParams({ photo_id: uploaded.id, access_token: fbToken });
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
  if (!attempt.ok) throw new Error(`Facebook hikaye hatası: ${attempt.data?.error?.message || attempt.status}`);
  return { photoId: uploaded.id, ...attempt.data };
}

async function runDailyWatchdog() {
  if (dryRun || !pageId || !fbToken) return;
  const tr = getIstanbulNow();
  // Sabah 08:05 sonrası hava durumu henüz paylaşılmamışsa otomatik telafi et
  if (tr.hour >= 8 && tr.hour <= 15) {
    try {
      await runScheduledTask('weather', { quietIfDone: true });
    } catch (err) {
      console.warn('[Watchdog] Hava durumu telafi uyarısı:', err.message);
    }
  }
  // Sabah 09:05 sonrası nöbetçi eczane henüz paylaşılmamışsa otomatik telafi et
  if ((tr.hour === 9 && tr.minute >= 5) || (tr.hour >= 10 && tr.hour <= 16)) {
    try {
      await runScheduledTask('pharmacy', { quietIfDone: true });
    } catch (err) {
      console.warn('[Watchdog] Nöbetçi eczane telafi uyarısı:', err.message);
    }
  }
  // Pazartesi 12:10 sonrası sıradaki maç duyurusu paylaşılmamışsa otomatik telafi et
  if (tr.dayOfWeek === 1 && tr.hour >= 12 && tr.hour <= 18) {
    try {
      await runScheduledTask('upcoming', { quietIfDone: true });
    } catch (err) {
      console.warn('[Watchdog] Sıradaki maç telafi uyarısı:', err.message);
    }
  }
  // Çarşamba 12:10 sonrası puan durumu paylaşılmamışsa otomatik telafi et
  if (tr.dayOfWeek === 3 && tr.hour >= 12 && tr.hour <= 18) {
    try {
      await runScheduledTask('standings', { quietIfDone: true });
    } catch (err) {
      console.warn('[Watchdog] Puan durumu telafi uyarısı:', err.message);
    }
  }
}

async function main() {
  await runDailyWatchdog();
  const state = readState();
  const recentTitles = state.published.slice(-25).map((p) => `${p.title} / ${p.cardTitle || ''}`);
  const seenUrls = new Set(state.published.map((p) => p.link));

  const feedResults = await Promise.allSettled(
    RSS_FEEDS.map(async (feed) => {
      const c = new AbortController();
      const timer = setTimeout(() => c.abort(), 8000);
      const r = await fetch(feed.url, {
        signal: c.signal,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; UzunkoprudeYasam/1.0)' },
      });
      clearTimeout(timer);
      if (!r.ok) return [];
      return parseRssItems(await r.text(), feed);
    })
  );

  const rawCandidates = feedResults
    .filter((x) => x.status === 'fulfilled')
    .flatMap((x) => x.value);

  const candidates = dedupeNewsItems(rawCandidates);

  console.log(`Toplam taranan: ${rawCandidates.length} -> Tekil Uzunköprü olayı: ${candidates.length}`);

  let selected = null;
  let edited = null;
  let skippedAdded = false;

  for (const item of candidates.slice(0, 8)) {
    if (seenUrls.has(item.link)) continue;
    const isDupLocal = state.published.some(
      (p) =>
        isSameNewsEvent(item, { title: p.title, link: p.link, timestamp: Date.parse(p.publishedAt || '') || 0 }) ||
        (p.cardTitle &&
          p.cardTitle !== 'SKIPPED' &&
          isSameNewsEvent(item, { title: p.cardTitle, timestamp: Date.parse(p.publishedAt || '') || 0 }))
    );
    if (isDupLocal) {
      console.log(`Benzer haber atlandı: ${item.title}`);
      continue;
    }

    const articleText = await fetchArticleBody(item);
    console.log(`Gemini inceliyor: [${item.source}] ${item.title}`);
    let ai;
    try {
      ai = await callGeminiEditor(item, articleText, recentTitles);
    } catch (err) {
      console.warn(`Gemini geçici hatası, sonraki aday denenecek (${err.message})`);
      continue;
    }

    if (!ai.shouldPublish) {
      console.log(`Gemini atladı (${ai.skipReason || 'uygun değil'}): ${item.title}`);
      if (!dryRun) {
        state.published.push({
          link: item.link,
          title: item.title,
          cardTitle: 'SKIPPED',
          publishedAt: new Date().toISOString(),
        });
        skippedAdded = true;
      }
      continue;
    }

    selected = item;
    edited = ai;
    break;
  }

  if (!selected || !edited) {
    if (!dryRun && skippedAdded) {
      state.published = state.published.slice(-80);
      state.lastUpdated = new Date().toISOString();
      fs.mkdirSync('data', { recursive: true });
      fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2) + '\n', 'utf8');
      if (process.env.GITHUB_OUTPUT) {
        fs.appendFileSync(process.env.GITHUB_OUTPUT, 'state_changed=true\n');
      }
    }
    console.log('Paylaşılacak yeni Uzunköprü haberi bulunamadı.');
    return;
  }

  console.log('=== GEMINI ÜRETTİĞİ HABER ===');
  console.log('Kart Başlık :', edited.cardTitle.replace(/\n/g, ' / '));
  console.log('Kart Alt    :', edited.cardSubtitle);
  console.log('Renk        :', edited.accent);
  console.log('Metin       :\n' + edited.facebookPost);

  const params = new URLSearchParams({
    title: edited.cardTitle,
    subtitle: edited.cardSubtitle || '',
    accent: edited.accent || 'red',
    t: String(Date.now()),
  });

  const doPost = mode === 'both' || mode === 'post';
  const doStory = mode === 'both' || mode === 'story';

  if (doPost) {
    const postPng = await fetchPng(`${appUrl}/api/news-card?type=post&${params.toString()}`);
    console.log(`Haber gönderi kartı hazır: ${postPng.length} bytes`);
    if (dryRun) {
      console.log('[DRY RUN] Facebook haber gönderisi atlandı.');
    } else {
      const postRes = await fbPostPhoto(postPng, { message: edited.facebookPost, published: true });
      console.log('✅ Haber gönderisi yayınlandı:', postRes.post_id || postRes.id);
    }
  }

  if (doStory) {
    const storyPng = await fetchPng(`${appUrl}/api/news-card?type=story&${params.toString()}`);
    console.log(`Haber hikaye kartı hazır: ${storyPng.length} bytes`);
    if (dryRun) {
      console.log('[DRY RUN] Facebook haber hikayesi atlandı.');
    } else {
      const storyRes = await fbPublishStory(storyPng);
      console.log('✅ Haber hikayesi yayınlandı:', JSON.stringify(storyRes));
    }
  }

  if (!dryRun) {
    state.published.push({
      link: selected.link,
      title: selected.title,
      cardTitle: edited.cardTitle.replace(/\n/g, ' '),
      source: selected.source,
      publishedAt: new Date().toISOString(),
    });
    state.published = state.published.slice(-80);
    state.lastUpdated = new Date().toISOString();
    fs.mkdirSync('data', { recursive: true });
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2) + '\n', 'utf8');
    if (process.env.GITHUB_OUTPUT) {
      fs.appendFileSync(process.env.GITHUB_OUTPUT, 'state_changed=true\n');
    }
  }
}

main().catch((err) => {
  console.error('❌ Hata:', err.message);
  process.exit(1);
});
