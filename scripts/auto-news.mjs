// Uzunköprü'de Yaşam — Birleşik Akıllı Haber & Kurum Sayfası Otomasyonu (Saatlik)
// 1) 8 RSS/Web kaynağı + 25 Facebook sayfasını tek havuzda tarar ve olay bazlı tekilleştirir
// 2) Rakip medya fotoğraflarını yasaklar; resmi kurum fotoğraflarında SHA-1 tekrarı & konu uyumu denetler
// 3) "Görsele muhtaç" içerikleri (fotoğraf yoksa) eler; 3 katmanlı ücretsiz AI zinciri kullanır (Gemini -> OpenRouter -> Groq)

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { dedupeNewsItems, isSameNewsEvent, isClickbaitTitle, isSocialNoiseSource } from '../api/_lib/newsDedupe.js';
import { renderNewsCardBuffer } from '../api/_lib/newsCard.js';
import { fetchRecentPagePosts, runDailyWatchdog } from './daily-tasks.mjs';
import { reportAutomationIssue, resolveAutomationIssue, verifyFacebookTokenHealth } from '../api/_lib/alertIssue.js';

const execFileAsync = promisify(execFile);

const GRAPH_VERSION = 'v22.0';
const STATE_FILE = 'data/published-news.json';
const LEGACY_FB_STATE_FILE = 'data/published-fb-pages.json';

const GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-3.5-flash-lite'];
const OPENROUTER_VISION_MODELS = ['nvidia/nemotron-3.5-super-vl:free', 'google/gemma-4-31b-it:free'];
const OPENROUTER_TEXT_MODELS = ['google/gemma-4-31b-it:free', 'google/gemma-4-26b-a4b-it:free', 'openrouter/free'];
const GROQ_MODELS = ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b'];

const TR_MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const TR_DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

const pageId = process.env.FB_PAGE_ID;
const fbToken = process.env.FB_PAGE_ACCESS_TOKEN;
const geminiKeys = [
  ...(process.env.GEMINI_API_KEY || '').split(','),
  ...(process.env.GEMINI_FB_API_KEY || '').split(','),
]
  .map((k) => k.trim())
  .filter((k, idx, arr) => Boolean(k) && arr.indexOf(k) === idx);
const openRouterKey = String(process.env.OPENROUTER_API_KEY || '').trim();
const groqKey = String(process.env.GROQ_API_KEY || '').trim();

const dryRun = process.env.DRY_RUN === 'true';
const maxAgeHours = Math.max(1, Number(process.env.MAX_AGE_HOURS || 24));
const rawMaxPosts = Number(process.env.MAX_POSTS_PER_RUN ?? 0);
const maxPostsPerRun = Number.isFinite(rawMaxPosts) && rawMaxPosts > 0 ? rawMaxPosts : Infinity;
const maxAlbumPhotos = 6;
const targetQuery = (process.env.TARGET_QUERY || '').trim().toLocaleLowerCase('tr-TR');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const RSS_FEEDS = [
  {
    name: 'Uzunköprü Atatürk OSB',
    url: 'https://www.uzataosb.org.tr/tr/osb-paylasimlari/',
    isGoogle: false,
    type: 'uzataosb_html',
    scope: 'uzunkopru',
    category: 'institution',
    isMediaSource: false,
  },
  { name: 'Uzunköprü Hür Gazete', url: 'https://uzunkopruhurgazete.com/feed/', isGoogle: false, scope: 'uzunkopru', category: 'media', isMediaSource: true, timeoutMs: 3500 },
  { name: 'Hudut Gazetesi', url: 'https://www.hudutgazetesi.com/rss', isGoogle: false, scope: 'regional', category: 'media', isMediaSource: true },
  { name: 'Edirne Haber', url: 'https://www.edirnehaber.org/rss', isGoogle: false, scope: 'regional', category: 'media', isMediaSource: true },
  { name: 'Edirne Ahval', url: 'https://www.edirneahval.com/rss', isGoogle: false, scope: 'regional', category: 'media', isMediaSource: true },
  { name: 'Batı Ekspres', url: 'https://www.batiekspres.com/rss', isGoogle: false, scope: 'regional', category: 'media', isMediaSource: true },
  { name: 'Edirne Sonhaber', url: 'https://www.edirnesonhaber.com/rss', isGoogle: false, scope: 'regional', category: 'media', isMediaSource: true },
  {
    name: 'Google Haberler',
    url: 'https://news.google.com/rss/search?q=Uzunk%C3%B6pr%C3%BC+OR+%22TREDA%C5%9E+Uzunk%C3%B6pr%C3%BC%22+when:1d&hl=tr&gl=TR&ceid=TR:tr',
    isGoogle: true,
    scope: 'uzunkopru',
    category: 'media',
    isMediaSource: true,
  },
];

const MONITORED_PAGES = [
  // Uzunköprü Resmi Kurum, Oda, Eğitim ve Spor
  { name: 'Uzunköprü Belediyesi', url: 'https://www.facebook.com/uzunkoprubel', category: 'municipality', scope: 'uzunkopru', method: 'chrome' },
  { name: 'Ediz Martin (Uzunköprü Belediye Başkanı)', url: 'https://www.facebook.com/ediz.martin.9', category: 'mayor', scope: 'uzunkopru', method: 'plugin' },
  { name: 'Uzunköprü İlçe Milli Eğitim Müdürlüğü', url: 'https://www.facebook.com/profile.php?id=100093362911248', category: 'education', scope: 'uzunkopru', method: 'chrome' },
  { name: 'Uzunköprü Uygulamalı Bilimler Yüksekokulu', url: 'https://www.facebook.com/uubyobvs', category: 'education', scope: 'uzunkopru', method: 'plugin' },
  { name: 'Uzunköprü Ticaret ve Sanayi Odası (UTSO)', url: 'https://www.facebook.com/UTSO22', category: 'chamber', scope: 'uzunkopru', method: 'plugin' },
  { name: 'Uzunköprü Ziraat Odası', url: 'https://www.facebook.com/UzunkopruZiraatOdasi', category: 'chamber', scope: 'uzunkopru', method: 'plugin' },
  { name: 'Uzunköprüspor Kulübü 1970', url: 'https://www.facebook.com/profile.php?id=61550648086680', category: 'sport', scope: 'uzunkopru', method: 'plugin' },
  { name: 'Uzunköprüspor Futbol Akademisi 1970', url: 'https://www.facebook.com/22UZKOP22', category: 'sport', scope: 'uzunkopru', method: 'plugin' },
  { name: 'Hür Gazete', url: 'https://www.facebook.com/UzunkopruHurGazete', category: 'media', scope: 'uzunkopru', method: 'plugin' },
  { name: 'Uzunköprü Gazetesi', url: 'https://www.facebook.com/profile.php?id=61581123808995', category: 'media', scope: 'uzunkopru', method: 'plugin' },

  // Siyasi Parti / Teşkilatlar (Kesin Tarafsızlık)
  { name: 'CHP Uzunköprü İlçe Başkanlığı', url: 'https://www.facebook.com/ChpUzunkopru', category: 'party', scope: 'uzunkopru', method: 'plugin' },
  { name: 'İYİ Parti Uzunköprü İlçe Başkanlığı', url: 'https://www.facebook.com/iyipartiuzunkopru22', category: 'party', scope: 'uzunkopru', method: 'plugin' },
  { name: 'Uzunköprü Ülkü Ocağı', url: 'https://www.facebook.com/UzunkopruUlkuOcagi', category: 'party', scope: 'uzunkopru', method: 'plugin' },
  { name: 'Anahtar Parti Edirne İl Başkanlığı', url: 'https://www.facebook.com/profile.php?id=61574275223635', category: 'party', scope: 'regional', method: 'plugin' },

  // Edirne İl Geneli Kurumlar
  { name: 'Edirne Valiliği', url: 'https://www.facebook.com/evalilik22', category: 'institution', scope: 'province', method: 'plugin' },
  { name: 'Trakya Üniversitesi', url: 'https://www.facebook.com/trakyauniversitesirektorlugu', category: 'education', scope: 'province', method: 'plugin' },
  { name: 'T.C. Edirne Belediye Başkanlığı', url: 'https://www.facebook.com/edirnebelediyebaskanligi', category: 'municipality', scope: 'regional', method: 'plugin' },
  { name: 'Edirne SYDV', url: 'https://www.facebook.com/edirne.sydv', category: 'institution', scope: 'province', method: 'plugin' },
  { name: 'Edirne Aile ve Sosyal Hizmetler İl Müdürlüğü', url: 'https://www.facebook.com/EdirneAileveSosyalHizmetler', category: 'institution', scope: 'province', method: 'plugin' },
  { name: 'Edirne İl Tarım ve Orman Müdürlüğü', url: 'https://www.facebook.com/edirnetarimorman', category: 'institution', scope: 'province', method: 'plugin' },

  // Komşu İlçe Belediyeleri ve Edirne Yerel Basını
  { name: 'Keşan Belediyesi', url: 'https://www.facebook.com/kesanbeltr', category: 'municipality', scope: 'regional', method: 'chrome' },
  { name: 'Havsa Belediyesi', url: 'https://www.facebook.com/havsabelediyesi22', category: 'municipality', scope: 'regional', method: 'chrome' },
  { name: 'Edirne Gazetesi', url: 'https://www.facebook.com/edirnegazetem', category: 'media', scope: 'regional', method: 'plugin' },
  { name: 'İlkhaber Gazetesi', url: 'https://www.facebook.com/ilkhabergazetesi.com.tr', category: 'media', scope: 'regional', method: 'plugin' },
  { name: "Edirne'nin Sesi", url: 'https://www.facebook.com/edirneninsesi22', category: 'media', scope: 'regional', method: 'plugin' },
  { name: 'Edirne Medya', url: 'https://www.facebook.com/edirnemedyatv', category: 'media', scope: 'regional', method: 'plugin' },
  { name: 'Edirne Postası', url: 'https://www.facebook.com/edirnepostasi.net', category: 'media', scope: 'regional', method: 'plugin' },
];

const BLOCKED_RE =
  /hava\s+durumu|saatlik\s+hava|namaz\s+vakit|imsakiye|nöbetçi\s+eczaneler?\b|günlük\s+burç|haftalık\s+burç|altın\s+fiyat|döviz\s+kuru|sayısal\s+loto|şans\s+topu|süper\s+loto|uzunköprüspor.*puan\s+durumu|vefat\s+ve\s+başsağlığı|vefat\s+ilanı|vefat\s+etti|cenazesi\s+.*toprağa\s+veril|hayırlı\s+cumalar|cumamız\s+mübarek|uzunköprü\s+belediyesi['’]?(?:nde|nden)?\s+bu\s+hafta|belediyemizde\s+bu\s+hafta|haftalık\s+(?:çalışma|faaliyet)\s+rapor/i;

// Görsele muhtaç içerik ifadeleri (fotoğraf yoksa asla düz Haber Kartı ile basılmayacak!)
const VISUAL_DEPENDENT_RE =
  /dün\s+geceden\s+kareler|geceden\s+kareler|etkinlikten\s+kareler|sergiden\s+kareler|törenden\s+kareler|kareler\s+paylaşıldı|işte\s+o\s+(?:anlar|kareler|görüntüler)|renkli\s+görüntüler(?:e\s+sahne)?|objektiflere\s+(?:böyle\s+)?yansıdı|fotoğraf\s+galerisi|görüntüleri\s+dikkat\s+çekti/i;

const EDIRNE_REGION_RE =
  /uzunköprü|edirne|keşan|ipsala|havsa|meriç|enez|lalapaşa|süloğlu|karaağaç|kapıkule|pazarkule|hamzabeyli|saros|erikli|trakya üniversitesi|selimiye/;

const OTHER_PROVINCE_TITLE_RE =
  /^(çanakkale|tekirdağ|kırklareli|bursa|balıkesir|istanbul|ankara|izmir|kocaeli|sakarya|yalova|bolu|manisa|aydın|antalya|adana|konya|samsun|trabzon|erzurum|gaziantep|diyarbakır)['’]?(de|da|den|dan|nin|nın|ye|ya|li|lı)\b/i;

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

const BROKEN_POINTER_SENTENCE_RE =
  /[^.!?\n]*\b(?:detaylar|ayrıntılar|gelişmeler|haberin\s+(?:detayı|detayları|devamı|tamamı)|yazının\s+devamı|tüm\s+detaylar)[^.!?\n]*\b(?:haberimizde|sitemizde|internet\s+sitemizde|web\s+sitemizde|linkte|bağlantıda|yorumda|yorumlarda|yorumlardaki|profilde|hikayede|tıklayın|tıklayınız)\b[^.!?\n]*[.!?]?/gi;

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

const PARTISAN_SLOGAN_HASHTAG_RE =
  /#(?:durmakyok|yoladevam|herşeyçokgüzelolacak|herseycokguzelolacak|üreticikazanacak|ureticikazanacak|halkınumudu|halkinumudu|halkınyanında|halkinyaninda|yeniparti|chpuzunköprü|chpuzunkopru|akpartiuzunköprü|akpartiuzunkopru|mhpuzunköprü|mhpuzunkopru|iyipartiuzunköprü|iyipartiuzunkopru|anahtarparti|teşekkürler|tesekkurler|istifa|müjde|mujde|oyunuzatalibiz|birliktebaşaracağız|birliktebasaracagiz)\b/gi;

const NON_NEUTRAL_FIRST_PERSON_RE =
  /\b(?:partimiz(?:in|e|i|de|den)?|teşkilatımız(?:ın|a|ı|da|dan)?|belediyemiz(?:in|e|i|de|den)?|yönetimimiz(?:in|e|i|de|den)?|başkanımız(?:ın|a|ı)?|milletvekilimiz(?:in|e|i)?|ilçe\s+başkanımız|il\s+başkanımız|katılım\s+sağladık|ziyaret\s+ettik|destek\s+vereceğiz|hesabını\s+soracağız|oyunuza\s+talibiz|durmak\s+yok\s+yola\s+devam)\b/i;

const NON_NEUTRAL_LOADED_WORD_RE =
  /\b(?:ihanet|hain(?:lik)?|alçak(?:ça)?|fiyasko|skandal(?:a|ı|lar|ları)?|beceriksiz(?:lik)?|algı\s+operasyonu|şov\s+peşinde|zillet|talan|vurdumduymaz(?:lık)?|çapsız)\b/i;

function stripQuotedSpeech(text = '') {
  return String(text || '')
    .replace(/“[^”]{2,400}”/g, ' ')
    .replace(/"[^"\n]{2,400}"/g, ' ');
}

function hasNonNeutralNarratorLeak(text = '') {
  const unquoted = stripQuotedSpeech(text);
  return NON_NEUTRAL_FIRST_PERSON_RE.test(unquoted) || NON_NEUTRAL_LOADED_WORD_RE.test(unquoted);
}

function neutralizeGeneratedText(text = '') {
  return String(text || '')
    .replace(/(^|[^"“])\bSayın\s+(?=[A-ZÇĞİÖŞÜ])/g, '$1')
    .replace(PARTISAN_SLOGAN_HASHTAG_RE, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function sanitizePostText(text = '') {
  return String(text)
    .replace(BROKEN_POINTER_SENTENCE_RE, '')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(COMPETITOR_HASHTAG_RE, '')
    .replace(PARTISAN_SLOGAN_HASHTAG_RE, '')
    .replace(COMPETITOR_ATTRIBUTION_PHRASE_RE, 'açıklamalarda bulunan')
    .replace(/\bgazetemize\s+yaptığı\s+açıklamada\b/gi, 'yaptığı açıklamada')
    .replace(/\bgazetemize\s+konuşan\b/gi, 'konuşan')
    .replace(/#UzunköprüydeYaşam/gi, '#UzunköprüdeYaşam')
    .replace(/#UzunkoprudeYasam/gi, '#UzunköprüdeYaşam')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function decodeEntities(str = '') {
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

function sha1Hex(input) {
  return crypto.createHash('sha1').update(input).digest('hex');
}

function normalizePhotoUrlKey(rawUrl = '') {
  try {
    const u = new URL(rawUrl);
    // Facebook scontent CDN dosya kimliğini çıkar (token yenilense bile aynı resmi tanır)
    const fbAsset = u.pathname.match(/\/(\d+_\d+_\d+_[no]\.[a-z0-9]+)$/i);
    if (fbAsset) return `fb:${fbAsset[1].toLowerCase()}`;
    return `${u.origin}${u.pathname}`.toLowerCase();
  } catch {
    return String(rawUrl || '').split('?')[0].toLowerCase();
  }
}

function makeFbPostKey(pageUrl, message) {
  const normMsg = String(message || '')
    .toLocaleLowerCase('tr-TR')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
  return sha1Hex(`${pageUrl}|${normMsg}`).slice(0, 16);
}

function readUnifiedState() {
  let state = { published: [], usedImageHashes: [], usedImageUrls: [], lastUpdated: null };
  try {
    const s = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    state = {
      published: Array.isArray(s.published) ? s.published : [],
      usedImageHashes: Array.isArray(s.usedImageHashes) ? s.usedImageHashes : [],
      usedImageUrls: Array.isArray(s.usedImageUrls) ? s.usedImageUrls : [],
      lastUpdated: s.lastUpdated || null,
    };
  } catch {}

  let legacyFbItems = [];
  try {
    const raw = JSON.parse(fs.readFileSync(LEGACY_FB_STATE_FILE, 'utf8'));
    if (Array.isArray(raw.items)) legacyFbItems = raw.items;
  } catch {}

  return { state, legacyFbItems };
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

// =========================================================================
// 1. WEB / RSS KAYNAKLARI ÇEKİCİ
// =========================================================================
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
    if ((Date.now() - ts) / 3600000 > Math.max(maxAgeHours, 36)) continue;

    const thumbRel = block.match(/data-src=["']([^"']+)["']/i)?.[1] || '';
    let rssImg = '';
    if (thumbRel && !/uzunkopru-osb_png|logo|icon/i.test(thumbRel)) {
      const hdRel = thumbRel.replace(/\.\d+x\d+\.(jpe?g|png|webp)$/i, '.0x960.$1');
      try {
        rssImg = new URL(hdRel, 'https://www.uzataosb.org.tr').toString();
      } catch {}
    }

    items.push({
      kind: 'rss',
      key: link,
      title,
      link,
      source: feed.name,
      category: feed.category,
      scope: feed.scope,
      isGoogle: false,
      isMediaSource: feed.isMediaSource,
      timestamp: ts,
      body: desc.slice(0, 3200),
      candidatePhotoUrls: rssImg ? [rssImg] : [],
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
    if (ageHours > maxAgeHours) continue;

    items.push({
      kind: 'rss',
      key: link,
      title,
      link,
      source,
      category: feed.category,
      scope: titleLow.includes('uzunköprü') ? 'uzunkopru' : feed.scope,
      isGoogle: feed.isGoogle,
      isMediaSource: feed.isMediaSource,
      timestamp: Number.isNaN(ts) ? Date.now() : ts,
      body: desc.slice(0, 3200),
      candidatePhotoUrls: [], // Medya RSS fotoğraflarını almıyoruz (logosuz/özgünlük koruması)
    });
  }
  return items;
}

// =========================================================================
// 2. FACEBOOK SAYFALARI ÇEKİCİ (HATASIZ EŞLEŞTİRME, fallbackPhotos[0] YOK)
// =========================================================================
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
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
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
    if (!message || message.length < 30) continue;
    const createdSec = Number(raw?.createdTime) || Math.floor(Date.now() / 1000);
    const isMediaSource = page.category === 'media';
    const rawPhotoUrls = isMediaSource
      ? []
      : Array.isArray(raw?.albumPhotoURLs) && raw.albumPhotoURLs.length > 0
      ? raw.albumPhotoURLs.slice(0, maxAlbumPhotos)
      : raw?.photoURL
      ? [raw.photoURL]
      : [];

    const firstLineTitle = message.split('\n').map((s) => s.trim()).find((s) => s.length > 8) || message.slice(0, 110);
    posts.push({
      kind: 'fb',
      key: makeFbPostKey(page.url, message),
      title: firstLineTitle.slice(0, 140),
      link: page.url,
      source: page.name,
      pageUrl: page.url,
      category: page.category,
      scope: page.scope,
      isGoogle: false,
      isMediaSource,
      message,
      body: message,
      timestamp: createdSec * 1000,
      createdSec,
      candidatePhotoUrls: rawPhotoUrls,
      isPreUpgradedHd: false,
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
    const isMediaSource = page.category === 'media';
    const scripts = [...dom.matchAll(/<script type="application\/json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);

    for (const sc of scripts) {
      if (!sc.includes('"message":{"text":')) continue;
      const msgMatches = [...sc.matchAll(/"message"\s*:\s*\{\s*"text"\s*:\s*"((?:\\.|[^"\\]){20,})"/g)];
      if (msgMatches.length === 0) continue;

      const times = [...sc.matchAll(/"creation_time"\s*:\s*(\d{10})/g)].map((m) => Number(m[1]));
      const viewerPhotos = isMediaSource
        ? []
        : [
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

      msgMatches.forEach((mm, idx) => {
        let message = '';
        try {
          message = JSON.parse(`"${mm[1]}"`).trim();
        } catch {
          return;
        }
        if (!message || message.length < 30 || seenMsgs.has(message)) return;
        seenMsgs.add(message);

        const createdSec = times[idx] || times[0] || Math.floor(Date.now() / 1000);
        // KRİTİK DÜZELTME: Birden fazla gönderi olan script bloğunda asla fallbackPhotos[0] almıyoruz!
        const strictPhotos =
          !isMediaSource && msgMatches.length === 1 && viewerPhotos.length > 0
            ? viewerPhotos.slice(0, maxAlbumPhotos)
            : [];

        const firstLineTitle = message.split('\n').map((s) => s.trim()).find((s) => s.length > 8) || message.slice(0, 110);
        posts.push({
          kind: 'fb',
          key: makeFbPostKey(page.url, message),
          title: firstLineTitle.slice(0, 140),
          link: page.url,
          source: page.name,
          pageUrl: page.url,
          category: page.category,
          scope: page.scope,
          isGoogle: false,
          isMediaSource,
          message,
          body: message,
          timestamp: createdSec * 1000,
          createdSec,
          candidatePhotoUrls: strictPhotos,
          isPreUpgradedHd: strictPhotos.length > 0,
        });
      });
    }
    return posts;
  } catch (err) {
    console.warn(`[Chrome] ${page.name} okunamadı: ${err.message.slice(0, 100)}`);
    return [];
  }
}

async function resolveFullHdPhotoUrls(post, chromeBin) {
  if (post.isMediaSource) return [];

  const initialList = Array.isArray(post.candidatePhotoUrls) ? post.candidatePhotoUrls.slice(0, maxAlbumPhotos) : [];
  if (post.isPreUpgradedHd && initialList.length > 0) return initialList;

  // Resmi kurum Chrome sayfasından geldiyse (veya thumbnail büyük gerekiyorsa) kendi gönderi bloğunu doğrulayarak HD çek
  if (post.kind === 'fb' && chromeBin && (initialList.length === 0 || initialList.some((u) => /p261x260|s261x260|p168x128|s350x|p350x/.test(u)))) {
    const assetMatch = (initialList[0] || '').match(/\/(\d+_\d+)_\d+_n\./);
    const assetBase = assetMatch ? assetMatch[1] : null;
    const msgAnchor = post.message.replace(/\s+/g, ' ').trim().slice(0, 32);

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
        const matchesMsg = msgAnchor.length >= 18 && decoded.includes(msgAnchor);
        const matchesAsset = assetBase && sc.includes(assetBase);
        if (!matchesMsg && !matchesAsset) continue;

        // Blokta tek gönderi yoksa sadece fbid eşleştirmesine güven (yan gönderinin fotoğrafı karışmasın)
        const postMsgCount = (sc.match(/"message"\s*:\s*\{\s*"text"\s*:/g) || []).length;
        if (postMsgCount <= 1 || matchesAsset) {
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
        }
      }
    } catch {}

    // Çoklu gönderi bloğunda ise doğrudan FBID photo sayfasından güvenli çöz
    if (initialList.length > 0) {
      const upgraded = [];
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
            if (cleanUri && !/s40x40|p50x50|p261x260/.test(cleanUri)) upgraded.push(cleanUri);
          }
        } catch {}
      }
      if (upgraded.length > 0) return [...new Set(upgraded)].slice(0, maxAlbumPhotos);
    }
  }

  return initialList;
}

// =========================================================================
// 3. HARİCİ MAKALE + GÖRSEL İNDİRME VE SHA-1 TEKRAR ENGELİ
// =========================================================================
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
      ['python3', ['-c', "from PIL import Image;import sys;Image.open(sys.argv[1]).convert('RGB').save(sys.argv[2],'JPEG',quality=93)", tmpIn, tmpOut]],
      ['ffmpeg', ['-y', '-i', tmpIn, '-q:v', '2', tmpOut]],
    ];
    for (const [cmd, args] of cliAttempts) {
      try {
        await execFileAsync(cmd, args, { timeout: 6000 });
        if (fs.existsSync(tmpOut) && fs.statSync(tmpOut).size > 5000) return fs.readFileSync(tmpOut);
      } catch {}
    }
    const chromeBin = findChromeBinary();
    if (chromeBin) {
      fs.writeFileSync(
        tmpHtml,
        `<!doctype html><html><body><img id="im" src="data:image/webp;base64,${buf.toString('base64')}"><script>
          (async()=>{const im=document.getElementById('im');if(!im.complete)await new Promise(r=>{im.onload=r;im.onerror=r;});
          if(im.naturalWidth>0){const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;
          c.getContext('2d').drawImage(im,0,0);document.body.textContent='UZK_JPG:'+c.toDataURL('image/jpeg',0.93)+':END_JPG';}})();
        </script></body></html>`,
        'utf8'
      );
      const { stdout: dom } = await execFileAsync(
        chromeBin,
        ['--headless=new', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage', '--virtual-time-budget=1800', '--dump-dom', pathToFileURL(tmpHtml).href],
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

async function fetchAndValidatePhoto(photoUrl, pageOriginUrl, usedHashesSet, usedUrlsSet) {
  if (!photoUrl) return null;
  try {
    const resolvedUrl = new URL(photoUrl, pageOriginUrl || undefined).toString();
    if (!resolvedUrl.startsWith('http://') && !resolvedUrl.startsWith('https://')) return null;
    if (/logo|avatar|favicon|default|placeholder|icon|uzunkopru-osb_png/i.test(resolvedUrl)) return null;

    const urlKey = normalizePhotoUrlKey(resolvedUrl);
    if (usedUrlsSet.has(urlKey)) {
      console.log(`🛡️ Daha önce kullanılmış görsel URL engellendi: ${urlKey}`);
      return null;
    }

    const res = await fetch(resolvedUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const rawCt = (res.headers.get('content-type') || 'image/jpeg').split(';')[0].trim().toLowerCase();
    if (!rawCt.startsWith('image/')) return null;
    const rawBuf = Buffer.from(await res.arrayBuffer());
    if (rawBuf.length < 15000 || rawBuf.length > 8 * 1024 * 1024) return null;

    let finalBuf = rawBuf;
    let mimeType = rawCt;
    if (rawCt.includes('webp') || (rawBuf.length > 16 && rawBuf.toString('ascii', 0, 4) === 'RIFF' && rawBuf.toString('ascii', 8, 12) === 'WEBP')) {
      finalBuf = await convertWebpToJpeg(rawBuf);
      if (!finalBuf) return null;
      mimeType = 'image/jpeg';
    } else if (mimeType !== 'image/jpeg' && mimeType !== 'image/png') {
      return null;
    }

    const dims = getImageDimensions(finalBuf, mimeType);
    if (Math.max(dims.width, dims.height) < 500 || Math.min(dims.width, dims.height) < 330) return null;

    const hash = sha1Hex(finalBuf);
    if (usedHashesSet.has(hash)) {
      console.log(`🛡️ Aynı görsel hash'i (SHA-1=${hash.slice(0, 10)}) daha önce paylaşıldığı için engellendi.`);
      return null;
    }

    return {
      buffer: finalBuf,
      mimeType,
      width: dims.width,
      height: dims.height,
      base64: finalBuf.toString('base64'),
      hash,
      urlKey,
    };
  } catch {
    return null;
  }
}

async function fetchFullArticleTextAndOptionalOfficialPhoto(item) {
  let fullText = item.body || '';
  const discoveredPhotos = [...(item.candidatePhotoUrls || [])];

  // Harici haber URL'si (RSS veya FB mesajı içindeki link)
  let targetUrl = '';
  if (item.kind === 'rss' && !item.isGoogle) {
    targetUrl = item.link;
  } else if (item.kind === 'fb') {
    const ext = [...String(item.message || '').matchAll(/https?:\/\/[^\s"'<>]+/gi)]
      .map((m) => m[0].replace(/[.,;:!?)]+$/, ''))
      .find((u) => !/(?:facebook\.com|fb\.watch|fb\.me|instagram\.com|youtube\.com|youtu\.be)/i.test(u));
    if (ext) targetUrl = ext;
  }

  if (!targetUrl) return { text: fullText, photoUrls: item.isMediaSource ? [] : discoveredPhotos };

  try {
    const r = await fetch(targetUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0' },
      signal: AbortSignal.timeout(9000),
    });
    if (r.ok) {
      const rawHtml = await r.text();
      let jsonLdBody = '';
      const ldRe = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
      let ldm;
      while ((ldm = ldRe.exec(rawHtml)) !== null) {
        try {
          const parsed = JSON.parse(ldm[1].trim());
          const nodes = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.['@graph']) ? parsed['@graph'] : [parsed];
          for (const node of nodes) {
            if (typeof node?.articleBody === 'string') {
              const c = decodeEntities(node.articleBody);
              if (c.length > jsonLdBody.length) jsonLdBody = c;
            }
          }
        } catch {}
      }

      if (!item.isMediaSource) {
        const galleryImg =
          rawHtml.match(/<a[^>]+href=["']([^"']+\.(?:jpe?g|png|webp))["'][^>]+data-gallery-item-image/i)?.[1] ||
          rawHtml.match(/<meta[^>]+(?:property|name)=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
          '';
        if (galleryImg && !/uzunkopru-osb_png/i.test(galleryImg)) {
          try {
            discoveredPhotos.unshift(new URL(decodeEntities(galleryImg), targetUrl).toString());
          } catch {}
        }
      }

      let cleanHtml = rawHtml
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<(?:nav|header|footer|aside)[\s\S]*?<\/(?:nav|header|footer|aside)>/gi, ' ');
      const otherIdx = cleanHtml.indexOf('Diğer Duyurular');
      if (otherIdx > 0) cleanHtml = cleanHtml.slice(0, otherIdx);

      const ps = [];
      const pRe = /<(?:p|li)[^>]*>([\s\S]*?)<\/(?:p|li)>/gi;
      let pm;
      while ((pm = pRe.exec(cleanHtml)) !== null) {
        const t = decodeEntities(pm[1]);
        if (t.length >= 35 && !/çerez|cookie|abone ol|tüm hakları|reklam|yasal uyarı|izinsiz kullanılamaz|yorum yaz/i.test(t)) {
          ps.push(t);
        }
        if (ps.join(' ').length > 3500) break;
      }

      const best = [ps.join('\n').trim(), jsonLdBody.trim()].sort((a, b) => b.length - a.length)[0] || '';
      if (best.length > fullText.length) {
        fullText = item.kind === 'fb' ? `${item.message}\n\n${best}`.slice(0, 3800) : best.slice(0, 3600);
      }
    }
  } catch {}

  return { text: fullText, photoUrls: item.isMediaSource ? [] : [...new Set(discoveredPhotos)] };
}

// =========================================================================
// 4. 3 KATMANLI ÜCRETSİZ AI EDİTÖR (GEMINI -> OPENROUTER -> GROQ)
// =========================================================================
function buildEditorialPrompt(item, articleText, photos, recentSummaries) {
  const nowStr = formatIstanbulDateTime(Date.now());
  const pubStr = formatIstanbulDateTime(item.timestamp);

  return [
    'Sen Edirne ili (öncelikle Uzunköprü, ayrıca Edirne Merkez, Keşan, İpsala, Havsa, Meriç, Enez, Lalapaşa, Süloğlu) okurlarına yayın yapan "Uzunköprü\'de Yaşam" Facebook sayfasının sorumlu baş editörüsün.',
    `Aşağıdaki aday haberi${photos.length > 0 ? ` ve ekteki ${photos.length} adet resmi kurum fotoğrafını` : ''} titizlikle incele, SADECE geçerli bir JSON objesi döndür.`,
    '',
    'ZAMAN:',
    `• Şu anki Türkiye saati: ${nowStr}`,
    `• İçerik tarihi: ${pubStr}`,
    '',
    'EDİTORYAL VE KALİTE KURALLARI:',
    '1. BÖLGE DOĞRULUĞU VE OKUMAYA DEĞERLİLİK ("importanceScore": 1-10):',
    '   - DİKKAT: Edirne Merkez (Saraçlar, Margi Outlet, Balkan Pazarı, Selimiye, TÜİK Edirne verileri vb.), Uzunköprü ve köyleri (Çavuşlu, Kırcasalih vb.), Keşan, İpsala, Havsa, Meriç, Enez, Lalapaşa ve Süloğlu BİZİM KENDİ BÖLGEMİZDİR; bunlara KESİNLİKLE "other_province" DEME!',
    '   - "other_province" YALNIZCA ana olayı Tekirdağ, Çanakkale, Kırklareli, İstanbul gibi başka illerde geçen haberler için kullanılmalıdır.',
    '   - PAYLAŞILACAKLAR (importanceScore >= 5): Uzunköprü haberleri (okul/sporcu başarıları, UTSO/tarım/köy projeleri, asayiş, su/altyapı kesintisi ve önemli belediye duyuruları); Edirne ve komşu ilçelerden bölge halkını ilgilendiren asayiş/emniyet uygulamaları, sis/hava/trafik uyarıları, ekonomi/emlak/esnaf/tarım verileri, çalıştay/fuar/pazar hareketliliği, üniversite panelleri ve önemli kamu duyuruları YAYINLANMALIDIR.',
    '   - ELENECEKLER ("shouldPublish": false): Uzunköprü Belediyesi / Ediz Martin "Bu Hafta" / haftalık çalışma-faaliyet raporu özetleri, yalnızca boş tebrik ("hayırlı cumalar", "günaydın"), vefat/taziye ilanı, ticari mağaza/promosyon reklamı, içi boş protokol ziyareti veya başka il haberleri.',
    '2. RAKİP YEREL MEDYA REKLAMI KESİN YASAĞI:',
    '   - Başka bir yerel gazete/haber sitesi ziyareti ("gazetemizi ziyaret", tabela önünde fotoğraf), kuruluş yıldönümü veya abonelik paylaşımıysa -> "shouldPublish": false, "skipReason": "competitor_media_self_promo".',
    '   - Ürettiğin metinde/etikette ASLA rakip gazete/site adı geçirme!',
    '3. 5N1K VE TAM VERİ BARAJI:',
    '   - Öznesi, muhatabı veya olayı belirsiz boş metinleri ele ("incomplete_5n1k").',
    '   - "Detaylar haberimizde / linkte / yorumlarda / sitemizde" gibi dış yönlendirme ifadeleri ASLA kullanma!',
    '4. ÖZEL MODÜL VE MÜKERRER ENGELİ:',
    '   - Hava durumu, nöbetçi eczane, Uzunköprüspor maç saati/skoru/puan durumu içeriklerini atla ("handled_by_dedicated_module").',
    '   - SON PAYLAŞILANLAR listesindeki herhangi bir olayla aynıysa -> "shouldPublish": false, "skipReason": "duplicate".',
    '5. KESİN TARAFSIZLIK VE SİYASİ HABERCİLİK İLKESİ (KRİTİK):',
    '   - YALNIZCA 3. ŞAHIS VE NESNEL ATIF DİLİ KULLAN: Sayfanın ağzından ASLA 1. çoğul şahıs ("yaptık", "katıldık", "partimiz", "teşkilatımız", "belediyemiz", "başkanımız", "sayın") veya taraf cümlesi yazma. Daima nesnel haber dili kullan: "... tarafından yapılan açıklamada ...", "... İlçe Başkanlığı, ... ifade etti", "Belediye Başkanı ... bildirdi".',
    '   - SIFAT, ÖVGÜ VE YERGİDEN ARINDIR: Hiçbir siyasi parti, milletvekili, belediye başkanı veya hükümet/muhalefet kanadı için editörün ağzından övücü ("vizyoner", "kıymetli", "değerli", "büyük hizmet", "tarihi yatırım", "müjde") ya da suçlayıcı ("skandal", "fiyasko", "beceriksiz", "ihanet", "algı operasyonu", "şov") sıfat kullanma.',
    '   - ELEŞTİRİ VE İDDİALARA ZORUNLU ATIF: Siyasi tartışma, TBMM konuşması veya muhalefet/iktidar eleştirisi varsa bunu kesin gerçekmiş gibi değil, doğrudan aktaran kişiye atıfla ve dengeli ver ("... olduğunu savundu", "... ifadeleriyle eleştirdi", "... çağrısında bulundu"). Başlık ve alt başlıkta tek tarafın sloganını kendi yargın gibi yazma.',
    '   - PROPAGANDA VE SALDIRI ELEMESİ: İçerik yalnızca rakip partiye/kişiye hakaret, hedef gösterme, doğrulanmamış ağır itham, salt seçim sloganı veya somut 5N1K bilgisi içermeyen parti propagandası / kongre çağrısı ise -> "shouldPublish": false, "skipReason": "partisan_propaganda_or_attack". Somut proje, çalıştay, meclis kararı, ekonomik veri veya kamu açıklamasıysa taraflı dili tamamen temizleyip tarafsızlaştırarak yayınla.',
    '   - HASHTAG TARAFSIZLIĞI: Siyasi parti, lider, kampanya veya slogan etiketlerini (#YeniParti, #ÜreticiKazanacak, #DurmakYok vb.) KESİNLİKLE ekleme. Etiketler yalnızca coğrafi ve konusal olacak (#UzunköprüdeYaşam #Uzunköprü #Edirne #Gündem #Tarım vb.).',
    '   - Çıktıda "neutralityVerified": true alanını da dön (tarafsızlık denetiminden geçemiyorsa false döndür).',
    '6. GÖRSELE MUHTAÇ HABER KRİTERİ ("requiresVisualPhoto" — ÇOK ÖNEMLİ!):',
    '   - Eğer haber özünde bir fotoğraf/manzara/sahne göstermeye muhtaçsa (ör. "dün geceden kareler", "sergiden görüntüler", "törenden renkli anlar", "kardan/fırtınadan kareler", yalnızca etkinliğin atmosferini gösteren paylaşım) ve elde bu olaya ait temiz görsel yoksa okuyucuya sade metin kartı basmak anlamsızdır -> "requiresVisualPhoto": true yap ve "shouldPublish": false, "skipReason": "requires_original_photo" döndür!',
    '   - Yalnızca duyuru, karar, tarım/ücret/destek haberi, asayiş özeti, trafik/kesinti uyarısı gibi görselsiz de tam anlam ifade eden içerikler metin kartıyla paylaşılabilir ("requiresVisualPhoto": false).',
    photos.length > 0
      ? `7. RESMİ KURUM GÖRSEL SEÇİMİ ("approvedPhotoIndices" & "visualMatchesTopic"):\n` +
        `   - Ekte 0..${photos.length - 1} numaralı aday görseller var.\n` +
        '   - GÖRSEL KONU UYUMU: Eğer fotoğraf haberdeki spesifik olayı/ilçeyi göstermiyor da alakasız genel bir şehir/doğa/manzara fotoğrafıysa (ör. Keşan yurdu haberinde Edirne Selimiye/köpek fotoğrafı) veya üzerinde başka medya logosu/afişi varsa KESİNLİKLE ONAYLAMA -> "approvedPhotoIndices": [], "visualMode": "custom_card"!\n' +
        '   - Sadece olayı doğrudan gösteren, temiz, logosuz karelerin indekslerini "approvedPhotoIndices" dizisine yaz ve "visualMode": "original_photo" seç.'
      : '7. GÖRSEL MODU: Ekte kullanılabilir orijinal fotoğraf yok; haber metni tek başına değerliyse "visualMode": "custom_card", "approvedPhotoIndices": [] seç.',
    '8. ÇIKTI ALANLARI:',
    '   - "importanceScore": 1-10 arası önem puanı.',
    '   - "requiresVisualPhoto": true/false.',
    '   - "cardTag": Kısa kategori etiketi ("GÜNDEM", "DUYURU", "BELEDİYE", "EĞİTİM", "TARIM", "SPOR").',
    '   - "cardTitle": Kısa ve vurucu başlık (4-7 kelime, en fazla 52 karakter; \\n ile 1-2 kısa satır, asla uzun cümle yapma).',
    '   - "cardSubtitle": Başlığı tamamlayan, olayın detayını ve kapsamını anlatan dolu ve akıcı 2-3 Türkçe cümle (22-40 kelime / 150-240 karakter; asla kısa tek cümle bırakma).',
    '   - "accent": "red" | "navy" | "green" | "gold".',
    '   - "facebookPost": 2 kısa paragraflık 5N1K eksiksiz özgün Türkçe metin + en altta 4-5 yerel etiket (#UzunköprüdeYaşam #Uzunköprü #Edirne vb.).',
    '',
    'SON PAYLAŞILANLAR (Mükerrer Kontrol Listesi):',
    recentSummaries.length > 0 ? recentSummaries.map((s, i) => `${i + 1}. ${s}`).join('\n') : '(Yok)',
    '',
    'ADAY İÇERİK:',
    `Kaynak: ${item.source} (Kategori: ${item.category}, Kapsam: ${item.scope})`,
    `Başlık: ${item.title}`,
    `Tam Metin:\n${articleText.slice(0, 3600)}`,
    '',
    'İSTENEN JSON FORMATI:',
    '{"shouldPublish":true,"skipReason":"","neutralityVerified":true,"importanceScore":8,"requiresVisualPhoto":false,"visualMode":"custom_card","approvedPhotoIndices":[],"visualReason":"","cardTag":"GÜNDEM","cardTitle":"Satır 1\\nSatır 2","cardSubtitle":"Tam Türkçe özet cümlesi.","accent":"red","facebookPost":"Özgün metin..."}',
  ].join('\n');
}

async function callGemini(prompt, photos) {
  if (geminiKeys.length === 0) throw new Error('GEMINI key yok');
  const parts = [{ text: prompt }];
  photos.forEach((img, idx) => {
    parts.push({ text: `[Aday Görsel #${idx}]:` });
    parts.push({ inlineData: { mimeType: img.mimeType, data: img.base64 } });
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
                generationConfig: { temperature: 0.25, responseMimeType: 'application/json' },
              }),
              signal: AbortSignal.timeout(25000),
            }
          );
          const data = await res.json();
          if (!res.ok || data.error) {
            const msg = data?.error?.message || `HTTP ${res.status}`;
            if ((res.status === 503 || res.status === 429) && attempt === 0) {
              await sleep(2200);
              continue;
            }
            throw new Error(`Gemini(${modelName}): ${msg}`);
          }
          const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          const cleaned = rawText.replace(/^```json\s*/i, '').replace(/\s*```$/, '').trim();
          return { provider: `gemini:${modelName}`, result: JSON.parse(cleaned) };
        } catch (err) {
          lastErr = err;
        }
      }
    }
  }
  throw lastErr || new Error('Gemini başarısız');
}

async function callOpenAiCompatible({ url, apiKey, model, prompt, photos = [], providerLabel, extraHeaders = {} }) {
  const userContent =
    photos.length > 0
      ? [
          { type: 'text', text: prompt },
          ...photos.slice(0, 2).map((p) => ({
            type: 'image_url',
            image_url: { url: `data:${p.mimeType};base64,${p.base64}` },
          })),
        ]
      : prompt;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
    body: JSON.stringify({
      model,
      temperature: 0.25,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: 'Sadece geçerli JSON objesi döndüren profesyonel Türkçe editörsün.' },
        { role: 'user', content: userContent },
      ],
    }),
    signal: AbortSignal.timeout(16000),
  });
  const data = await res.json();
  if (!res.ok || data.error) {
    throw new Error(`${providerLabel}(${model}): ${data?.error?.message || `HTTP ${res.status}`}`);
  }
  const rawText = data?.choices?.[0]?.message?.content || '';
  const cleaned = rawText.replace(/^```json\s*/i, '').replace(/\s*```$/, '').trim();
  const parsed = JSON.parse(cleaned);
  return { provider: `${providerLabel}:${model}`, result: parsed, hadVision: photos.length > 0 };
}

async function callEditorialAi(item, articleText, photos, recentSummaries) {
  const promptWithPhotos = buildEditorialPrompt(item, articleText, photos, recentSummaries);
  const textOnlyPrompt = buildEditorialPrompt(item, articleText, [], recentSummaries);

  // 1. Birincil: Gemini (Multimodal)
  if (geminiKeys.length > 0) {
    try {
      return { ...(await callGemini(promptWithPhotos, photos)), hadVision: photos.length > 0 };
    } catch (e) {
      console.warn(`⚠️ Gemini yedeğe düşüyor: ${e.message}`);
    }
  }

  // 2. Yedek (Görselli aday varsa): OpenRouter Multimodal Vision
  if (openRouterKey && photos.length > 0) {
    const orHeaders = {
      'HTTP-Referer': 'https://1newsimplestudio-maker.github.io/uzunkopru/',
      'X-Title': 'Uzunkopru Haber Studio',
    };
    for (const m of OPENROUTER_VISION_MODELS) {
      try {
        return await callOpenAiCompatible({
          url: 'https://openrouter.ai/api/v1/chat/completions',
          apiKey: openRouterKey,
          model: m,
          prompt: promptWithPhotos,
          photos,
          providerLabel: 'openrouter-vision',
          extraHeaders: orHeaders,
        });
      } catch (e) {
        console.warn(`⚠️ OpenRouter Vision yedeği geçildi: ${e.message}`);
      }
    }
  }

  // 3. Yedek (Çok hızlı metin zekası): Groq Llama-3.3-70B
  if (groqKey) {
    for (const m of GROQ_MODELS) {
      try {
        return await callOpenAiCompatible({
          url: 'https://api.groq.com/openai/v1/chat/completions',
          apiKey: groqKey,
          model: m,
          prompt: textOnlyPrompt,
          photos: [],
          providerLabel: 'groq',
        });
      } catch (e) {
        console.warn(`⚠️ Groq yedeği hatası: ${e.message}`);
      }
    }
  }

  // 4. Son Yedek: OpenRouter ücretsiz metin router
  if (openRouterKey) {
    const orHeaders = {
      'HTTP-Referer': 'https://1newsimplestudio-maker.github.io/uzunkopru/',
      'X-Title': 'Uzunkopru Haber Studio',
    };
    for (const m of OPENROUTER_TEXT_MODELS) {
      try {
        return await callOpenAiCompatible({
          url: 'https://openrouter.ai/api/v1/chat/completions',
          apiKey: openRouterKey,
          model: m,
          prompt: textOnlyPrompt,
          photos: [],
          providerLabel: 'openrouter-text',
          extraHeaders: orHeaders,
        });
      } catch (e) {
        console.warn(`⚠️ OpenRouter Text atlandı: ${e.message}`);
      }
    }
  }

  throw new Error('Tüm AI sağlayıcıları (Gemini, OpenRouter, Groq) yanıt veremedi!');
}

// =========================================================================
// 5. FACEBOOK YAYIN ARAÇLARI
// =========================================================================
async function fbPostImage(imgBuffer, mimeType, { message, published, scheduledPublishTime = null }) {
  const ext = mimeType === 'image/png' ? 'png' : 'jpg';
  const form = new FormData();
  form.append(
    'source',
    new Blob([imgBuffer], { type: mimeType }),
    `uzunkopru-${scheduledPublishTime ? 'sched' : published ? 'post' : 'story'}.${ext}`
  );
  if (scheduledPublishTime) {
    form.append('published', 'false');
    form.append('scheduled_publish_time', String(scheduledPublishTime));
  } else {
    form.append('published', published ? 'true' : 'false');
  }
  if (message) form.append('message', message);
  form.append('access_token', fbToken);

  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/photos`, {
    method: 'POST',
    body: form,
  });
  const data = await res.json();
  if (!res.ok || data.error) throw new Error(`Facebook fotoğraf hatası: ${data?.error?.message || res.status}`);
  return data;
}

async function fbPostMultiPhotoAlbum(photoItems, message, scheduledPublishTime = null) {
  const mediaFbIds = [];
  for (const item of photoItems) {
    const uploaded = await fbPostImage(item.buffer, item.mimeType, { published: false });
    if (uploaded?.id) mediaFbIds.push(uploaded.id);
  }
  if (mediaFbIds.length === 0) throw new Error('Çoklu fotoğraf yüklenemedi');

  const params = new URLSearchParams();
  params.append('message', message);
  if (scheduledPublishTime) {
    params.append('published', 'false');
    params.append('scheduled_publish_time', String(scheduledPublishTime));
  }
  params.append('access_token', fbToken);
  mediaFbIds.forEach((id, idx) => params.append(`attached_media[${idx}]`, JSON.stringify({ media_fbid: id })));

  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/feed`, {
    method: 'POST',
    body: params,
  });
  const data = await res.json();
  if (!res.ok || data.error) throw new Error(`Facebook çoklu albüm hatası: ${data?.error?.message || res.status}`);
  return data;
}

// =========================================================================
// 6. ANA BİRLEŞİK AKIŞ
// =========================================================================
async function main() {
  const runId = process.env.GITHUB_RUN_ID || '';
  if (!dryRun && !targetQuery) {
    await verifyFacebookTokenHealth({ pageId, token: fbToken, workflowKey: 'fb-token-health', runId });
    await runDailyWatchdog({ dryRun });
  }

  const nowMs = Date.now();
  const chromeBin = findChromeBinary();
  const { state, legacyFbItems } = readUnifiedState();

  const seenLinks = new Set(state.published.map((p) => p.link).filter(Boolean));
  const seenKeys = new Set([
    ...state.published.map((p) => p.key).filter(Boolean),
    ...legacyFbItems.map((x) => x.key).filter(Boolean),
  ]);
  const usedHashesSet = new Set(state.usedImageHashes);
  const usedUrlsSet = new Set(state.usedImageUrls);

  const liveFbPosts = !dryRun && pageId && fbToken ? await fetchRecentPagePosts(pageId, fbToken, 25) : [];

  // Ortak olay dedupe referans havuzu (son 5 gün içindeki gerçek paylaşımlar + canlı Facebook gönderileri; eski SKIPPED kayıtlarıyla bulanık eşleşme yapılmaz)
  const fiveDaysAgoMs = nowMs - 5 * 86400000;
  const historyEvents = [
    ...state.published
      .filter((p) => {
        if (p.cardTitle === 'SKIPPED') return false;
        const ts = Date.parse(p.publishedAt || '') || 0;
        return ts >= fiveDaysAgoMs;
      })
      .map((p) => ({
        title: p.cardTitle || p.title,
        snippet: `${p.title || ''} ${p.snippet || ''}`,
        link: p.link,
        timestamp: Date.parse(p.publishedAt || '') || 0,
      })),
    ...legacyFbItems
      .filter((x) => x.status === 'PUBLISHED' && (Date.parse(x.checkedAt || '') || 0) >= fiveDaysAgoMs)
      .map((x) => ({
        title: x.cardTitle || x.snippet || '',
        snippet: x.snippet || '',
        timestamp: Date.parse(x.checkedAt || '') || 0,
      })),
    ...liveFbPosts.map((lp) => {
      const msgLines = (lp.message || '').split('\n').map((s) => s.trim()).filter(Boolean);
      return {
        title: msgLines[0] || '',
        snippet: msgLines.slice(0, 3).join(' '),
        timestamp: lp.tsMs || 0,
      };
    }),
  ];

  const recentSummaries = historyEvents
    .filter((e) => e.title && e.title !== 'SKIPPED')
    .slice(-30)
    .map((e) => e.title);

  // A) RSS / Web kaynakları + B) Facebook sayfaları paralel toplanır
  console.log(`📡 Birleşik tarama başlıyor (${RSS_FEEDS.length} Web/RSS + ${MONITORED_PAGES.length} Facebook sayfası | Chrome: ${chromeBin ? 'Aktif' : 'Yok'})...`);

  const pluginPages = MONITORED_PAGES.filter((p) => p.method === 'plugin');
  const chromePages = MONITORED_PAGES.filter((p) => p.method === 'chrome');

  const [rssResults, pluginResults] = await Promise.all([
    Promise.allSettled(
      RSS_FEEDS.map(async (feed) => {
        const r = await fetch(feed.url, {
          signal: AbortSignal.timeout(feed.timeoutMs || 8000),
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; UzunkoprudeYasam/1.0)' },
        });
        if (!r.ok) return [];
        const txt = await r.text();
        return feed.type === 'uzataosb_html' ? parseUzataOsbHtml(txt, feed) : parseRssItems(txt, feed);
      })
    ),
    Promise.allSettled(pluginPages.map((p) => fetchViaPagePlugin(p))),
  ]);

  const rawRss = rssResults.filter((x) => x.status === 'fulfilled').flatMap((x) => x.value);
  const rawFb = [];
  const fallbackToChrome = [...chromePages];
  pluginResults.forEach((res, idx) => {
    const page = pluginPages[idx];
    if (res.status === 'fulfilled' && res.value.length > 0) rawFb.push(...res.value);
    else fallbackToChrome.push(page);
  });
  for (const page of fallbackToChrome) {
    const found = await fetchViaHeadlessChrome(page, chromeBin);
    console.log(`[Chrome] ${page.name}: ${found.length} gönderi`);
    rawFb.push(...found);
  }

  // Tüm ham adayları birleştir + tekilleştir + Uzunköprü & resmi kurum öncelikli sırala
  const allCombined = [...rawFb, ...rawRss].filter((item) => {
    if (targetQuery) {
      const hay = `${item.source} ${item.title} ${item.body}`.toLocaleLowerCase('tr-TR');
      return hay.includes(targetQuery) && (nowMs - item.timestamp) / 3600000 <= maxAgeHours;
    }
    if ((nowMs - item.timestamp) / 3600000 > maxAgeHours) return false;
    if (seenLinks.has(item.link) || seenKeys.has(item.key)) return false;
    const combinedText = `${item.title} ${item.body}`;
    if (BLOCKED_RE.test(combinedText)) return false;
    if (isCompetitorSelfPromoText(combinedText)) return false;
    if (historyEvents.some((h) => isSameNewsEvent(item, h))) return false;
    return true;
  });

  const scopeRank = { uzunkopru: 0, province: 1, regional: 2 };
  const photoQualityRank = (x) => {
    const urls = Array.isArray(x.candidatePhotoUrls) ? x.candidatePhotoUrls : [];
    if (x.isMediaSource || urls.length === 0) return 0;
    if (urls.length >= 2) return 2;
    return urls.some((u) => !/\/t15\.5256-10\//i.test(u)) ? 1 : 0;
  };
  const deduped = dedupeNewsItems(allCombined).sort((a, b) => {
    const sr = (scopeRank[a.scope] ?? 2) - (scopeRank[b.scope] ?? 2);
    if (sr !== 0) return sr;
    if (a.isMediaSource !== b.isMediaSource) return a.isMediaSource ? 1 : -1;
    const pr = photoQualityRank(b) - photoQualityRank(a);
    if (pr !== 0) return pr;
    if (a.isGoogle !== b.isGoogle) return a.isGoogle ? 1 : -1;
    return b.timestamp - a.timestamp;
  });

  // Round-robin: tek bir kaynak tüm sırayı tıkamasın
  const bySource = new Map();
  for (const item of deduped) {
    if (!bySource.has(item.source)) bySource.set(item.source, []);
    bySource.get(item.source).push(item);
  }
  const candidates = [];
  let added = true;
  while (added) {
    added = false;
    for (const q of bySource.values()) {
      if (q.length > 0) {
        candidates.push(q.shift());
        added = true;
      }
    }
  }

  console.log(
    `🔎 Ham aday: ${rawFb.length} FB + ${rawRss.length} RSS -> Filtre & tekilleştirme sonrası benzersiz aday: ${candidates.length} (Maks paylaşım: ${Number.isFinite(maxPostsPerRun) ? maxPostsPerRun : 'Sınırsız'})`
  );

  let stateDirty = false;
  const publishedInThisRun = [];

  const markSkipped = (item, skipReason) => {
    if (dryRun) return;
    state.published.push({
      key: item.key,
      link: item.link,
      title: item.title,
      cardTitle: 'SKIPPED',
      skipReason,
      source: item.source,
      publishedAt: new Date().toISOString(),
    });
    stateDirty = true;
  };

  for (const item of candidates) {
    if (publishedInThisRun.length >= maxPostsPerRun) break;
    if (publishedInThisRun.some((p) => isSameNewsEvent(item, p))) {
      markSkipped(item, 'duplicate_in_same_run');
      continue;
    }

    const { text: articleText, photoUrls: extraUrls } = await fetchFullArticleTextAndOptionalOfficialPhoto(item);
    if (isCompetitorSelfPromoText(`${item.title}\n${articleText}`)) {
      console.log(`⏭️ Rakip medya reklamı engellendi: [${item.source}] ${item.title}`);
      markSkipped(item, 'competitor_media_self_promo');
      continue;
    }

    const minBodyLen = item.scope === 'uzunkopru' && !item.isGoogle ? 120 : 210;
    const strippedBody = articleText.replace(item.title, '').trim();
    if (articleText.length < minBodyLen || strippedBody.length < 75) {
      console.log(`⏭️ Yetersiz 5N1K detayı (<${minBodyLen} kr): [${item.source}] ${item.title}`);
      if (!dryRun && item.isGoogle) markSkipped(item, 'too_short_stub');
      continue;
    }

    // Fotoğraf çözme (YALNIZCA resmi/kurumsal kaynaklarda, rakip medya kaynaklarından ASLA alınmaz)
    let cleanPhotos = [];
    if (!item.isMediaSource) {
      item.candidatePhotoUrls = extraUrls;
      const hdUrls = await resolveFullHdPhotoUrls(item, chromeBin);
      const fetched = await Promise.all(
        hdUrls.slice(0, 4).map((u) => fetchAndValidatePhoto(u, item.link, usedHashesSet, usedUrlsSet))
      );
      cleanPhotos = fetched.filter(Boolean);
    }

    // Ön görsele-muhtaç kontrolü (temiz fotoğraf yoksa "dün geceden kareler" vb. haberi AI'ya bile sormadan ele)
    if (cleanPhotos.length === 0 && VISUAL_DEPENDENT_RE.test(`${item.title}\n${articleText}`)) {
      console.log(`⏭️ Görsele muhtaç haber (temiz orijinal fotoğraf yok) atlandı: [${item.source}] ${item.title}`);
      markSkipped(item, 'requires_original_photo');
      continue;
    }

    console.log(`🤖 AI inceliyor: [${item.source}] ${item.title} (Metin: ${articleText.length} kr | Temiz Görsel: ${cleanPhotos.length})`);
    let aiResp;
    try {
      aiResp = await callEditorialAi(item, articleText, cleanPhotos, recentSummaries);
      await sleep(1000);
    } catch (err) {
      console.warn(`⚠️ AI geçici hatası: ${err.message}`);
      continue;
    }

    const ai = aiResp.result;
    if (!ai?.shouldPublish) {
      console.log(`⏭️ AI eledi (${ai?.skipReason || 'uygun_degil'}): [${item.source}] ${item.title}`);
      markSkipped(item, ai?.skipReason || 'not_relevant');
      continue;
    }

    // Uzunköprü dışı küçük/rutin içerik elemesi (sadece < 5 olan dolgu içerikler elenir)
    const impScore = Number(ai.importanceScore || 6);
    if (item.scope !== 'uzunkopru' && impScore < 5) {
      console.log(`⏭️ Uzunköprü dışı düşük önem (${impScore}/10) elendi: [${item.source}] ${item.title}`);
      markSkipped(item, 'low_value_other_district');
      continue;
    }

    if (isCompetitorSelfPromoText(`${ai.cardTitle || ''}\n${ai.cardSubtitle || ''}\n${ai.facebookPost || ''}`)) {
      console.log(`🛑 Üretilen metinde rakip medya tanıtımı tespit edildi ve engellendi: [${item.source}]`);
      markSkipped(item, 'competitor_media_postcheck');
      continue;
    }

    const safeCardTitle = neutralizeGeneratedText(ai.cardTitle || item.title);
    const safeCardSubtitle = neutralizeGeneratedText(ai.cardSubtitle || '');
    const cleanedPostText = neutralizeGeneratedText(sanitizePostText(ai.facebookPost || ''));
    const allGenerated = `${safeCardTitle}\n${safeCardSubtitle}\n${cleanedPostText}`;
    if (ai.neutralityVerified === false || hasNonNeutralNarratorLeak(allGenerated)) {
      console.log(`⚖️ Tarafsızlık ilkesi ihlali tespit edildi ve engellendi: [${item.source}] ${item.title}`);
      markSkipped(item, 'partisan_propaganda_or_attack');
      continue;
    }

    // Görsel kararı (Multimodal onay varsa ve medya değilse orijinal fotoğraf, aksi halde yeni Editöryal Haber Kartı)
    let approvedPhotos = [];
    if (!item.isMediaSource && aiResp.hadVision && ai.visualMode === 'original_photo' && cleanPhotos.length > 0) {
      if (Array.isArray(ai.approvedPhotoIndices)) {
        approvedPhotos = [...new Set(ai.approvedPhotoIndices.map(Number))]
          .filter((idx) => Number.isInteger(idx) && idx >= 0 && idx < cleanPhotos.length)
          .map((idx) => cleanPhotos[idx]);
      }
    }
    const useOriginalPhoto = approvedPhotos.length > 0;

    // Ekstra Kriter: Eğer AI "görsele muhtaç" dediyse ve onaylı orijinal fotoğraf yoksa ASLA boş kart basma!
    if (!useOriginalPhoto && ai.requiresVisualPhoto === true) {
      console.log(`⏭️ Görsele muhtaç içerik, onaylı orijinal fotoğraf olmadığı için atlandı: [${item.source}] ${item.title}`);
      markSkipped(item, 'requires_original_photo');
      continue;
    }

    const bodyWithoutTags = cleanedPostText.replace(/#\S+/g, '').trim();
    if (bodyWithoutTags.length < 140) {
      markSkipped(item, 'too_short_after_sanitize');
      continue;
    }

    console.log(`=== YAYINA HAZIR HABER (#${publishedInThisRun.length + 1} | ${aiResp.provider}) ===`);
    console.log(`Kaynak      : ${item.source} (Önem: ${impScore}/10)`);
    console.log(`Görsel Modu : ${useOriginalPhoto ? `ORİJİNAL FOTOĞRAF (${approvedPhotos.length} kare)` : 'YENİ SAFİR HABER KARTI'}`);
    console.log(`Kart Başlık : ${safeCardTitle.replace(/\n/g, ' / ')}`);
    console.log(`Metin       :\n${cleanedPostText}`);

    try {
      const spacingMinutes = 15;
      const delayMins = publishedInThisRun.length * spacingMinutes;
      const scheduledUnix = delayMins > 0 ? Math.floor(Date.now() / 1000) + delayMins * 60 : null;

      if (useOriginalPhoto) {
        if (approvedPhotos.length >= 2) {
          if (!dryRun) {
            const alb = await fbPostMultiPhotoAlbum(approvedPhotos, cleanedPostText, scheduledUnix);
            console.log(
              scheduledUnix
                ? `⏰ Çoklu orijinal fotoğraf albümü ${delayMins} dk sonraya planlandı:`
                : '✅ Çoklu orijinal fotoğraf albümü yayınlandı:',
              alb.id
            );
          } else {
            console.log(scheduledUnix ? `[DRY RUN] Çoklu albüm (${delayMins} dk sonraya planlanacak) atlandı.` : '[DRY RUN] Çoklu albüm atlandı.');
          }
        } else {
          if (!dryRun) {
            const pr = await fbPostImage(approvedPhotos[0].buffer, approvedPhotos[0].mimeType, {
              message: cleanedPostText,
              published: !scheduledUnix,
              scheduledPublishTime: scheduledUnix,
            });
            console.log(
              scheduledUnix
                ? `⏰ Orijinal fotoğraflı gönderi ${delayMins} dk sonraya planlandı:`
                : '✅ Orijinal fotoğraflı gönderi yayınlandı:',
              pr.post_id || pr.id
            );
          } else {
            console.log(
              scheduledUnix ? `[DRY RUN] Orijinal fotoğraf gönderisi (${delayMins} dk sonraya planlanacak) atlandı.` : '[DRY RUN] Orijinal fotoğraf gönderisi atlandı.'
            );
          }
        }
      } else {
        const postPng = await renderNewsCardBuffer({
          title: safeCardTitle,
          subtitle: safeCardSubtitle,
          tag: ai.cardTag || 'GÜNDEM',
          accent: ai.accent || 'red',
          type: 'post',
        });
        console.log(`Haber gönderi kartı hazır: ${postPng.length} bytes`);
        if (!dryRun) {
          const pr = await fbPostImage(postPng, 'image/png', {
            message: cleanedPostText,
            published: !scheduledUnix,
            scheduledPublishTime: scheduledUnix,
          });
          console.log(
            scheduledUnix
              ? `⏰ Haber kartı gönderisi ${delayMins} dk sonraya planlandı:`
              : '✅ Haber kartı gönderisi yayınlandı:',
            pr.post_id || pr.id
          );
        } else {
          console.log(
            scheduledUnix ? `[DRY RUN] Haber kartı gönderisi (${delayMins} dk sonraya planlanacak) atlandı.` : '[DRY RUN] Haber kartı gönderisi atlandı.'
          );
        }
      }

      const cleanTitle = safeCardTitle.replace(/\n/g, ' ');
      publishedInThisRun.push({
        title: cleanTitle,
        snippet: item.body.slice(0, 180),
        timestamp: item.timestamp,
      });
      recentSummaries.push(cleanTitle);

      if (useOriginalPhoto) {
        for (const p of approvedPhotos) {
          usedHashesSet.add(p.hash);
          usedUrlsSet.add(p.urlKey);
          state.usedImageHashes.push(p.hash);
          state.usedImageUrls.push(p.urlKey);
        }
      }

      if (!dryRun) {
        state.published.push({
          key: item.key,
          link: item.link,
          title: item.title,
          cardTitle: cleanTitle,
          snippet: item.body.replace(/\s+/g, ' ').slice(0, 140),
          visualMode: useOriginalPhoto ? 'original_photo' : 'custom_card',
          source: item.source,
          provider: aiResp.provider,
          publishedAt: new Date().toISOString(),
        });
        stateDirty = true;
      }
    } catch (pubErr) {
      console.error(`⚠️ Paylaşım hatası (${item.source}): ${pubErr.message}`);
    }
  }

  if (!dryRun && stateDirty) {
    state.published = state.published.slice(-260);
    state.usedImageHashes = [...new Set(state.usedImageHashes)].slice(-300);
    state.usedImageUrls = [...new Set(state.usedImageUrls)].slice(-300);
    state.lastUpdated = new Date().toISOString();
    fs.mkdirSync('data', { recursive: true });
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2) + '\n', 'utf8');
    if (process.env.GITHUB_OUTPUT) {
      fs.appendFileSync(process.env.GITHUB_OUTPUT, 'state_changed=true\n');
    }
  }

  console.log(`✅ Birleşik tur tamamlandı. Yayınlanan haber sayısı: ${publishedInThisRun.length}`);
  await resolveAutomationIssue({ workflowKey: 'auto-news' });
}

main().catch(async (err) => {
  console.error('❌ Hata:', err.message);
  await reportAutomationIssue({
    workflowKey: 'auto-news',
    title: 'Birleşik Haber & Kurum Takibi başarısız oldu',
    errorMessage: err.stack || err.message,
    runId: process.env.GITHUB_RUN_ID || '',
  });
  process.exit(1);
});
