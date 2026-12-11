// 2 Saatte Bir Çalışan Kurum, Belediye, Oda, Kulüp, Parti ve Yerel Basın Facebook Sayfa Takipçisi
// Hibrit Mimari: Hızlı Facebook Page Plugin JSON (21 sayfa) + Headless Chrome Comet Relay JSON (4 resmi sayfa)
// Görsel Seçici Multimodal Gemini AI Editör (Orijinal kaliteli fotoğraf veya 1080x1080 kurumsal kart)

import fs from 'node:fs';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { isSameNewsEvent } from '../api/_lib/newsDedupe.js';
import { renderNewsCardBuffer } from '../api/_lib/newsCard.js';
import { fetchRecentPagePosts, runDailyWatchdog } from './daily-tasks.mjs';

const execFileAsync = promisify(execFile);

const GRAPH_VERSION = 'v22.0';
const STATE_FILE = 'data/published-fb-pages.json';
const RSS_STATE_FILE = 'data/published-news.json';
const GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash-lite'];

const TR_MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const TR_DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

const appUrl = (process.env.APP_URL || 'https://uzunkoprudeyasam.vercel.app').replace(/\/$/, '');
const pageId = process.env.FB_PAGE_ID;
const fbToken = process.env.FB_PAGE_ACCESS_TOKEN;
const mode = process.env.MODE || 'both';
const dryRun = process.env.DRY_RUN === 'true';
const maxAgeHours = Number(process.env.MAX_AGE_HOURS || 12);
const maxPostsPerRun = Math.max(1, Math.min(30, Number(process.env.MAX_POSTS_PER_RUN || 10)));
const maxAlbumPhotos = Number(process.env.MAX_ALBUM_PHOTOS || 10);
const targetQuery = (process.env.TARGET_QUERY || '').trim().toLocaleLowerCase('tr-TR');
const replacePostId = (process.env.REPLACE_POST_ID || '').trim();

// Önce özel GEMINI_FB_API_KEY anahtarını kullan, gerekirse genel GEMINI_API_KEY yedek olsun
const geminiKeys = [
  ...(process.env.GEMINI_FB_API_KEY || '').split(','),
  ...(process.env.GEMINI_API_KEY || '').split(','),
]
  .map((k) => k.trim())
  .filter((k, idx, arr) => Boolean(k) && arr.indexOf(k) === idx);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Kitap1.xlsx listesi (Sonhaber ve Kent Konseyi çıkarıldı, UBYO/Trakya Üni. çapraz linkleri düzeltildi)
const MONITORED_PAGES = [
  // --- Doğrudan Uzunköprü Kurum, Belediye, Oda, Eğitim ve Kulüpleri (1. Öncelik) ---
  { name: 'Uzunköprü Belediyesi', url: 'https://www.facebook.com/uzunkoprubel', category: 'municipality', scope: 'uzunkopru', method: 'chrome' },
  { name: 'Ediz Martin (Uzunköprü Belediye Başkanı)', url: 'https://www.facebook.com/ediz.martin.9', category: 'mayor', scope: 'uzunkopru', method: 'plugin' },
  { name: 'Uzunköprü İlçe Milli Eğitim Müdürlüğü', url: 'https://www.facebook.com/profile.php?id=100093362911248', category: 'education', scope: 'uzunkopru', method: 'chrome' },
  { name: 'Uzunköprü Uygulamalı Bilimler Yüksekokulu', url: 'https://www.facebook.com/uubyobvs', category: 'education', scope: 'uzunkopru', method: 'plugin' },
  { name: 'Uzunköprü Ticaret ve Sanayi Odası (UTSO)', url: 'https://www.facebook.com/UTSO22', category: 'chamber', scope: 'uzunkopru', method: 'plugin' },
  { name: 'Uzunköprüspor Kulübü 1970', url: 'https://www.facebook.com/profile.php?id=61550648086680', category: 'sport', scope: 'uzunkopru', method: 'plugin' },
  { name: 'Uzunköprüspor Futbol Akademisi 1970', url: 'https://www.facebook.com/22UZKOP22', category: 'sport', scope: 'uzunkopru', method: 'plugin' },
  { name: 'Hür Gazete', url: 'https://www.facebook.com/UzunkopruHurGazete', category: 'media', scope: 'uzunkopru', method: 'plugin' },
  { name: 'Uzunköprü Gazetesi', url: 'https://www.facebook.com/profile.php?id=61581123808995', category: 'media', scope: 'uzunkopru', method: 'plugin' },

  // --- Uzunköprü ve Edirne Siyasi Parti / Teşkilat Sayfaları (Kesin Tarafsızlık Kuralına Tabi) ---
  { name: 'CHP Uzunköprü İlçe Başkanlığı', url: 'https://www.facebook.com/ChpUzunkopru', category: 'party', scope: 'uzunkopru', method: 'plugin' },
  { name: 'İYİ Parti Uzunköprü İlçe Başkanlığı', url: 'https://www.facebook.com/iyipartiuzunkopru22', category: 'party', scope: 'uzunkopru', method: 'plugin' },
  { name: 'Uzunköprü Ülkü Ocağı', url: 'https://www.facebook.com/UzunkopruUlkuOcagi', category: 'party', scope: 'uzunkopru', method: 'plugin' },
  { name: 'Anahtar Parti Edirne İl Başkanlığı', url: 'https://www.facebook.com/profile.php?id=61574275223635', category: 'party', scope: 'regional', method: 'plugin' },

  // --- Edirne İl Geneli Resmi Kurumlar ve Üniversite (Uzunköprü'yü de kapsayan duyurular) ---
  { name: 'Edirne Valiliği', url: 'https://www.facebook.com/evalilik22', category: 'institution', scope: 'province', method: 'plugin' },
  { name: 'Trakya Üniversitesi', url: 'https://www.facebook.com/trakyauniversitesirektorlugu', category: 'education', scope: 'province', method: 'plugin' },
  { name: 'T.C. Edirne Belediye Başkanlığı', url: 'https://www.facebook.com/edirnebelediyebaskanligi', category: 'municipality', scope: 'regional', method: 'plugin' },
  { name: 'Edirne SYDV', url: 'https://www.facebook.com/edirne.sydv', category: 'institution', scope: 'province', method: 'plugin' },
  { name: 'Edirne Aile ve Sosyal Hizmetler İl Müdürlüğü', url: 'https://www.facebook.com/EdirneAileveSosyalHizmetler', category: 'institution', scope: 'province', method: 'plugin' },

  // --- Komşu İlçe Belediyeleri ve Edirne Yerel Basını (Uzunköprü/Bölge bağlantılı konular) ---
  { name: 'Keşan Belediyesi', url: 'https://www.facebook.com/kesanbeltr', category: 'municipality', scope: 'regional', method: 'chrome' },
  { name: 'Havsa Belediyesi', url: 'https://www.facebook.com/havsabelediyesi22', category: 'municipality', scope: 'regional', method: 'chrome' },
  { name: 'Edirne Gazetesi', url: 'https://www.facebook.com/edirnegazetem', category: 'media', scope: 'regional', method: 'plugin' },
  { name: 'İlkhaber Gazetesi', url: 'https://www.facebook.com/ilkhabergazetesi.com.tr', category: 'media', scope: 'regional', method: 'plugin' },
  { name: "Edirne'nin Sesi", url: 'https://www.facebook.com/edirneninsesi22', category: 'media', scope: 'regional', method: 'plugin' },
  { name: 'Edirne Medya', url: 'https://www.facebook.com/edirnemedyatv', category: 'media', scope: 'regional', method: 'plugin' },
  { name: 'Edirne Postası', url: 'https://www.facebook.com/edirnepostasi.net', category: 'media', scope: 'regional', method: 'plugin' },
];

const ROUTINE_NOISE_RE =
  /vefat\s+ve\s+başsağlığı|vefat\s+ilanı|vefat\s+etti|cenazesi\s+.*toprağa\s+veril|hayırlı\s+cumalar|cumamız\s+mübarek|nöbetçi\s+eczaneler?\b|günlük\s+burç/i;

// Rakip yerel gazete, haber sitesi ve medya sayfalarının kendi ofis ziyaretlerini, takip çağrılarını,
// yıldönümü/abonelik/ilan duyurularını ve marka etiketlerini kesin olarak engelleyen çok katmanlı kalkan
const COMPETITOR_MEDIA_NAMES_SRC =
  '(?:uzunköprü\\s+hür\\s+gazete(?:si)?|hür\\s+gazete(?:si)?|uzunköprü\\s+gazetesi|adalet\\s+gazetesi|hudut\\s+gazetesi|gündem\\s+saros|edirne\\s+gazetesi|edirne[\'’]?nin\\s+sesi|edirnenin\\s+sesi|edirne\\s+postası|edirne\\s+medya|ilkhaber\\s+gazetesi|edirne\\s+haber|edirne\\s+ahval|batı\\s+ekspres|edirne\\s+sonhaber|keşan\\s+postası|trakya\\s+gazetesi)';

const COMPETITOR_SELF_PROMO_RE = new RegExp(
  [
    '\\bgazetemizi\\s+ziyaret\\b',
    '\\bgazetemize\\s+(?:nezaket\\s+)?ziyaret',
    '\\bgazetemiz(?:i|e|in|den|de)?\\s+(?:imtiyaz\\s+sahibi|yazı\\s+işleri|genel\\s+yayın|muhabir|kuruluş\\s+yıl|yayın\\s+hayatı|ofis|matbaa)',
    '\\b(?:haber\\s+merkezimizi|yayın\\s+grubumuzu|medya\\s+grubumuzu)\\s+ziyaret\\b',
    '\\bwhatsapp\\s+ihbar\\s+hattı',
    '\\bgazetemize\\s+abone\\b',
    '\\b(?:gazetemizi|sayfamızı)\\s+takipte\\s+kalın\\b',
    `\\b${COMPETITOR_MEDIA_NAMES_SRC}['’\\s]*(?:yi|ye|yı|ya|ni|ne|nı|na|nin|nın|nden|ndan|de|da)?\\s+(?:ziyaret\\s+et|ziyaret\\s+eden|nezaket\\s+ziyareti|anlamlı\\s+ziyaret|ziyarette\\s+bulun|takipte\\s+kalın|takip\\s+edin|abone\\s+ol|kuruluş\\s+yıl|yeni\\s+yaş)`,
    `(?:['’]dan|['’]den|['’]tan|['’]ten|başkanı[^.\\n]{0,45})\\s+${COMPETITOR_MEDIA_NAMES_SRC}['’\\s]*(?:ye|ya|yi|yı|ne|na)\\s+(?:anlamlı\\s+|nezaket\\s+)?ziyaret`,
  ].join('|'),
  'i'
);

const COMPETITOR_HASHTAG_RE =
  /#(?:uzunköprühürgazete|uzunkopruhurgazete|hürgazete|hurgazete|uzunköprügazetesi|uzunkoprugazetesi|adaletgazetesi|hudutgazetesi|gündemsaros|gundemsaros|edirnegazetesi|edirneninsesi|edirnepostası|edirnepostasi|edirnemedya|ilkhabergazetesi|edirnehaber|edirneahval|batıekspres|batiekspres|edirnesonhaber|keşanpostası|kesanpostasi|trakyagazetesi)\b/gi;

const COMPETITOR_ATTRIBUTION_PHRASE_RE = new RegExp(
  `\\b${COMPETITOR_MEDIA_NAMES_SRC}(?:['’]?(?:ye|ya|ne|na|nde|nda|nden|ndan))?\\s+(?:konuşan|açıklamalarda\\s+bulunan|demeç\\s+veren|yaptığı\\s+açıklamada)\\b`,
  'gi'
);

// Sayfamızda dış link paylaşılmadığı için "Detaylar haberimizde / linkte / sitemizde / yorumlarda" tarzı kırık yönlendirme cümlelerini kesin olarak temizleyen emniyet kilidi
const BROKEN_POINTER_SENTENCE_RE =
  /[^.!?\n]*\b(?:detaylar|ayrıntılar|gelişmeler|haberin\s+(?:detayı|detayları|devamı|tamamı)|yazının\s+devamı|tüm\s+detaylar)[^.!?\n]*\b(?:haberimizde|sitemizde|internet\s+sitemizde|web\s+sitemizde|linkte|bağlantıda|yorumda|yorumlarda|yorumlardaki|profilde|hikayede|tıklayın|tıklayınız)\b[^.!?\n]*[.!?]?/gi;

function isCompetitorSelfPromoText(text = '', category = '') {
  const low = String(text || '').toLocaleLowerCase('tr-TR');
  if (COMPETITOR_SELF_PROMO_RE.test(low)) return true;
  if (
    category === 'media' &&
    /\b(?:gazetemizi|gazetemize|haber\s+merkezimizi|imtiyaz\s+sahibimiz|yazı\s+işleri\s+müdürümüz)\b/i.test(low) &&
    /\b(?:ziyaret|tebrik|kutla|hatıra\s+fotoğrafı|teşekkür)\b/i.test(low)
  ) {
    return true;
  }
  return false;
}

function sanitizeBrokenNewsPointers(text = '') {
  return String(text)
    .replace(BROKEN_POINTER_SENTENCE_RE, '')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(COMPETITOR_HASHTAG_RE, '')
    .replace(COMPETITOR_ATTRIBUTION_PHRASE_RE, 'açıklamalarda bulunan')
    .replace(/\bgazetemize\s+yaptığı\s+açıklamada\b/gi, 'yaptığı açıklamada')
    .replace(/\bgazetemize\s+konuşan\b/gi, 'konuşan')
    .replace(/#UzunköprüydeYaşam/gi, '#UzunköprüdeYaşam')
    .replace(/#UzunkoprudeYasam/gi, '#UzunköprüdeYaşam')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function decodeHtmlEntities(str = '') {
  return String(str)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&#8217;|&#8216;|&#039;|&apos;/g, "'")
    .replace(/&#8220;|&#8221;|&quot;/g, '"')
    .replace(/&#8211;|&#8212;/g, '–')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

let hurGazeteFeedCache = null;
async function getHurGazeteFeedMap() {
  if (hurGazeteFeedCache) return hurGazeteFeedCache;
  hurGazeteFeedCache = new Map();
  try {
    const r = await fetch('https://uzunkopruhurgazete.com/feed/', {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0' },
      signal: AbortSignal.timeout(15000),
    });
    if (r.ok) {
      const xml = await r.text();
      const itemRe = /<item>([\s\S]*?)<\/item>/gi;
      let m;
      while ((m = itemRe.exec(xml)) !== null) {
        const block = m[1];
        const link = decodeHtmlEntities(block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] || '').replace(/\/$/, '').toLowerCase();
        const content = decodeHtmlEntities(
          block.match(/<content:encoded>([\s\S]*?)<\/content:encoded>/i)?.[1] ||
            block.match(/<description>([\s\S]*?)<\/description>/i)?.[1] ||
            ''
        );
        if (link && content.length > 120) {
          hurGazeteFeedCache.set(link, content.slice(0, 3600));
        }
      }
    }
  } catch {}
  return hurGazeteFeedCache;
}

async function fetchExternalArticleFromMessage(message = '') {
  const urls = [...String(message).matchAll(/https?:\/\/[^\s"'<>]+/gi)]
    .map((m) => m[0].replace(/[.,;:!?)]+$/, ''))
    .filter((u) => !/(?:facebook\.com|fb\.watch|fb\.me|instagram\.com|youtube\.com|youtu\.be)/i.test(u));

  if (urls.length === 0) return '';
  const targetUrl = urls[0];

  if (/uzunkopruhurgazete\.com/i.test(targetUrl)) {
    const feedMap = await getHurGazeteFeedMap();
    const normKey = targetUrl.replace(/\/$/, '').toLowerCase();
    if (feedMap.has(normKey)) return feedMap.get(normKey);
  }

  try {
    const res = await fetch(targetUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0' },
      signal: AbortSignal.timeout(14000),
    });
    if (!res.ok) return '';
    const rawHtml = await res.text();

    let jsonLdBody = '';
    const ldRe = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
    let ldm;
    while ((ldm = ldRe.exec(rawHtml)) !== null) {
      try {
        const parsed = JSON.parse(ldm[1].trim());
        const nodes = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.['@graph']) ? parsed['@graph'] : [parsed];
        for (const node of nodes) {
          if (typeof node?.articleBody === 'string') {
            const c = decodeHtmlEntities(node.articleBody);
            if (c.length > jsonLdBody.length) jsonLdBody = c;
          }
        }
      } catch {}
    }

    const cleanHtml = rawHtml
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<(?:nav|header|footer|aside)[\s\S]*?<\/(?:nav|header|footer|aside)>/gi, ' ');

    const blocks = [];
    const bRe = /<(?:p|li)[^>]*>([\s\S]*?)<\/(?:p|li)>/gi;
    let bm;
    while ((bm = bRe.exec(cleanHtml)) !== null) {
      const txt = decodeHtmlEntities(bm[1]);
      if (
        txt.length >= 25 &&
        !/çerez|cookie|abone ol|tüm hakları|reklam|yasal uyarı|izinsiz kullanılamaz|yorum yaz/i.test(txt)
      ) {
        blocks.push(txt);
      }
      if (blocks.join(' ').length > 3500) break;
    }

    const best = [blocks.join('\n').trim(), jsonLdBody.trim()].sort((a, b) => b.length - a.length)[0] || '';
    return best.slice(0, 3600);
  } catch {
    return '';
  }
}

function formatIstanbulDateTime(ms = Date.now()) {
  const tr = new Date(ms + 3 * 3600 * 1000);
  const d = tr.getUTCDate();
  const m = TR_MONTHS[tr.getUTCMonth()];
  const y = tr.getUTCFullYear();
  const dayName = TR_DAYS[tr.getUTCDay()];
  const hh = String(tr.getUTCHours()).padStart(2, '0');
  const mm = String(tr.getUTCMinutes()).padStart(2, '0');
  return `${d} ${m} ${y} ${dayName}, Saat ${hh}:${mm}`;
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
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) || null;
}

function makePostKey(pageUrl, message, createdTimeSec) {
  const normMsg = String(message || '')
    .toLocaleLowerCase('tr-TR')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
  return crypto
    .createHash('sha1')
    .update(`${pageUrl}|${normMsg}`)
    .digest('hex')
    .slice(0, 16);
}

function extractJsonArrayAfterMarker(str, marker) {
  const idx = str.indexOf(marker);
  if (idx === -1) return null;
  const start = str.indexOf('[', idx + marker.length - 1);
  if (start === -1) return null;

  let depth = 0;
  let inStr = false;
  let escaped = false;
  for (let i = start; i < str.length; i++) {
    const ch = str[i];
    if (inStr) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inStr = false;
    } else {
      if (ch === '"') inStr = true;
      else if (ch === '[') depth++;
      else if (ch === ']') {
        depth--;
        if (depth === 0) {
          try {
            return JSON.parse(str.slice(start, i + 1));
          } catch {
            return null;
          }
        }
      }
    }
  }
  return null;
}

async function fetchViaPagePlugin(page) {
  const pluginUrl =
    `https://www.facebook.com/plugins/page.php?href=${encodeURIComponent(page.url)}` +
    `&tabs=timeline&width=500&height=800&small_header=true`;
  const res = await fetch(pluginUrl, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      Accept: 'text/html,application/xhtml+xml',
      'Accept-Language': 'tr-TR,tr;q=0.9',
    },
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) return [];
  const html = await res.text();
  const arr = extractJsonArrayAfterMarker(html, '"timelinePosts":');
  if (!Array.isArray(arr)) return [];

  const posts = [];
  for (const raw of arr) {
    const message = String(raw?.message || '').trim();
    if (!message) continue;
    const createdSec = Number(raw?.createdTime) || Math.floor(Date.now() / 1000);
    const photoUrls =
      Array.isArray(raw?.albumPhotoURLs) && raw.albumPhotoURLs.length > 0
        ? raw.albumPhotoURLs.slice(0, maxAlbumPhotos)
        : raw?.photoURL
        ? [raw.photoURL]
        : [];
    const photoUrl = photoUrls[0] || null;
    posts.push({
      key: makePostKey(page.url, message, createdSec),
      pageName: page.name,
      pageUrl: page.url,
      category: page.category,
      scope: page.scope,
      message,
      timestamp: createdSec * 1000,
      createdSec,
      photoUrl,
      photoUrls,
      photoWidth: Number(raw?.photoWidth) || 0,
      photoHeight: Number(raw?.photoHeight) || 0,
      attachmentType: raw?.attachmentType || null,
    });
  }
  return posts;
}

async function fetchViaHeadlessChrome(page, chromeBin) {
  if (!chromeBin) return [];
  try {
    const { stdout: dom } = await execFileAsync(
      chromeBin,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-sandbox',
        '--disable-dev-shm-usage',
        '--blink-settings=imagesEnabled=false',
        '--virtual-time-budget=3800',
        '--dump-dom',
        page.url,
      ],
      { encoding: 'utf8', maxBuffer: 25 * 1024 * 1024, timeout: 16000 }
    );

    const posts = [];
    const seenMsgs = new Set();
    const scripts = [...dom.matchAll(/<script type="application\/json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);

    for (const sc of scripts) {
      if (!sc.includes('"message":{"text":')) continue;
      const msgMatches = [...sc.matchAll(/"message"\s*:\s*\{\s*"text"\s*:\s*"((?:\\.|[^"\\]){20,})"/g)];
      if (msgMatches.length === 0) continue;

      const times = [...sc.matchAll(/"creation_time"\s*:\s*(\d{10})/g)].map((m) => Number(m[1]));
      // Önce Facebook'un 4K "viewer_image" orijinal fotoğraflarını yakala (çoklu albümler dahil!)
      const viewerPhotos = [
        ...new Set(
          [...sc.matchAll(/"viewer_image"\s*:\s*\{[^}]*"uri"\s*:\s*"(https:\\\/\\\/scontent[^"]+)"/g)]
            .map((m) => {
              try {
                return JSON.parse(`"${m[1]}"`);
              } catch {
                return null;
              }
            })
            .filter(Boolean)
        ),
      ];
      const fallbackPhotos = [...sc.matchAll(/"uri"\s*:\s*"(https:\\\/\\\/scontent[^"]+)"/g)]
        .map((m) => {
          try {
            return JSON.parse(`"${m[1]}"`);
          } catch {
            return null;
          }
        })
        .filter(
          (u) =>
            u &&
            !u.includes('t39.30808-1') &&
            !u.includes('s40x40') &&
            !u.includes('p50x50') &&
            !u.includes('s100x100')
        );

      msgMatches.forEach((mm, idx) => {
        let message = '';
        try {
          message = JSON.parse(`"${mm[1]}"`).trim();
        } catch {
          return;
        }
        if (!message || seenMsgs.has(message)) return;
        seenMsgs.add(message);

        const createdSec = times[idx] || times[0] || Math.floor(Date.now() / 1000);
        const albumList =
          msgMatches.length === 1 && viewerPhotos.length > 0
            ? viewerPhotos.slice(0, maxAlbumPhotos)
            : [viewerPhotos[idx] || fallbackPhotos[idx] || fallbackPhotos[0]].filter(Boolean);

        posts.push({
          key: makePostKey(page.url, message, createdSec),
          pageName: page.name,
          pageUrl: page.url,
          category: page.category,
          scope: page.scope,
          message,
          timestamp: createdSec * 1000,
          createdSec,
          photoUrl: albumList[0] || null,
          photoUrls: albumList,
          isPreUpgradedHd: viewerPhotos.length > 0 && msgMatches.length === 1,
          photoWidth: albumList[0] ? 2048 : 0,
          photoHeight: albumList[0] ? 1365 : 0,
          attachmentType: albumList.length > 1 ? 'album' : albumList[0] ? 'photo' : null,
        });
      });
    }
    return posts;
  } catch (err) {
    console.warn(`[Chrome] ${page.name} okunamadı: ${err.message.slice(0, 100)}`);
    return [];
  }
}

function getImageDimensions(buf) {
  if (!buf || buf.length < 24) return { width: 0, height: 0 };
  // PNG IHDR
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  // JPEG SOF0 / SOF1 / SOF2
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < buf.length) {
      if (buf[offset] !== 0xff) {
        offset++;
        continue;
      }
      const marker = buf[offset + 1];
      if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
        return {
          height: buf.readUInt16BE(offset + 5),
          width: buf.readUInt16BE(offset + 7),
        };
      }
      if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
        offset += 2;
      } else {
        const segLen = buf.readUInt16BE(offset + 2);
        if (segLen < 2) break;
        offset += 2 + segLen;
      }
    }
  }
  return { width: 0, height: 0 };
}

// Seçilen gönderinin 4K "viewer_image" orijinal fotoğraflarını (çoklu albüm ise en fazla 4 adet!) Chrome ile yakala
async function resolveFullHdPhotoUrls(post, chromeBin) {
  const initialList = Array.isArray(post.photoUrls) && post.photoUrls.length > 0
    ? post.photoUrls.slice(0, maxAlbumPhotos)
    : post.photoUrl
    ? [post.photoUrl]
    : [];

  if (post.isPreUpgradedHd || initialList.length === 0 || !chromeBin) {
    return initialList;
  }

  const assetMatch = (post.photoUrl || '').match(/\/(\d+_\d+)_\d+_n\./);
  const assetBase = assetMatch ? assetMatch[1] : null;
  const msgAnchor = post.message.replace(/\s+/g, ' ').trim().slice(0, 28);

  try {
    const { stdout: dom } = await execFileAsync(
      chromeBin,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-sandbox',
        '--disable-dev-shm-usage',
        '--blink-settings=imagesEnabled=false',
        '--virtual-time-budget=3800',
        '--dump-dom',
        post.pageUrl,
      ],
      { encoding: 'utf8', maxBuffer: 25 * 1024 * 1024, timeout: 15000 }
    );

    const scripts = [...dom.matchAll(/<script type="application\/json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    for (const sc of scripts) {
      const decoded = sc.replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
      const matchesTime = post.createdSec && sc.includes(`"creation_time":${post.createdSec}`);
      const matchesMsg = msgAnchor.length >= 15 && decoded.includes(msgAnchor);
      if (!matchesTime && !matchesMsg && !(assetBase && sc.includes(assetBase))) continue;

      // 1. Öncelik: 4096px 4K viewer_image dizisi (çoklu albüm kolajının tüm kareleri!)
      const viewerUris = [
        ...new Set(
          [...sc.matchAll(/"viewer_image"\s*:\s*\{[^}]*"uri"\s*:\s*"(https:\\\/\\\/scontent[^"]+)"/g)]
            .map((m) => {
              try {
                return JSON.parse(`"${m[1]}"`);
              } catch {
                return null;
              }
            })
            .filter(Boolean)
        ),
      ];
      if (viewerUris.length > 0) return viewerUris.slice(0, maxAlbumPhotos);

      // 2. Yedek: standart büyük scontent görselleri
      const uris = [
        ...new Set(
          [...sc.matchAll(/"uri"\s*:\s*"(https:\\\/\\\/scontent[^"]+)"/g)]
            .map((m) => {
              try {
                return JSON.parse(`"${m[1]}"`);
              } catch {
                return null;
              }
            })
            .filter(
              (u) =>
                u &&
                !u.includes('t39.30808-1') &&
                !u.includes('s40x40') &&
                !u.includes('p50x50') &&
                !u.includes('s261x260') &&
                !u.includes('p261x260') &&
                !u.includes('s526x395')
            )
        ),
      ];
      if (uris.length > 0) return uris.slice(0, maxAlbumPhotos);
    }
  } catch {
    // Mevcut URL listesiyle devam et
  }

  // 3. Yedek: Facebook zaman tünelinde alt sırada kalan albüm fotoğrafları için doğrudan fbid sayfasından ve varsa harici haber linkinden HD görsel çek
  if (chromeBin && initialList.some((u) => /p261x260|s261x260|p168x128|s350x|p350x/.test(u))) {
    const upgradedByFbid = [];
    for (const thumbUrl of initialList.slice(0, 4)) {
      const fbidMatch = thumbUrl.match(/\/\d+_(\d{10,22})_\d+_n\./);
      if (!fbidMatch) continue;
      try {
        const { stdout: pDom } = await execFileAsync(
          chromeBin,
          [
            '--headless=new',
            '--disable-gpu',
            '--no-sandbox',
            '--disable-dev-shm-usage',
            '--blink-settings=imagesEnabled=false',
            '--virtual-time-budget=2800',
            '--dump-dom',
            `https://www.facebook.com/photo/?fbid=${fbidMatch[1]}`,
          ],
          { encoding: 'utf8', maxBuffer: 15 * 1024 * 1024, timeout: 10000 }
        );
        const m =
          pDom.match(/"viewer_image"\s*:\s*\{[^}]*"uri"\s*:\s*"(https:\\\/\\\/scontent[^"]+)"/) ||
          pDom.match(/"image"\s*:\s*\{[^}]*"uri"\s*:\s*"(https:\\\/\\\/scontent[^"]+)"/);
        if (m) {
          const cleanUri = JSON.parse(`"${m[1]}"`);
          if (cleanUri && !/s40x40|p50x50|p261x260/.test(cleanUri)) upgradedByFbid.push(cleanUri);
        }
      } catch {}
    }
    if (upgradedByFbid.length > 0) return [...new Set(upgradedByFbid)].slice(0, maxAlbumPhotos);
  }

  // Harici haber linki varsa oradaki og:image yüksek çözünürlüklü fotoğrafı da aday listesine ekle
  const extUrls = [...String(post.message || '').matchAll(/https?:\/\/[^\s"'<>]+/gi)]
    .map((m) => m[0].replace(/[.,;:!?)]+$/, ''))
    .filter((u) => !/(?:facebook\.com|fb\.watch|fb\.me|instagram\.com)/i.test(u));
  if (extUrls.length > 0) {
    try {
      const er = await fetch(extUrls[0], {
        headers: { 'User-Agent': 'Mozilla/5.0 Chrome/126.0.0.0' },
        signal: AbortSignal.timeout(9000),
      });
      if (er.ok) {
        const ehtml = await er.text();
        const og =
          ehtml.match(/<meta[^>]+(?:property|name)=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
          ehtml.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']og:image["']/i)?.[1] ||
          '';
        if (og) {
          const resolvedOg = new URL(decodeHtmlEntities(og), extUrls[0]).toString();
          return [resolvedOg, ...initialList].slice(0, maxAlbumPhotos);
        }
      }
    } catch {}
  }

  // Edirne Valiliği paylaşımlarında Facebook albümü eski sıraya düşmüşse resmi edirne.gov.tr basın galerisinden tam boy fotoğrafları çek
  if (post.pageUrl.includes('evalilik22')) {
    try {
      const listRes = await fetch('https://www.edirne.gov.tr/haberler', {
        headers: { 'User-Agent': 'Mozilla/5.0 Chrome/126.0.0.0' },
        signal: AbortSignal.timeout(8000),
      });
      if (listRes.ok) {
        const listHtml = await listRes.text();
        const toSlugAscii = (s) =>
          s
            .replace(/ç/g, 'c')
            .replace(/ğ/g, 'g')
            .replace(/ı/g, 'i')
            .replace(/ö/g, 'o')
            .replace(/ş/g, 's')
            .replace(/ü/g, 'u');
        const words = [
          ...new Set(
            toSlugAscii(post.message.toLocaleLowerCase('tr-TR'))
              .replace(/[^a-z0-9\s]/g, ' ')
              .split(/\s+/)
              .filter((w) => w.length >= 5 && !['valimiz', 'ahmet', 'karakaya', 'birlikte', 'edirne'].includes(w))
          ),
        ];
        const hrefs = [
          ...new Set(
            [...listHtml.matchAll(/href="((?:https?:)?\/\/www\.edirne\.gov\.tr\/[a-z0-9-]{25,})"/gi)].map((m) =>
              m[1].startsWith('//') ? 'https:' + m[1] : m[1]
            )
          ),
        ];
        let bestHref = null;
        let bestScore = 0;
        for (const h of hrefs) {
          const score = words.filter((w) => h.includes(w)).length;
          if (score > bestScore) {
            bestScore = score;
            bestHref = h;
          }
        }
        if (bestHref && bestScore >= 2) {
          const detRes = await fetch(bestHref, {
            headers: { 'User-Agent': 'Mozilla/5.0 Chrome/126.0.0.0' },
            signal: AbortSignal.timeout(8000),
          });
          if (detRes.ok) {
            const detHtml = await detRes.text();
            const rawImgs = [
              ...new Set(
                [...detHtml.matchAll(/(?:href|src)="(\/kurumlar\/edirne\.gov\.tr\/basin_haberler\/[^"?]+\.(?:jpg|jpeg|png))"/gi)].map(
                  (m) => `https://www.edirne.gov.tr${m[1]}`
                )
              ),
            ];
            if (rawImgs.length > 0) return rawImgs.slice(0, maxAlbumPhotos);
          }
        }
      }
    } catch {}
  }

  return initialList;
}

function readJsonState(filePath, keyName) {
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return Array.isArray(raw[keyName]) ? raw[keyName] : [];
  } catch {
    return [];
  }
}

function preFilterPost(post, nowMs) {
  const text = post.message.trim();
  if (text.length < 30) return { ok: false, reason: 'too_short' };

  const low = text.toLocaleLowerCase('tr-TR');
  if (ROUTINE_NOISE_RE.test(low)) return { ok: false, reason: 'routine_obituary_or_greeting' };
  if (isCompetitorSelfPromoText(text, post.category)) return { ok: false, reason: 'competitor_media_self_promo' };

  const ageHours = (nowMs - post.timestamp) / 3600000;
  if (ageHours > maxAgeHours) return { ok: false, reason: 'older_than_window' };

  // Uzunköprü yanı sıra Edirne merkez ve tüm ilçelerin (Keşan, Havsa, İpsala, Meriç, Enez, Lalapaşa, Süloğlu) paylaşımları filtreyi geçer
  return { ok: true };
}

async function fetchImageInlinePart(photoUrl) {
  if (!photoUrl) return null;
  try {
    const res = await fetch(photoUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 Chrome/126.0.0.0' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const ct = (res.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
    if (!ct.startsWith('image/')) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 12000 || buf.length > 8 * 1024 * 1024) return null;
    return { mimeType: ct, buffer: buf, base64: buf.toString('base64') };
  } catch {
    return null;
  }
}

async function evaluateWithGemini(post, imageParts, recentSummaries) {
  if (geminiKeys.length === 0) {
    throw new Error('GEMINI_FB_API_KEY veya GEMINI_API_KEY tanımlı değil!');
  }

  const photos = Array.isArray(imageParts) ? imageParts.filter(Boolean) : imageParts ? [imageParts] : [];
  const nowStr = formatIstanbulDateTime(Date.now());
  const pubStr = formatIstanbulDateTime(post.timestamp);
  const ageHoursRounded = Math.max(0, Math.round((Date.now() - post.timestamp) / 3600000));

  const prompt = [
    'Sen Edirne ili ve tüm ilçelerine (Edirne Merkez, Uzunköprü, Keşan, Havsa, İpsala, Meriç, Enez, Lalapaşa, Süloğlu) yayın yapan bağımsız "Uzunköprü\'de Yaşam" Facebook sayfasının baş editörüsün.',
    `Aşağıdaki kurum/kuruluş/belediye/parti/yerel basın Facebook sayfasının paylaşımını${photos.length > 0 ? ` ve ekteki ${photos.length} adet görselin TAMAMINI tek tek` : ''} incele, SADECE geçerli bir JSON döndür.`,
    '',
    'ZAMAN BAĞLAMI:',
    `• ŞU ANKİ TÜRKİYE TARİHİ VE SAATİ: ${nowStr}`,
    `• GÖNDERİNİN PAYLAŞILMA ZAMANI: ${pubStr} (yaklaşık ${ageHoursRounded} saat önce)`,
    '',
    'EDİTORYAL KURALLAR:',
    '1. BÖLGE KAPSAMI VE ANA KONU DOĞRULUĞU (ÇOK ÖNEMLİ): Yayın kapsamımız tüm Edirne ili ve ilçeleridir (Edirne Merkez, Uzunköprü, Keşan, Havsa, İpsala, Meriç, Enez, Lalapaşa, Süloğlu). Edirne ili ve ilçelerinde gerçekleşen valilik/belediye çalışmaları, esnaf buluşmaları, resmi duyurular, üniversite/milli eğitim/UTSO etkinlikleri, ulaşım/altyapı haberleri, asayiş/gündem gelişmeleri ve yerel başarılar KESİNLİKLE paylaşılmalıdır ("shouldPublish": true). Ancak haberin ANA OLAYI ve ÖZNESİ Edirne ili dışındaki başka bir ildeyse (ör. Çanakkale, Tekirdağ, Bursa vb.) ve Edirne/Uzunköprü metinde yalnızca çevre hizmet bölgesi listesinde yan detay olarak geçiyorsa yayınlama ("shouldPublish": false, "skipReason": "other_province_main_subject"). Ayrıca vefat/başsağlığı ilanı, "hayırlı cumalar" tarzı boş tebrik ve ticari reklamlarda "shouldPublish": false yap.',
    '1b. RAKİP YEREL GAZETE / MEDYA REKLAMI KESİN YASAĞI (EN KRİTİK KURAL!): Biz "Uzunköprü\'de Yaşam" olarak kendi bağımsız yayın markamızız; ASLA başka bir yerel gazetenin, haber sitesinin veya medya sayfasının (Hür Gazete, Uzunköprü Hür Gazete, Uzunköprü Gazetesi, Adalet Gazetesi, Hudut Gazetesi, Gündem Saros, Edirne Gazetesi, Edirne\'nin Sesi, Edirne Postası, Edirne Medya, İlkhaber, Edirne Haber, Edirne Ahval, Batı Ekspres, Edirne Sonhaber vb.) bedava reklamını YAPMAYIZ!',
    '   - Eğer gönderinin konusu bir kişinin, oda/dernek başkanının, siyasetçinin veya kurumun başka bir GAZETEYİ / HABER MERKEZİNİ / GAZETE İMTİYAZ SAHİBİNİ ZİYARET ETMESİ ("gazetemizi ziyaret etti", "Hür Gazete\'yi ziyaret etti", gazete ofisinde tabela önünde hatıra fotoğrafı), gazetenin kendi kuruluş yıldönümü, canlı yayın/abonelik/ilan duyurusu veya "bizi takipte kalın" paylaşımıysa KESİNLİKLE YAYINLAMA -> "shouldPublish": false, "skipReason": "competitor_media_self_promo"!',
    '   - Gerçek kamu haberlerinde dahi "cardTitle", "cardSubtitle" veya "facebookPost" içinde ve hashtag\'lerde ASLA rakip gazete/haber sitesi adı ("Hür Gazete", "#HürGazete", "Edirne Gazetesi\'ne konuşan", "gazetemize yaptığı açıklamada" vb.) GEÇİRME!',
    '2. 5N1K VE TAM VERİ BARAJI (ÇOK KRİTİK — SAYFA KALİTESİNİ KORU): Gönderide KİMİN yaptığı/açıkladığı, KİME veya NEREDE yapıldığı ve NE olduğu somut olarak belli değilse; ortaya "çalışmaları anlatıldı", "süreçleri paylaşıldı", "bilgi verildi", "ziyaret gerçekleştirildi" gibi öznesi/muhatabı belirsiz, içi boş edilgen cümleler çıkacaksa KESİNLİKLE YAYINLAMA ("shouldPublish": false, "skipReason": "incomplete_5n1k_low_quality"). Eğer haber bir ücret tarifesi, zam/fiyat listesi, destek ödemesi, tarih/saat veya meclis kararı bildiriyorsa tüm önemli rakam ve kalemleri (ör. su m³ fiyatı, çöp ücreti, kira/hizmet bedelleri vb.) metinde AÇIKÇA ve EKSİKSİZ YAZ. Başlıkta "ücretler/detaylar belli oldu" denip kaynak metinde bu rakamlar yer almıyorsa KESİNLİKLE YAYINLAMA ("shouldPublish": false, "skipReason": "missing_promised_details_teaser").',
    '3. "DETAYLAR HABERİMİZDE / LİNKTE" KESİN YASAĞI (ÇOK ÖNEMLİ): Sayfamızda Facebook gönderilerine harici web sitesi linki EKLENMEMEKTEDİR; okuyucu tüm haberi doğrudan bizim gönderi metnimizin içinde okur! Bu nedenle "facebookPost" veya kart metinlerinde ASLA VE KESİNLİKLE "Detaylar haberimizde", "Gelişmeler haberimizde", "Ayrıntılar haberimizde", "Haberin detayı/devamı sitemizde", "Detaylar yorumlarda / linkte", "Detaylar için tıklayın" gibi olmayan bir dış habere yönlendiren ifadeler KULLANMA! Gönderi kendi içinde %100 tam, bağımsız ve doyurucu olmak zorundadır.',
    '4. ÖZEL MODÜL ÇAKIŞMA ENGELİ: Hava durumu, nöbetçi eczane, Uzunköprüspor sıradaki maç saati/hakem duyurusu, oynanan maç skoru veya puan durumu paylaşımlarında kesinlikle "shouldPublish": false ve "skipReason": "handled_by_dedicated_module" döndür! (Ancak Uzunköprüspor\'a esnaf desteği/kahvaltı ikramı, transfer, altyapı başarısı veya yönetim açıklaması gibi saha dışı kulüp gelişmeleri PAYLAŞILABİLİR!)',
    '5. MÜKERRER ENGELİ: Aşağıdaki SON PAYLAŞILAN GÖNDERİLER listesindeki herhangi bir konuyla aynı olayı anlatıyorsa "shouldPublish": false ve "skipReason": "duplicate" döndür.',
    '6. SİYASİ TARAFSIZLIK KURALI (KRİTİK): Kaynak bir siyasi parti veya siyasi aktörse ("category": "party" veya siyasi tartışma içeriyorsa):',
    '   - Kişisel hakaret, kanıtsız itham veya salt parti propagandası içeren paylaşımları "shouldPublish": false ile ele.',
    '   - Kamuoyunu ilgilendiren somut açıklamalarda KESİNLİKLE TARAF TUTMA, kendi yorumunu katma; "... İlçe Başkanlığı tarafından yapılan açıklamada ... ifadelerine yer verildi" şeklinde tamamen dengeli, tarafsız haber diliyle ve kaynağına açıkça atfederek aktar ("accent": "navy").',
    '7. ŞEHRİN VEFASI VE POZİTİF DİL: Siyasi olmayan yerel başarılar, öğrenci/sporcu ödülleri, Uzunköprüspor\'a veya ilçeye destek olan esnaf/kurum paylaşımlarında birleştirici, takdir edici, samimi bir şehir dili kullan ("accent": "green" veya "gold").',
    '8. GÖRELİ ZAMAN KONTROLÜ: Metindeki "yarın", "bugün", "bu akşam" gibi ifadeleri gönderinin atıldığı tarihe göre hesapla ve ŞU ANKİ TARİHE göre düzelt. Başlangıç saati geçmiş etkinlik duyurularını "shouldPublish": false ("stale_event") ile ele. "Uzunköprü" özel adını her zaman birleşik yaz.',
    '9. GÖRSEL SEÇİMİ VE ALBÜM FİLTRESİ ("visualMode" & "approvedPhotoIndices" — RAKİP BANNER/LOGO KALKANI!):',
    photos.length > 0
      ? `   - Ekte sırasıyla 0'dan ${photos.length - 1}'e kadar numaralanmış ${photos.length} adet aday görsel yer alıyor (Görsel #0, Görsel #1...):\n` +
        '   - HER GÖRSELİ TEK TEK KONTROL ET! Yerel gazeteler sık sık gerçek haber fotoğrafının arkasına 2. görsel olarak "HÜR GAZETEYİ TAKİPTE KALIN", "BİZİ TAKİP EDİN", gazete logosu, WhatsApp ihbar hattı veya kendi haber kartı şablonunu ekler!\n' +
        '   - Üzerinde başka bir gazetenin/haber sitesinin logosu, filigranı (watermark), ofis duvarındaki gazete tabelası ("HÜR GAZETE" vb.), "TAKİPTE KALIN / ABONE OLUN" reklam afişi veya rakip haber kartı çerçevesi bulunan HİÇBİR GÖRSELİ KESİNLİKLE ONAYLAMA!\n' +
        '   - SADECE tamamen temiz, logosuz/reklamsız gerçek olay/etkinlik/saha fotoğraflarının (veya belediye/valilik/üniversite/oda gibi resmi kurumların kendi resmi etkinlik afişlerinin) 0-tabanlı indekslerini "approvedPhotoIndices" dizisine yaz (örneğin 1. fotoğraf temiz haber fotoğrafı ama 2. fotoğraf "Hür Gazeteyi Takipte Kalın" banner\'ı ise SADECE [0] döndür!).\n' +
        '   - En az 1 temiz görsel varsa "visualMode": "original_photo" seç; EĞER görsellerin tamamında rakip gazete logosu/tabelası/afişi varsa veya hiçbiri temiz değilse "approvedPhotoIndices": [] ve "visualMode": "custom_card" seç!'
      : '   - Bu gönderide kullanılabilir fotoğraf bulunmadığı için kesinlikle "approvedPhotoIndices": [] ve "visualMode": "custom_card" seç.',
    '10. KART METİNLERİ (Hem kart hem hikaye için her zaman doldur):',
    '   - "cardTag": Kısa üst etiket ("DUYURU", "EĞİTİM", "BELEDİYE", "GÜNDEM", "SPOR", "ŞEHRİN VEFASI" vb., en fazla 2 kelime).',
    '   - "cardTitle": 3-8 kelimelik sade, vurucu, somut başlık (satır bölmek için \\n kullan, en fazla 3 satır, TÜMÜ BÜYÜK HARF YAPMA).',
    '   - "cardSubtitle": Eksiksiz, yüklemi tam, somut bilgi veren tek bir Türkçe cümle (5-12 kelime).',
    '   - "accent": "navy" | "red" | "green" | "gold".',
    '   - "facebookPost": 2 kısa paragraflık, 5N1K bilgileri eksiksiz %100 özgün, akıcı Türkçe paylaşım metni + en altta haberin geçtiği ilçeye uygun 4-5 yerel etiket (#UzunköprüdeYaşam #Edirne #Uzunköprü #Keşan #Havsa #İpsala vb. — #UzunköprüdeYaşam etiketini harf hatasız yaz, ASLA rakip gazete etiketi ekleme!).',
    '',
    'SON PAYLAŞILAN GÖNDERİLER:',
    recentSummaries.length > 0 ? recentSummaries.map((s, i) => `${i + 1}. ${s}`).join('\n') : '(Yok)',
    '',
    'ADAY FACEBOOK GÖNDERİSİ:',
    `Kaynak Sayfa: ${post.pageName} (Kategori: ${post.category})`,
    `Paylaşım Zamanı: ${pubStr}`,
    `Gönderi Metni:\n${post.fullContent || post.message.slice(0, 3500)}`,
    '',
    'İSTENEN JSON FORMATI:',
    '{"shouldPublish":true,"skipReason":"","visualMode":"custom_card","approvedPhotoIndices":[0],"visualReason":"","cardTag":"DUYURU","cardTitle":"Satır 1\\nSatır 2","cardSubtitle":"Tam cümle alt başlık.","accent":"navy","facebookPost":"Paylaşım metni..."}',
  ].join('\n');

  const parts = [{ text: prompt }];
  photos.forEach((img, idx) => {
    parts.push({ text: `[Aday Görsel #${idx}]:` });
    parts.push({
      inlineData: {
        mimeType: img.mimeType,
        data: img.base64,
      },
    });
  });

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
                contents: [{ role: 'user', parts }],
                generationConfig: {
                  temperature: 0.25,
                  responseMimeType: 'application/json',
                },
              }),
              signal: AbortSignal.timeout(25000),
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

async function fetchCardPng(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`Kart üretilemedi: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

async function fbPostImage(imgBuffer, mimeType, { message, published }) {
  const ext = mimeType === 'image/png' ? 'png' : 'jpg';
  const form = new FormData();
  form.append('source', new Blob([imgBuffer], { type: mimeType }), `uzunkopru-${published ? 'post' : 'story'}.${ext}`);
  form.append('published', published ? 'true' : 'false');
  if (message) form.append('message', message);
  form.append('access_token', fbToken);

  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/photos`, {
    method: 'POST',
    body: form,
  });
  const data = await res.json();
  if (!res.ok || data.error) {
    throw new Error(`Facebook fotoğraf hatası: ${data?.error?.message || res.status}`);
  }
  return data;
}

async function fbPostMultiPhotoAlbum(photoItems, message) {
  const mediaFbIds = [];
  for (const item of photoItems) {
    const uploaded = await fbPostImage(item.buffer, item.mimeType, { published: false });
    if (uploaded?.id) mediaFbIds.push(uploaded.id);
  }
  if (mediaFbIds.length === 0) throw new Error('Çoklu fotoğraf yüklenemedi');

  const params = new URLSearchParams();
  params.append('message', message);
  params.append('access_token', fbToken);
  mediaFbIds.forEach((id, idx) => {
    params.append(`attached_media[${idx}]`, JSON.stringify({ media_fbid: id }));
  });

  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/feed`, {
    method: 'POST',
    body: params,
  });
  const data = await res.json();
  if (!res.ok || data.error) {
    throw new Error(`Facebook çoklu fotoğraf albüm hatası: ${data?.error?.message || res.status}`);
  }
  return data;
}

async function fbPublishStory(pngBuffer) {
  const uploaded = await fbPostImage(pngBuffer, 'image/png', { published: false });
  await sleep(2500);
  const publishOnce = async () => {
    const params = new URLSearchParams({ photo_id: uploaded.id, access_token: fbToken });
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
  if (!attempt.ok) throw new Error(`Facebook hikaye hatası: ${attempt.data?.error?.message || attempt.status}`);
  return { photoId: uploaded.id, ...attempt.data };
}

async function main() {
  if (!dryRun && !targetQuery && !replacePostId) {
    await runDailyWatchdog({ dryRun });
  }
  const nowMs = Date.now();
  const chromeBin = findChromeBinary();
  console.log(`Facebook kaynak taraması başlıyor (${MONITORED_PAGES.length} sayfa | Chrome: ${chromeBin ? 'Aktif' : 'Yok'})...`);

  if (!dryRun && replacePostId && pageId && fbToken) {
    for (const delId of new Set([replacePostId, `${pageId}_${replacePostId}`])) {
      try {
        const delRes = await fetch(
          `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(delId)}?access_token=${encodeURIComponent(fbToken)}`,
          { method: 'DELETE' }
        );
        const delJson = await delRes.json().catch(() => ({}));
        if (delRes.ok && delJson.success !== false) {
          console.log(`🗑️ Eski gönderi kaldırıldı: ${delId}`);
        }
      } catch {}
    }
  }

  const stateItems = readJsonState(STATE_FILE, 'items');
  const rssItems = readJsonState(RSS_STATE_FILE, 'published');
  const seenKeys = new Set(stateItems.map((x) => x.key));

  const liveFbPosts = !dryRun && pageId && fbToken ? await fetchRecentPagePosts(pageId, fbToken, 20) : [];
  const recentSummaries = [
    ...stateItems
      .filter((x) => x.status === 'PUBLISHED')
      .slice(-20)
      .map((x) => `[${x.pageName}] ${x.cardTitle || x.snippet}`),
    ...rssItems
      .filter((x) => x.cardTitle && x.cardTitle !== 'SKIPPED')
      .slice(-15)
      .map((x) => `${x.title} / ${x.cardTitle}`),
    ...liveFbPosts.map((p) => (p.message || '').split('\n').slice(0, 2).join(' — ').trim()).filter(Boolean),
  ];

  // 1. Plugin destekli sayfaları paralel çek (~2.5 sn)
  const pluginPages = MONITORED_PAGES.filter((p) => p.method === 'plugin');
  const chromePages = MONITORED_PAGES.filter((p) => p.method === 'chrome');

  const pluginResults = await Promise.allSettled(pluginPages.map((p) => fetchViaPagePlugin(p)));
  const allPosts = [];
  const fallbackToChrome = [...chromePages];

  pluginResults.forEach((res, idx) => {
    const page = pluginPages[idx];
    if (res.status === 'fulfilled' && res.value.length > 0) {
      allPosts.push(...res.value);
    } else {
      fallbackToChrome.push(page);
    }
  });

  // 2. Chrome gerektiren kurumsal sayfaları sırayla hızlıca oku
  for (const page of fallbackToChrome) {
    const found = await fetchViaHeadlessChrome(page, chromeBin);
    allPosts.push(...found);
  }

  console.log(`Toplam çekilen ham gönderi: ${allPosts.length}`);

  // 3. Ön eleme + Adil Kurum Öncelikli Yuvarlak Masa (Round-Robin) Sıralaması
  // Tek bir gazete 6 paylaşım birden attığında diğer belediye/oda/valilik/üniversite sayfalarını tıkamasın!
  const scopeRank = { uzunkopru: 0, province: 1, regional: 2 };
  const catRank = (cat) => (cat === 'media' ? 1 : 0);

  const filteredCandidates = allPosts
    .filter((post) => {
      if (targetQuery) {
        const hay = `${post.pageName} ${post.message}`.toLocaleLowerCase('tr-TR');
        return hay.includes(targetQuery) && (nowMs - post.timestamp) / 3600000 <= maxAgeHours;
      }
      if (seenKeys.has(post.key)) return false;
      const check = preFilterPost(post, nowMs);
      if (!check.ok) return false;
      const fakeTitle = post.message.split('\n')[0].slice(0, 110);
      const dupRss = rssItems.some(
        (r) =>
          r.cardTitle !== 'SKIPPED' &&
          isSameNewsEvent(
            { title: fakeTitle, timestamp: post.timestamp },
            { title: r.cardTitle || r.title, timestamp: Date.parse(r.publishedAt || '') || 0 }
          )
      );
      if (dupRss) return false;
      return true;
    })
    .sort((a, b) => {
      const sr = (scopeRank[a.scope] ?? 2) - (scopeRank[b.scope] ?? 2);
      if (sr !== 0) return sr;
      const cr = catRank(a.category) - catRank(b.category);
      if (cr !== 0) return cr;
      return b.timestamp - a.timestamp;
    });

  // Her turda her sayfanın önce en yeni 1. gönderisi, sonra 2. gönderisi sıraya girsin
  const byPage = new Map();
  for (const p of filteredCandidates) {
    if (!byPage.has(p.pageName)) byPage.set(p.pageName, []);
    byPage.get(p.pageName).push(p);
  }
  const candidates = [];
  let addedInRound = true;
  while (addedInRound) {
    addedInRound = false;
    for (const queue of byPage.values()) {
      if (queue.length > 0) {
        candidates.push(queue.shift());
        addedInRound = true;
      }
    }
  }

  console.log(`Son ${maxAgeHours} saatteki yeni aday gönderi sayısı: ${candidates.length} (Bu tur hedefi: en fazla ${maxPostsPerRun} paylaşım)`);

  let stateDirty = false;
  const doPost = mode === 'both' || mode === 'post';
  const doStory = mode === 'both' || mode === 'story';
  const publishedInThisRun = [];

  const flushStateFile = () => {
    if (dryRun || !stateDirty) return;
    fs.mkdirSync('data', { recursive: true });
    fs.writeFileSync(
      STATE_FILE,
      JSON.stringify({ items: stateItems.slice(-300), lastUpdated: new Date().toISOString() }, null, 2) + '\n',
      'utf8'
    );
    if (process.env.GITHUB_OUTPUT) {
      fs.appendFileSync(process.env.GITHUB_OUTPUT, 'state_changed=true\n');
    }
  };

  for (const post of candidates) {
    if (publishedInThisRun.length >= maxPostsPerRun) break;

    const fakeTitle = post.message.split('\n')[0].slice(0, 110);
    if (
      publishedInThisRun.some((w) =>
        isSameNewsEvent(
          { title: fakeTitle, timestamp: post.timestamp },
          { title: w.cardTitle || w.rawTitle, timestamp: w.timestamp }
        )
      )
    ) {
      if (!dryRun) {
        stateItems.push({
          key: post.key,
          pageName: post.pageName,
          status: 'SKIPPED',
          skipReason: 'duplicate_in_same_run',
          snippet: post.message.replace(/\s+/g, ' ').slice(0, 100),
          checkedAt: new Date().toISOString(),
        });
        stateDirty = true;
      }
      continue;
    }

    const extArticle = await fetchExternalArticleFromMessage(post.message);
    const strippedMsg = post.message
      .replace(/https?:\/\/\S+/gi, '')
      .replace(/haberin\s+detay[ıi]\s*:?/gi, '')
      .replace(/detaylar\s+(?:linkte|yorumda|haberimizde)\s*:?/gi, '')
      .trim();

    if (!extArticle && strippedMsg.length < 160 && /https?:\/\/|haberin\s+detay|detaylar\s+linkte|tıklay/i.test(post.message)) {
      console.log(`⏭️ Harici linkli yarım başlık (tam haber metni çekilemedi) atlandı: [${post.pageName}] ${strippedMsg.slice(0, 80)}`);
      if (!dryRun) {
        stateItems.push({
          key: post.key,
          pageName: post.pageName,
          status: 'SKIPPED',
          skipReason: 'external_link_unreachable_stub',
          snippet: post.message.replace(/\s+/g, ' ').slice(0, 100),
          checkedAt: new Date().toISOString(),
        });
        stateDirty = true;
      }
      continue;
    }

    post.fullContent = extArticle
      ? `${strippedMsg}\n\n[Harici Haber Bağlantısındaki Tam Metin]:\n${extArticle}`.slice(0, 3800)
      : post.message.slice(0, 3200);

    // Harici makale gövdesinde rakip gazete ziyareti / kendi reklamı ortaya çıktıysa Gemini'ye dahi göndermeden kesin ele!
    if (isCompetitorSelfPromoText(post.fullContent, post.category)) {
      console.log(`⏭️ Rakip gazete/medya öz-tanıtım içeriği engellendi: [${post.pageName}] ${strippedMsg.slice(0, 80)}`);
      if (!dryRun) {
        stateItems.push({
          key: post.key,
          pageName: post.pageName,
          status: 'SKIPPED',
          skipReason: 'competitor_media_self_promo',
          snippet: post.message.replace(/\s+/g, ' ').slice(0, 100),
          checkedAt: new Date().toISOString(),
        });
        stateDirty = true;
      }
      continue;
    }

    // TÜM aday fotoğrafları Gemini incelemesinden ÖNCE çöz ve indir ki 2./3. karedeki "BİZİ TAKİPTE KALIN" rakip gazete afişleri asla gözden kaçmasın!
    const candidateUrls = await resolveFullHdPhotoUrls(post, chromeBin);
    const maxInspectCount = post.category === 'media' ? 4 : Math.min(maxAlbumPhotos, 6);
    const downloadedCandidates = (
      await Promise.all(candidateUrls.slice(0, maxInspectCount).map((u) => fetchImageInlinePart(u)))
    ).filter(Boolean);

    const hiResCandidates = downloadedCandidates.filter((img) => {
      const dims = getImageDimensions(img.buffer);
      img.width = dims.width;
      img.height = dims.height;
      return Math.max(dims.width, dims.height) >= 480 && Math.min(dims.width, dims.height) >= 330;
    });
    const inspectPhotos =
      hiResCandidates.length > 0 ? hiResCandidates : downloadedCandidates.slice(0, 1);

    console.log(
      `Gemini inceliyor: [${post.pageName}] ${strippedMsg.replace(/\s+/g, ' ').slice(0, 80)}... (Tam Metin: ${post.fullContent.length} kr | Görsel: ${inspectPhotos.length} adet)`
    );

    let ai;
    try {
      ai = await evaluateWithGemini(post, inspectPhotos, targetQuery ? [] : recentSummaries);
      await sleep(1200);
    } catch (err) {
      console.warn(`Gemini geçici uyarısı (${err.message}), sonraki aday denenecek.`);
      continue;
    }

    if (!ai.shouldPublish) {
      console.log(`⏭️ Atlandı (${ai.skipReason || 'uygun değil'}): [${post.pageName}]`);
      if (!dryRun) {
        stateItems.push({
          key: post.key,
          pageName: post.pageName,
          status: 'SKIPPED',
          skipReason: ai.skipReason || 'not_relevant',
          snippet: post.message.replace(/\s+/g, ' ').slice(0, 100),
          checkedAt: new Date().toISOString(),
        });
        stateDirty = true;
      }
      continue;
    }

    // Üretilen başlık veya metinde hala rakip gazete ziyareti/reklamı varsa kesin olarak durdur!
    const combinedGenerated = `${ai.cardTitle || ''}\n${ai.cardSubtitle || ''}\n${ai.facebookPost || ''}`;
    if (isCompetitorSelfPromoText(combinedGenerated, post.category)) {
      console.log(`🛑 Üretilen metinde rakip gazete tanıtımı tespit edildi ve engellendi: [${post.pageName}] ${ai.cardTitle || ''}`);
      if (!dryRun) {
        stateItems.push({
          key: post.key,
          pageName: post.pageName,
          status: 'SKIPPED',
          skipReason: 'competitor_media_self_promo_postcheck',
          snippet: post.message.replace(/\s+/g, ' ').slice(0, 100),
          checkedAt: new Date().toISOString(),
        });
        stateDirty = true;
      }
      continue;
    }

    const cleanedPostText = sanitizeBrokenNewsPointers(ai.facebookPost || '');
    const bodyWithoutTags = cleanedPostText.replace(/#\S+/g, '').trim();
    if (bodyWithoutTags.length < 140) {
      console.log(`⏭️ Yetersiz/yarım gönderi metni (<140 kr) kalite kilidine takıldı: [${post.pageName}]`);
      if (!dryRun) {
        stateItems.push({
          key: post.key,
          pageName: post.pageName,
          status: 'SKIPPED',
          skipReason: 'too_short_after_sanitize',
          snippet: post.message.replace(/\s+/g, ' ').slice(0, 100),
          checkedAt: new Date().toISOString(),
        });
        stateDirty = true;
      }
      continue;
    }

    const edited = { ...ai, facebookPost: cleanedPostText };
    if (publishedInThisRun.length > 0 && !dryRun) {
      await sleep(4500);
    }

    // Sadece Gemini'nin "logosuz/reklamsız/rakip afişsiz" olarak onayladığı yüksek çözünürlüklü kareleri al!
    let approvedPhotos = [];
    if (edited.visualMode === 'original_photo' && hiResCandidates.length > 0) {
      if (Array.isArray(edited.approvedPhotoIndices)) {
        const cleanIdx = [
          ...new Set(
            edited.approvedPhotoIndices
              .map((n) => Number(n))
              .filter((n) => Number.isInteger(n) && n >= 0 && n < hiResCandidates.length)
          ),
        ];
        approvedPhotos = cleanIdx.map((idx) => hiResCandidates[idx]);
      } else {
        // Gemini indeks dizisi döndürmediyse medya sayfalarında arka slayttaki "Bizi Takip Edin" banner riskine karşı yalnızca ilk kareyi al
        approvedPhotos = post.category === 'media' ? hiResCandidates.slice(0, 1) : hiResCandidates;
      }
    }

    // Eğer medya sayfasının karelerinin hiçbirine onay çıkmadıysa otomatik olarak kendi temiz 1080x1080 kurumsal kartımıza geç!
    const useOriginalPhoto = edited.visualMode === 'original_photo' && approvedPhotos.length > 0;
    console.log(`=== YAKALANAN YENİ FACEBOOK HABERİ (#${publishedInThisRun.length + 1}) ===`);
    console.log(`Kaynak      : ${post.pageName}`);
    console.log(
      `Görsel Modu : ${
        useOriginalPhoto ? `ORİJİNAL FOTOĞRAF (${approvedPhotos.length}/${hiResCandidates.length} onaylı kare)` : '1080x1080 KURUMSAL KART'
      } (${edited.visualReason || '-'})`
    );
    console.log(`Kart Başlık : ${(edited.cardTitle || '').replace(/\n/g, ' / ')}`);
    console.log(`Metin       :\n${edited.facebookPost}`);

    try {
      if (doPost) {
        if (useOriginalPhoto) {
          const validPhotos = approvedPhotos;

          if (validPhotos.length >= 2) {
            console.log(`📸 Çoklu yüksek çözünürlüklü albüm hazır: ${validPhotos.length} adet onaylı fotoğraf kolaj olarak paylaşılacak.`);
            if (dryRun) {
              console.log('[DRY RUN] Çoklu fotoğraf albüm gönderisi atlandı.');
            } else {
              const albumRes = await fbPostMultiPhotoAlbum(validPhotos, edited.facebookPost);
              console.log('✅ Çoklu fotoğraflı Facebook gönderisi yayınlandı:', albumRes.id);
            }
          } else if (validPhotos.length === 1) {
            if (dryRun) {
              console.log('[DRY RUN] Tekli orijinal fotoğraf gönderisi atlandı.');
            } else {
              const postRes = await fbPostImage(validPhotos[0].buffer, validPhotos[0].mimeType, {
                message: edited.facebookPost,
                published: true,
              });
              console.log('✅ Orijinal fotoğraflı Facebook gönderisi yayınlandı:', postRes.post_id || postRes.id);
            }
          } else {
            console.log('⚠️ Görsel küçük önizleme boyutunda olduğu için sayfa kalitesi adına 1080x1080 kurumsal kart üretiliyor.');
            const cardBuf = await renderNewsCardBuffer({
              title: edited.cardTitle || 'Uzunköprü Gündem',
              subtitle: edited.cardSubtitle || '',
              tag: edited.cardTag || '',
              accent: edited.accent || 'navy',
              type: 'post',
            });
            if (dryRun) {
              console.log('[DRY RUN] Facebook kart gönderisi atlandı.');
            } else {
              const postRes = await fbPostImage(cardBuf, 'image/png', {
                message: edited.facebookPost,
                published: true,
              });
              console.log('✅ Facebook kart gönderisi yayınlandı:', postRes.post_id || postRes.id);
            }
          }
        } else {
          const postBuffer = await renderNewsCardBuffer({
            title: edited.cardTitle || 'Uzunköprü Gündem',
            subtitle: edited.cardSubtitle || '',
            tag: edited.cardTag || '',
            accent: edited.accent || 'navy',
            type: 'post',
          });
          console.log(`Kurumsal 1080x1080 kart hazır: ${postBuffer.length} bytes`);
          if (dryRun) {
            console.log('[DRY RUN] Facebook gönderisi atlandı.');
          } else {
            const postRes = await fbPostImage(postBuffer, 'image/png', {
              message: edited.facebookPost,
              published: true,
            });
            console.log('✅ Facebook gönderisi yayınlandı:', postRes.post_id || postRes.id);
          }
        }
      }

      if (doStory) {
        const storyPng = await renderNewsCardBuffer({
          title: edited.cardTitle || 'Uzunköprü Gündem',
          subtitle: edited.cardSubtitle || '',
          tag: edited.cardTag || '',
          accent: edited.accent || 'navy',
          type: 'story',
        });
        console.log(`Hikaye kartı hazır: ${storyPng.length} bytes`);
        if (dryRun) {
          console.log('[DRY RUN] Facebook hikayesi atlandı.');
        } else {
          const storyRes = await fbPublishStory(storyPng);
          console.log('✅ Facebook hikayesi yayınlandı:', JSON.stringify(storyRes));
        }
      }

      const cleanCardTitle = (edited.cardTitle || '').replace(/\n/g, ' ');
      publishedInThisRun.push({
        pageName: post.pageName,
        cardTitle: cleanCardTitle,
        rawTitle: fakeTitle,
        timestamp: post.timestamp,
      });
      recentSummaries.push(`[${post.pageName}] ${cleanCardTitle}`);

      if (!dryRun) {
        stateItems.push({
          key: post.key,
          pageName: post.pageName,
          status: 'PUBLISHED',
          visualMode: useOriginalPhoto ? 'original_photo' : 'custom_card',
          cardTitle: cleanCardTitle,
          snippet: post.message.replace(/\s+/g, ' ').slice(0, 120),
          checkedAt: new Date().toISOString(),
        });
        stateDirty = true;
        flushStateFile();
      }
    } catch (pubErr) {
      console.error(`⚠️ Paylaşım sırasında hata (${post.pageName}): ${pubErr.message}`);
    }
  }

  flushStateFile();
  console.log(`✅ Tur tamamlandı. Bu turda yayınlanan toplam Facebook haberi: ${publishedInThisRun.length}`);
}

main().catch((err) => {
  console.error('❌ Hata:', err.message);
  process.exit(1);
});
