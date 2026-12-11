import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { dedupeNewsItems, isSameNewsEvent, isClickbaitTitle, isSocialNoiseSource } from '../api/_lib/newsDedupe.js';
import { renderNewsCardBuffer } from '../api/_lib/newsCard.js';
import { fetchRecentPagePosts, runDailyWatchdog } from './daily-tasks.mjs';

const execFileAsync = promisify(execFile);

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

const GRAPH_VERSION = 'v22.0';
const STATE_FILE = 'data/published-news.json';
const FB_PAGES_STATE_FILE = 'data/published-fb-pages.json';
const GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash-lite'];

const TR_MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const TR_DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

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
  {
    name: 'Uzunköprü Atatürk OSB',
    url: 'https://www.uzataosb.org.tr/tr/osb-paylasimlari/',
    isGoogle: false,
    type: 'uzataosb_html',
    alwaysLocal: true,
  },
  { name: 'Uzunköprü Hür Gazete', url: 'https://uzunkopruhurgazete.com/feed/', isGoogle: false },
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
  /hava durumu|saatlik hava|namaz vakit|imsakiye|nöbetçi eczane|günlük burç|haftalık burç|altın fiyat|döviz kuru|sayısal loto|şans topu|süper loto|uzunköprüspor.*puan durumu|vefat ve başsağlığı|vefat ilanı|vefat etti/i;

// Rakip yerel gazete ve haber sitelerinin kendi ofis ziyaretlerini, takip/abonelik duyurularını ve marka etiketlerini engelleyen kalkan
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

function isCompetitorSelfPromoText(text = '') {
  const low = String(text || '').toLocaleLowerCase('tr-TR');
  if (COMPETITOR_SELF_PROMO_RE.test(low)) return true;
  if (
    /\b(?:gazetemizi|gazetemize|haber\s+merkezimizi|imtiyaz\s+sahibimiz|yazı\s+işleri\s+müdürümüz)\b/i.test(low) &&
    /\b(?:ziyaret|tebrik|kutla|hatıra\s+fotoğrafı|teşekkür)\b/i.test(low)
  ) {
    return true;
  }
  return false;
}

const EDIRNE_REGION_RE =
  /uzunköprü|edirne|keşan|ipsala|havsa|meriç|enez|lalapaşa|süloğlu|karaağaç|kapıkule|pazarkule|hamzabeyli|saros|erikli|trakya üniversitesi|selimiye/;

// Başlığı doğrudan başka bir ille başlayan ve başlığında Edirne/ilçeleri hiç geçmeyen il-dışı ajans haberlerini ele
const OTHER_PROVINCE_TITLE_RE =
  /^(çanakkale|tekirdağ|kırklareli|bursa|balıkesir|istanbul|ankara|izmir|kocaeli|sakarya|yalova|bolu|manisa|aydın|antalya|adana|konya|samsun|trabzon|erzurum|gaziantep|diyarbakır)['’]?(de|da|den|dan|nin|nın|ye|ya|li|lı)\b/i;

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

const BROKEN_POINTER_SENTENCE_RE =
  /[^.!?\n]*\b(?:detaylar|ayrıntılar|gelişmeler|haberin\s+(?:detayı|detayları|devamı|tamamı)|yazının\s+devamı|tüm\s+detaylar)[^.!?\n]*\b(?:haberimizde|sitemizde|internet\s+sitemizde|web\s+sitemizde|linkte|bağlantıda|yorumda|yorumlarda|yorumlardaki|profilde|hikayede|tıklayın|tıklayınız)\b[^.!?\n]*[.!?]?/gi;

function sanitizePostHashtags(text = '') {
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

function readState() {
  try {
    const s = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    return { published: Array.isArray(s.published) ? s.published : [], lastUpdated: s.lastUpdated || null };
  } catch {
    return { published: [], lastUpdated: null };
  }
}

function parseFlexibleDateMs(raw = '') {
  if (!raw) return NaN;
  let s = String(raw).split(',')[0].trim();
  const trMap = {
    ocak: 'January',
    şubat: 'February',
    subat: 'February',
    mart: 'March',
    nisan: 'April',
    mayıs: 'May',
    mayis: 'May',
    haziran: 'June',
    temmuz: 'July',
    ağustos: 'August',
    agustos: 'August',
    eylül: 'September',
    eylul: 'September',
    ekim: 'October',
    kasım: 'November',
    kasim: 'November',
    aralık: 'December',
    aralik: 'December',
  };
  s = s.replace(/[A-Za-zÇĞİÖŞÜçğıöşü]+/g, (w) => trMap[w.toLocaleLowerCase('tr-TR')] || w);
  const ms = Date.parse(s);
  return Number.isNaN(ms) ? Date.parse(raw) : ms;
}

function parseUzataOsbHtml(html, feed) {
  const items = [];
  const blocks = String(html).split(/<div\s+class=["']item["']\s*>/i).slice(1);
  for (const rawBlock of blocks) {
    const block = rawBlock.split(/<footer/i)[0];
    const h3Match = block.match(/<h3[^>]*>[\s\S]*?<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
    if (!h3Match) continue;
    let link = '';
    try {
      link = new URL(decodeEntities(h3Match[1]), 'https://www.uzataosb.org.tr').toString();
    } catch {
      continue;
    }
    const title = decodeEntities(h3Match[2]);
    if (!title || !link) continue;

    const desc = decodeEntities(
      block.match(/<p[^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i)?.[1] ||
        block.match(/<p[^>]*>([\s\S]*?)<\/p>/i)?.[1] ||
        ''
    );
    const dateRaw = decodeEntities(block.match(/<div\s+class=["']date["'][^>]*>([\s\S]*?)<\/div>/i)?.[1] || '');
    const ts = parseFlexibleDateMs(dateRaw);
    if (Number.isNaN(ts)) continue;
    const ageHours = (Date.now() - ts) / 3600000;
    if (ageHours > 48) continue;

    const thumbRel = block.match(/data-src=["']([^"']+)["']/i)?.[1] || '';
    let rssImg = '';
    if (thumbRel && !/uzunkopru-osb_png|logo|icon/i.test(thumbRel)) {
      const hdRel = thumbRel.replace(/\.\d+x\d+\.(jpe?g|png|webp)$/i, '.0x960.$1');
      try {
        rssImg = new URL(hdRel, 'https://www.uzataosb.org.tr').toString();
      } catch {}
    }

    items.push({
      title,
      link,
      source: feed.name,
      isGoogle: false,
      alwaysLocal: true,
      pubDateRaw: dateRaw,
      timestamp: ts,
      body: desc.slice(0, 3200),
      rssImg,
    });
  }
  return items;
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
    const rssImg =
      block.match(/<enclosure[^>]+url=["']([^"']+)["']/i)?.[1] ||
      block.match(/<media:content[^>]+url=["']([^"']+)["']/i)?.[1] ||
      block.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1] ||
      '';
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
    if (isCompetitorSelfPromoText(`${title}\n${desc}`)) continue;
    if (OTHER_PROVINCE_TITLE_RE.test(titleLow) && !EDIRNE_REGION_RE.test(titleLow)) continue;
    if (!EDIRNE_REGION_RE.test(titleLow) && !EDIRNE_REGION_RE.test(descLow)) continue;
    if (feed.isGoogle && !EDIRNE_REGION_RE.test(titleLow)) continue;
    if (feed.isGoogle && (isClickbaitTitle(title) || isSocialNoiseSource(source))) continue;

    const ts = pubDate ? Date.parse(pubDate) : Date.now();
    const ageHours = (Date.now() - (Number.isNaN(ts) ? Date.now() : ts)) / 3600000;
    if (ageHours > 48) continue;

    items.push({
      title,
      link,
      source,
      isGoogle: feed.isGoogle,
      pubDateRaw: pubDate || '',
      timestamp: Number.isNaN(ts) ? Date.now() : ts,
      body: desc.slice(0, 3200),
      rssImg: rssImg ? decodeEntities(rssImg) : '',
    });
  }
  return items;
}

function getImageDimensions(buf, mimeType) {
  try {
    if (mimeType === 'image/png' && buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50) {
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    }
    if (mimeType === 'image/jpeg' && buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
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

async function convertWebpToJpeg(buf) {
  const stamp = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const tmpIn = path.join(os.tmpdir(), `uzk_in_${stamp}.webp`);
  const tmpOut = path.join(os.tmpdir(), `uzk_out_${stamp}.jpg`);
  const tmpHtml = path.join(os.tmpdir(), `uzk_cv_${stamp}.html`);
  try {
    fs.writeFileSync(tmpIn, buf);

    const cliAttempts = [
      ['php', ['-r', '$i=@imagecreatefromwebp($argv[1]);if(!$i)exit(1);imagejpeg($i,$argv[2],93);', tmpIn, tmpOut]],
      ['python3', ['-c', "from PIL import Image;import sys;Image.open(sys.argv[1]).convert('RGB').save(sys.argv[2],'JPEG',quality=93)", tmpIn, tmpOut]],
      ['ffmpeg', ['-y', '-i', tmpIn, '-q:v', '2', tmpOut]],
      ['dwebp', [tmpIn, '-o', tmpOut]],
    ];
    for (const [cmd, args] of cliAttempts) {
      try {
        await execFileAsync(cmd, args, { timeout: 6000 });
        if (fs.existsSync(tmpOut) && fs.statSync(tmpOut).size > 5000) {
          return fs.readFileSync(tmpOut);
        }
      } catch {}
    }

    const chromeBin = findChromeBinary();
    if (chromeBin) {
      const b64 = buf.toString('base64');
      const html = `<!doctype html><html><body><img id="im" src="data:image/webp;base64,${b64}"><script>
        (async () => {
          const im = document.getElementById('im');
          if (!im.complete) await new Promise((r) => { im.onload = r; im.onerror = r; });
          if (im.naturalWidth > 0) {
            const c = document.createElement('canvas');
            c.width = im.naturalWidth;
            c.height = im.naturalHeight;
            c.getContext('2d').drawImage(im, 0, 0);
            document.body.textContent = 'UZK_JPG:' + c.toDataURL('image/jpeg', 0.93) + ':END_JPG';
          }
        })();
      </script></body></html>`;
      fs.writeFileSync(tmpHtml, html, 'utf8');
      const { stdout: dom } = await execFileAsync(
        chromeBin,
        [
          '--headless=new',
          '--disable-gpu',
          '--no-sandbox',
          '--disable-dev-shm-usage',
          '--virtual-time-budget=1800',
          '--dump-dom',
          pathToFileURL(tmpHtml).href,
        ],
        { timeout: 10000, maxBuffer: 16 * 1024 * 1024 }
      );
      const m = dom.match(/UZK_JPG:data:image\/jpeg;base64,([A-Za-z0-9+/=]+):END_JPG/);
      if (m) return Buffer.from(m[1], 'base64');
    }
    return null;
  } catch {
    return null;
  } finally {
    try { fs.unlinkSync(tmpIn); } catch {}
    try { fs.unlinkSync(tmpOut); } catch {}
    try { fs.unlinkSync(tmpHtml); } catch {}
  }
}

async function normalizePhotoBuffer(buf, mimeType) {
  // Facebook Graph API /photos yalnızca JPEG/PNG kabul eder; WebP gelirse yüksek kaliteli JPEG'e dönüştür
  if (mimeType === 'image/jpeg' || mimeType === 'image/png') {
    const dims = getImageDimensions(buf, mimeType);
    return { buffer: buf, mimeType, ...dims };
  }
  if (mimeType === 'image/webp' || mimeType.includes('webp') || (buf.length > 16 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP')) {
    const jpgBuf = await convertWebpToJpeg(buf);
    if (!jpgBuf) return null;
    const dims = getImageDimensions(jpgBuf, 'image/jpeg');
    return { buffer: jpgBuf, mimeType: 'image/jpeg', ...dims };
  }
  return null;
}

async function fetchPhotoPart(photoUrl, pageOriginUrl) {
  if (!photoUrl) return null;
  try {
    const resolvedUrl = new URL(photoUrl, pageOriginUrl || undefined).toString();
    if (!resolvedUrl.startsWith('https://') && !resolvedUrl.startsWith('http://')) return null;
    if (/logo|avatar|favicon|default|placeholder|icon|uzunkopru-osb_png/i.test(resolvedUrl)) return null;

    const res = await fetch(resolvedUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const rawCt = (res.headers.get('content-type') || 'image/jpeg').split(';')[0].trim().toLowerCase();
    if (!rawCt.startsWith('image/')) return null;
    const rawBuf = Buffer.from(await res.arrayBuffer());
    if (rawBuf.length < 18000 || rawBuf.length > 8 * 1024 * 1024) return null;

    const norm = await normalizePhotoBuffer(rawBuf, rawCt);
    if (!norm || norm.width < 600 || norm.height < 340) return null;

    return {
      buffer: norm.buffer,
      mimeType: norm.mimeType,
      width: norm.width,
      height: norm.height,
      base64: norm.buffer.toString('base64'),
    };
  } catch {
    return null;
  }
}

async function fetchArticleDetails(item) {
  // Doğrudan haber sitelerinde ASLA 220 karakterlik RSS özetinde durma; her zaman tam haber metnini ve og:image fotoğrafını çek!
  if (item.isGoogle) {
    return { text: item.body || '', imagePart: null };
  }

  let fullText = item.body || '';
  let photoUrl = item.rssImg || '';

  try {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), 8000);
    const r = await fetch(item.link, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0' },
    });
    clearTimeout(t);

    if (r.ok) {
      const rawHtml = await r.text();
      let jsonLdBody = '';
      let jsonLdImg = '';
      const ldRe = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
      let ldm;
      while ((ldm = ldRe.exec(rawHtml)) !== null) {
        try {
          const parsed = JSON.parse(ldm[1].trim());
          const nodes = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.['@graph']) ? parsed['@graph'] : [parsed];
          for (const node of nodes) {
            if (!node || typeof node !== 'object') continue;
            if (typeof node.articleBody === 'string') {
              const cleanLd = decodeEntities(node.articleBody);
              if (cleanLd.length > jsonLdBody.length) jsonLdBody = cleanLd;
            }
            if (!jsonLdImg && node.image) {
              const imgVal = Array.isArray(node.image) ? node.image[0] : node.image;
              const imgUrl = typeof imgVal === 'string' ? imgVal : imgVal?.url || '';
              if (imgUrl) jsonLdImg = decodeEntities(imgUrl);
            }
          }
        } catch {}
      }

      const galleryImg =
        rawHtml.match(/<a[^>]+href=["']([^"']+\.(?:jpe?g|png|webp))["'][^>]+data-gallery-item-image/i)?.[1] ||
        rawHtml.match(/<a[^>]+data-gallery-item-image[^>]+href=["']([^"']+\.(?:jpe?g|png|webp))["']/i)?.[1] ||
        '';

      const ogImg =
        galleryImg ||
        rawHtml.match(/<meta[^>]+(?:property|name)=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
        rawHtml.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']og:image["']/i)?.[1] ||
        rawHtml.match(/<meta[^>]+(?:property|name)=["']twitter:image(?::src)?["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
        jsonLdImg ||
        '';
      if (ogImg && !/uzunkopru-osb_png/i.test(ogImg)) photoUrl = decodeEntities(ogImg);

      let cleanHtml = rawHtml
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<(?:nav|header|footer|aside)[\s\S]*?<\/(?:nav|header|footer|aside)>/gi, ' ');
      const otherSectionIdx = cleanHtml.indexOf('Diğer Duyurular');
      if (otherSectionIdx > 0) {
        cleanHtml = cleanHtml.slice(0, otherSectionIdx);
      }

      const ps = [];
      const pRe = /<p[^>]*>([\s\S]*?)<\/p>/gi;
      let pm;
      while ((pm = pRe.exec(cleanHtml)) !== null) {
        const text = decodeEntities(pm[1]);
        if (
          text.length >= 45 &&
          !/çerez|cookie|abone ol|tüm hakları|reklam|yasal uyarı|izinsiz kullanılamaz/i.test(text)
        ) {
          ps.push(text);
        }
        if (ps.join(' ').length > 3400) break;
      }

      const bestExtracted = [ps.join('\n').trim(), jsonLdBody.trim()].sort((a, b) => b.length - a.length)[0] || '';
      if (bestExtracted.length > fullText.length) {
        fullText = bestExtracted.slice(0, 3600);
      }
    }
  } catch {
    // Sayfa çekilemezse mevcut RSS metni ile devam et
  }

  const candidatePhotoUrls = [...new Set([item.rssImg, photoUrl].filter(Boolean))];
  const fetchedPhotos = (await Promise.all(candidatePhotoUrls.map((u) => fetchPhotoPart(u, item.link)))).filter(Boolean);
  fetchedPhotos.sort((a, b) => b.width * b.height - a.width * a.height || b.buffer.length - a.buffer.length);
  const imagePart = fetchedPhotos[0] || null;
  return { text: fullText, imagePart };
}

async function callGeminiEditor(item, articleText, imagePart, recentTitles) {
  if (geminiKeys.length === 0) {
    throw new Error('GEMINI_API_KEY GitHub Secret tanımlı değil!');
  }

  const nowStr = formatIstanbulDateTime(Date.now());
  const pubStr = item.timestamp ? formatIstanbulDateTime(item.timestamp) : 'Bilinmiyor';
  const ageHoursRounded = Math.max(0, Math.round((Date.now() - (item.timestamp || Date.now())) / 3600000));

  const prompt = [
    'Sen Edirne ili ve ilçelerine (Uzunköprü, Edirne Merkez, Keşan, İpsala, Havsa, Meriç, Enez, Lalapaşa, Süloğlu) yayın yapan yüksek standartlı "Uzunköprü\'de Yaşam" Facebook sayfasının sorumlu yazı işleri müdürüsün.',
    'Aşağıdaki aday haberi (ve varsa ekteki haber fotoğrafını) titizlikle incele, SADECE geçerli bir JSON objesi döndür.',
    '',
    'ZAMAN BAĞLAMI:',
    `• ŞU ANKİ TÜRKİYE TARİHİ VE SAATİ: ${nowStr}`,
    `• HABERİN KAYNAKTA YAYINLANMA TARİHİ: ${pubStr} (~${ageHoursRounded} saat önce)`,
    '',
    'KESİN EDİTORYAL KALİTE KURALLARI:',
    '1. ANA KONU VE BÖLGE DOĞRULUĞU (ÇOK ÖNEMLİ): Haberin ANA OLAYI ve ÖZNESİ doğrudan Edirne ilinde veya ilçelerinde (Uzunköprü, Edirne Merkez, Keşan, İpsala, Havsa, Meriç, Enez, Lalapaşa, Süloğlu) geçmelidir! Eğer haberin asıl konusu BAŞKA BİR İLDEYSE (örneğin "Çanakkale\'de ambulans helikopter...", "Tekirdağ\'da...", "Bursa\'da...") ve Edirne/Uzunköprü metinde sadece hizmet verilen çevre ilçeler listesinde yan detay olarak geçiyorsa KESİNLİKLE YAYINLAMA -> "shouldPublish": false, "skipReason": "other_province_main_subject".',
    '1b. RAKİP YEREL GAZETE / MEDYA REKLAMI KESİN YASAĞI (ÇOK KRİTİK!): Biz "Uzunköprü\'de Yaşam" olarak kendi bağımsız yayın markamızız. Başka bir yerel gazetenin, haber sitesinin veya medya kuruluşunun (Hür Gazete, Uzunköprü Gazetesi, Adalet Gazetesi, Hudut Gazetesi, Gündem Saros, Edirne Gazetesi, Edirne\'nin Sesi, Edirne Postası, Edirne Haber, Edirne Ahval, Batı Ekspres, Edirne Sonhaber vb.) ofisine yapılan ziyaretleri ("gazetemizi ziyaret etti", "Hür Gazete\'ye ziyaret"), gazete yönetimiyle çekilen hatıra fotoğraflarını, gazete yıldönümü/abonelik/yayın/reklam duyurularını KESİNLİKLE YAYINLAMA -> "shouldPublish": false, "skipReason": "competitor_media_self_promo"! Gerçek kamu haberlerinde dahi metin içinde veya hashtag\'lerde ASLA kaynak/rakip gazete adı ("Hür Gazete", "#HürGazete", "Hudut Gazetesi\'ne konuşan", "gazetemize yaptığı açıklamada" vb.) GEÇİRME!',
    '2. 5N1K VE TAM VERİ BARAJI (ÇOK KRİTİK — SAYFA KALİTESİNİ KORU): Haberde KİMİN yaptığı veya açıkladığı (kişi/kurum adı ve unvanı), KİME/NEREDE yapıldığı, NE olduğu ve somut olgular/rakamlar NET DEĞİLSE; metin "çalışmaları anlatıldı", "süreçleri paylaşıldı", "bilgi verildi", "değerlendirmelerde bulunuldu" gibi öznesi veya muhatabı belirsiz, içi boş, saçma edilgen cümlelerden ibaret kalacaksa KESİNLİKLE YAYINLAMA -> "shouldPublish": false, "skipReason": "incomplete_5n1k_low_quality". Haberde ücret tarifesi, fiyat/zam listesi, ceza/destek tutarı, tarih/saat gibi somut rakamlar varsa tamamını gönderi metnine AÇIKÇA YAZ; başlıkta vaat edilen rakamlar/detaylar metinde yoksa yayınlama ("missing_promised_details").',
    '2b. "DETAYLAR HABERİMİZDE / LİNKTE" KESİN YASAĞI: Sayfamızda Facebook gönderilerine dış web sitesi linki EKLENMEMEKTEDİR; okuyucu tüm haberi doğrudan gönderi metnimizin içinde okur! Metinde ASLA "Detaylar haberimizde", "Gelişmeler haberimizde", "Ayrıntılar haberimizde", "Haberin devamı sitemizde / linkte / yorumlarda", "Detaylar için tıklayın" gibi olmayan bir habere yönlendiren cümleler KULLANMA!',
    '3. ÖZEL MODÜL VE TEKRAR ENGELİ:',
    '   - Uzunköprüspor sıradaki maç saati, oynanan maç skoru veya puan durumu haberlerini ("handled_by_sport_cards") ve hava durumu/nöbetçi eczane/vefat-taziye/reklam içeriklerini ele ("shouldPublish": false).',
    '   - SON PAYLAŞILAN BAŞLIKLAR VE GÖNDERİLER listesindeki herhangi bir konuyla aynı olayı anlatıyorsa "shouldPublish": false, "skipReason": "duplicate" yap.',
    '   - Zamanı geçmiş etkinlik ön duyurularını ("stale_event") ele.',
    '4. GÖRELİ ZAMAN VE DOĞRULUK: Haberdeki "yarın", "bugün", "dün" ifadelerini ŞU ANKİ TARİHE göre düzelt. Haberde geçmeyen hiçbir bilgiyi UYDURMA. Siyasi haberlerde tarafsız haber dili kullan.',
    '5. GÖRSEL SEÇİMİ ("visualMode" — ÖNCELİK GERÇEK VE LOGOSUZ HABER FOTOĞRAFINDA):',
    imagePart
      ? '   - Ekte haberin orijinal fotoğrafı yer alıyor. Fotoğrafı dikkatle incele:\n   - EĞER görsel olayı doğrudan gösteren net, gerçek bir haber fotoğrafıysa (helikopter, araç, saha çalışması, tören, ziyaret, operasyon, bina, proje fotoğrafı vb.) VEYA resmi bir üniversite/belediye/kurum etkinlik-panel afişiyse ve üzerinde başka bir yerel gazetenin logosu, ofis duvarındaki gazete tabelası ("HÜR GAZETE" vb.), "TAKİPTE KALIN" reklam şeridi veya haber kartı çerçevesi YOKSA kesinlikle "visualMode": "original_photo" seç (okuyucu haberin gerçek görselini görsün!).\n   - EĞER fotoğrafın üzerinde veya arka planında başka bir gazetenin/haber sitesinin logosu, duvar tabelası, "bizi takipte kalın" afişi, filigranı varsa veya görsel çok bulanık/alakasız bir stok logosuysa KESİNLİKLE "visualMode": "custom_card" seç!'
      : '   - Kullanılabilir haber fotoğrafı bulunmadığı için "visualMode": "custom_card" seç.',
    '6. METİN VE KART ALANLARI:',
    '   - "cardTitle": 3-8 kelimelik vurucu, somut başlık (satır bölmek için \\n kullan, en fazla 3 satır, TÜMÜ BÜYÜK HARF YAPMA, "anlatıldı/paylaşıldı" gibi zayıf başlıklar yerine somut olayı yaz).',
    '   - "cardSubtitle": Eksiksiz, yüklemi tam, somut bilgi veren tek bir Türkçe cümle (5-12 kelime).',
    '   - "accent": "red" (asayiş/kaza/operasyon) | "navy" (resmi kurum/belediye/valilik) | "green" (spor/yatırım/müjde) | "gold" (kültür/tarih/tarım/etkinlik).',
    '   - "facebookPost": 2 paragraflık, 5N1K kurallarına tam uyan (kim, nerede, ne açıkladı/yaptı, hangi somut veriler paylaşıldı) %100 özgün, akıcı Türkçe haber metni + en altta doğru yazılmış 4-5 yerel etiket (#UzunköprüdeYaşam #Uzunköprü #Edirne vb. — DİKKAT: #UzunköprüdeYaşam etiketini harf hatasız yaz!).',
    '',
    'SON PAYLAŞILAN BAŞLIKLAR VE GÖNDERİLER:',
    recentTitles.length > 0 ? recentTitles.map((t, i) => `${i + 1}. ${t}`).join('\n') : '(Henüz yok)',
    '',
    'ADAY HABER:',
    `Kaynak: ${item.source}`,
    `Yayın Tarihi: ${pubStr}`,
    `Başlık: ${item.title}`,
    `Tam Metin:\n${articleText}`,
    '',
    'İSTENEN JSON FORMATI:',
    '{"shouldPublish":true,"skipReason":"","visualMode":"original_photo","visualReason":"","cardTitle":"Satır 1\\nSatır 2","cardSubtitle":"Somut tam Türkçe cümle.","accent":"navy","facebookPost":"5N1K eksiksiz özgün haber metni..."}',
  ].join('\n');

  const parts = [{ text: prompt }];
  if (imagePart) {
    parts.push({
      inlineData: {
        mimeType: imagePart.mimeType,
        data: imagePart.base64,
      },
    });
  }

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

async function fetchPng(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Haber kartı üretilemedi: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

async function fbPostPhoto(imgBuffer, mimeType, { message, published }) {
  const ext = mimeType === 'image/jpeg' ? 'jpg' : 'png';
  const form = new FormData();
  form.append('source', new Blob([imgBuffer], { type: mimeType }), published ? `haber-post.${ext}` : `haber-story.${ext}`);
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
  const uploaded = await fbPostPhoto(pngBuffer, 'image/png', { published: false });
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

async function main() {
  await runDailyWatchdog({ dryRun });
  const state = readState();
  let fbPagePublished = [];
  try {
    const fbRaw = JSON.parse(fs.readFileSync(FB_PAGES_STATE_FILE, 'utf8'));
    fbPagePublished = (fbRaw.items || []).filter((x) => x.status === 'PUBLISHED');
  } catch {}

  const liveFbPosts = !dryRun && pageId && fbToken ? await fetchRecentPagePosts(pageId, fbToken, 15) : [];
  const fbRecentSummaries = liveFbPosts
    .map((p) => (p.message || '').split('\n').slice(0, 2).join(' — ').trim())
    .filter(Boolean);
  const recentTitles = [
    ...state.published.slice(-25).map((p) => `${p.title} / ${p.cardTitle || ''}`),
    ...fbPagePublished.slice(-15).map((p) => `[${p.pageName}] ${p.cardTitle || p.snippet || ''}`),
    ...fbRecentSummaries,
  ];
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
      const bodyText = await r.text();
      return feed.type === 'uzataosb_html' ? parseUzataOsbHtml(bodyText, feed) : parseRssItems(bodyText, feed);
    })
  );

  const rawCandidates = feedResults
    .filter((x) => x.status === 'fulfilled')
    .flatMap((x) => x.value);

  // Doğrudan tam metinli ve fotoğraflı yerel Edirne gazeteleri her zaman Google News tek-satır özetlerinden önceliklidir
  const candidates = dedupeNewsItems(rawCandidates).sort((a, b) => {
    if (a.isGoogle !== b.isGoogle) return a.isGoogle ? 1 : -1;
      const aUzk = a.alwaysLocal || a.title.toLocaleLowerCase('tr-TR').includes('uzunköprü') ? 0 : 1;
    const bUzk = b.alwaysLocal || b.title.toLocaleLowerCase('tr-TR').includes('uzunköprü') ? 0 : 1;
    if (aUzk !== bUzk) return aUzk - bUzk;
    return b.timestamp - a.timestamp;
  });

  console.log(`Toplam taranan: ${rawCandidates.length} -> Tekil Edirne & İlçeleri olayı: ${candidates.length}`);

  let selected = null;
  let selectedImg = null;
  let edited = null;
  let skippedAdded = false;

  for (const item of candidates.slice(0, 10)) {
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

    const { text: articleText, imagePart } = await fetchArticleDetails(item);

    if (isCompetitorSelfPromoText(`${item.title}\n${articleText}`)) {
      console.log(`⏭️ Rakip gazete/medya öz-tanıtım içeriği engellendi: [${item.source}] ${item.title}`);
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

    // 5N1K Ön-Barajı: Sadece tek cümlelik başlık tekrarından ibaret olan (gövde metni < 260 karakter) sığ içerikleri eliyoruz
    const minBodyLen = item.alwaysLocal ? 150 : 260;
    const minStrippedLen = item.alwaysLocal ? 110 : 180;
    const strippedBody = articleText.replace(item.title, '').trim();
    if (articleText.length < minBodyLen || strippedBody.length < minStrippedLen) {
      console.log(`Yetersiz haber detayı (<260 kr, 5N1K eksik) nedeniyle atlandı: [${item.source}] ${item.title}`);
      continue;
    }

    console.log(
      `Gemini inceliyor: [${item.source}] ${item.title} (Metin: ${articleText.length} kr | Fotoğraf: ${
        imagePart ? `${imagePart.width}x${imagePart.height}` : 'Yok'
      })`
    );
    let ai;
    try {
      ai = await callGeminiEditor(item, articleText, imagePart, recentTitles);
    } catch (err) {
      console.warn(`Gemini geçici hatası, sonraki aday denenecek (${err.message})`);
      continue;
    }

    if (!ai.shouldPublish || isCompetitorSelfPromoText(`${ai.cardTitle || ''}\n${ai.facebookPost || ''}`)) {
      console.log(`Gemini kalite/rakip reklam filtresi eledi (${ai.skipReason || 'competitor_promo'}): ${item.title}`);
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
    selectedImg = imagePart;
    edited = ai;
    edited.facebookPost = sanitizePostHashtags(edited.facebookPost);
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
    console.log('Kalite ve 5N1K barajını geçen yeni haber bulunamadı.');
    return;
  }

  const useOriginalPhoto = Boolean(selectedImg && edited.visualMode === 'original_photo');

  console.log('=== GEMINI ÜRETTİĞİ HABER ===');
  console.log('Görsel Modu :', useOriginalPhoto ? `ORİJİNAL FOTOĞRAF (${selectedImg.width}x${selectedImg.height})` : 'KURUMSAL KART');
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
    if (useOriginalPhoto) {
      console.log(`Orijinal haber fotoğrafı kullanılıyor: ${selectedImg.buffer.length} bytes (${selectedImg.mimeType})`);
      if (dryRun) {
        console.log('[DRY RUN] Orijinal fotoğraflı Facebook haber gönderisi atlandı.');
      } else {
        const postRes = await fbPostPhoto(selectedImg.buffer, selectedImg.mimeType, {
          message: edited.facebookPost,
          published: true,
        });
        console.log('✅ Orijinal fotoğraflı haber gönderisi yayınlandı:', postRes.post_id || postRes.id);
      }
    } else {
      const postPng = await renderNewsCardBuffer({
        title: edited.cardTitle,
        subtitle: edited.cardSubtitle || '',
        accent: edited.accent || 'red',
        type: 'post',
      });
      console.log(`Haber gönderi kartı hazır: ${postPng.length} bytes`);
      if (dryRun) {
        console.log('[DRY RUN] Facebook haber gönderisi atlandı.');
      } else {
        const postRes = await fbPostPhoto(postPng, 'image/png', { message: edited.facebookPost, published: true });
        console.log('✅ Haber gönderisi yayınlandı:', postRes.post_id || postRes.id);
      }
    }
  }

  if (doStory) {
    const storyPng = await renderNewsCardBuffer({
      title: edited.cardTitle,
      subtitle: edited.cardSubtitle || '',
      accent: edited.accent || 'red',
      type: 'story',
    });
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
      visualMode: useOriginalPhoto ? 'original_photo' : 'custom_card',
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
