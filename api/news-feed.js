// Canlı Uzunköprü Haber Akışı (Yerel Edirne RSS + Google Haberler — Akıllı Olay Tekilleştirmeli)
import { dedupeNewsItems, isClickbaitTitle, isSocialNoiseSource } from './_lib/newsDedupe.js';

const RSS_FEEDS = [
  {
    name: 'Uzunköprü Atatürk OSB',
    url: 'https://www.uzataosb.org.tr/tr/osb-paylasimlari/',
    isGoogle: false,
    type: 'uzataosb_html',
  },
  { name: 'Uzunköprü Hür Gazete', url: 'https://uzunkopruhurgazete.com/feed/', isGoogle: false },
  { name: 'Hudut Gazetesi', url: 'https://www.hudutgazetesi.com/rss', isGoogle: false },
  { name: 'Edirne Haber', url: 'https://www.edirnehaber.org/rss', isGoogle: false },
  { name: 'Edirne Ahval', url: 'https://www.edirneahval.com/rss', isGoogle: false },
  { name: 'Batı Ekspres', url: 'https://www.batiekspres.com/rss', isGoogle: false },
  { name: 'Edirne Sonhaber', url: 'https://www.edirnesonhaber.com/rss', isGoogle: false },
  {
    name: 'Google Haberler',
    url: 'https://news.google.com/rss/search?q=Uzunk%C3%B6pr%C3%BC+when:5d&hl=tr&gl=TR&ceid=TR:tr',
    isGoogle: true,
  },
  {
    name: 'Google Haberler',
    url: 'https://news.google.com/rss/search?q=(Edirne+OR+Ke%C5%9Fan+OR+%C4%B0psala+OR+Havsa+OR+Meri%C3%A7+OR+Enez)+when:2d&hl=tr&gl=TR&ceid=TR:tr',
    isGoogle: true,
  },
];

const BLOCKED_RE =
  /hava durumu|saatlik hava|namaz vakit|imsakiye|nöbetçi eczane|günlük burç|altın fiyat|döviz kuru|sayısal loto|şans topu|süper loto|on numara|vefat ve başsağlığı|vefat ilanı/i;

const EDIRNE_REGION_RE =
  /uzunköprü|edirne|keşan|ipsala|havsa|meriç|enez|lalapaşa|süloğlu|karaağaç|kapıkule|pazarkule|hamzabeyli|saros|erikli|trakya üniversitesi|selimiye/;

const ABBR_END_RE = /(?:^|\s)(?:dr|prof|doç|av|sn|no|vb|vs|mah|cad|sok|blv|apt|st|t\.c|a\.ş|ltd|şti|b|m|a)\.$/i;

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

function extractFirstCompleteSentence(text = '', maxLen = 210) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return '';

  // Cümle sonu noktalama işaretlerini tara (. ! ?), ancak "1. Amatör", "7. hafta", "Dr.", "B." gibi kısaltmaları atla
  const re = /[.!?](?:\s+|$)/g;
  let m;
  while ((m = re.exec(clean)) !== null) {
    const endIdx = m.index + 1;
    const candidate = clean.slice(0, endIdx).trim();
    const beforePunct = clean.slice(0, m.index);

    // Sayı sonrası nokta (ör. "7. hafta", "1. Amatör") cümle sonu değildir
    if (clean[m.index] === '.' && /\d$/.test(beforePunct)) continue;
    // Bilinen Türkçe kısaltmalar cümle sonu değildir
    if (clean[m.index] === '.' && ABBR_END_RE.test(candidate)) continue;
    // Çok kısa parça (ör. tek harf) atla
    if (candidate.length < 28) continue;

    if (candidate.length <= maxLen) return candidate;
    // Tek cümle 210 karakterden uzunsa noktalı virgül varsa ilk tam yargıyı al
    const semi = candidate.indexOf(';');
    if (semi >= 45 && semi <= maxLen) {
      return candidate.slice(0, semi).trim() + '.';
    }
    return candidate.slice(0, maxLen).replace(/[,;:\-\s]+$/, '').trim();
  }

  return '';
}

function buildCardFields(title, desc, source, isGoogle) {
  let cardTitle = title;
  let cardSubtitle = '';

  const titleLow = title.toLocaleLowerCase('tr-TR');
  const descLow = desc.toLocaleLowerCase('tr-TR');
  const descIsRepeat =
    isGoogle ||
    !desc ||
    desc.length < 35 ||
    descLow.startsWith(titleLow.slice(0, Math.min(30, titleLow.length)));

  if (!descIsRepeat) {
    cardSubtitle = extractFirstCompleteSentence(desc, 210);
  }

  // Eğer RSS açıklamasında tam cümle yoksa (ör. Google Haberler), başlığı "Başlık! Alt açıklama" veya "Başlık: Alt açıklama" olarak temiz böl
  if (!cardSubtitle) {
    const splitMatch = title.match(/^(.{12,70}?)[!:]\s+(.{12,140})$/);
    if (splitMatch) {
      cardTitle = splitMatch[1].trim();
      const rawSub = splitMatch[2].trim();
      cardSubtitle = /[.!?]$/.test(rawSub) ? rawSub : `${rawSub}.`;
    } else {
      cardSubtitle = '';
    }
  }

  return { cardTitle, cardSubtitle };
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
    const pubDate = decodeEntities(block.match(/<div\s+class=["']date["'][^>]*>([\s\S]*?)<\/div>/i)?.[1] || '');
    const ts = parseFlexibleDateMs(pubDate);
    if (Number.isNaN(ts)) continue;
    // Stüdyo canlı akışında yalnızca son 14 gün içindeki güncel OSB duyuruları üst sıralarda gösterilsin
    if ((Date.now() - ts) / 86400000 > 14) continue;

    const { cardTitle, cardSubtitle } = buildCardFields(title, desc, feed.name, false);
    items.push({
      title,
      cardTitle,
      cardSubtitle,
      link,
      source: feed.name,
      isGoogle: false,
      pubDate,
      timestamp: ts,
      snippet: desc.slice(0, 420),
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

    const hay = `${title} ${desc}`.toLocaleLowerCase('tr-TR');
    const titleLow = title.toLocaleLowerCase('tr-TR');
    if (BLOCKED_RE.test(titleLow)) continue;
    if (!EDIRNE_REGION_RE.test(titleLow) && !EDIRNE_REGION_RE.test(hay)) continue;
    if (feed.isGoogle && !EDIRNE_REGION_RE.test(titleLow)) continue;
    if (feed.isGoogle && (isClickbaitTitle(title) || isSocialNoiseSource(source))) continue;

    const ts = pubDate ? Date.parse(pubDate) : Date.now();
    const { cardTitle, cardSubtitle } = buildCardFields(title, desc, source, feed.isGoogle);
    items.push({
      title,
      cardTitle,
      cardSubtitle,
      link,
      source,
      isGoogle: feed.isGoogle,
      pubDate,
      timestamp: Number.isNaN(ts) ? Date.now() : ts,
      snippet: desc.slice(0, 420),
    });
  }
  return items;
}

export default async function handler(req, res) {
  try {
    const results = await Promise.allSettled(
      RSS_FEEDS.map(async (feed) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 7000);
        const r = await fetch(feed.url, {
          signal: controller.signal,
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; UzunkoprudeYasam/1.0)' },
        });
        clearTimeout(timer);
        if (!r.ok) return [];
        const bodyText = await r.text();
        return feed.type === 'uzataosb_html' ? parseUzataOsbHtml(bodyText, feed) : parseRssItems(bodyText, feed);
      })
    );

    const all = results
      .filter((x) => x.status === 'fulfilled')
      .flatMap((x) => x.value);

    const unique = dedupeNewsItems(all).slice(0, 12);

    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=900');
    return res.status(200).json({ ok: true, count: unique.length, totalScanned: all.length, items: unique });
  } catch (err) {
    console.error('[api/news-feed] Error:', err);
    return res.status(500).json({ ok: false, error: err?.message || 'Haber akışı alınamadı.' });
  }
}
