// Canlı Uzunköprü Haber Akışı (Yerel Edirne RSS + Google Haberler — Akıllı Olay Tekilleştirmeli)
import { dedupeNewsItems, isClickbaitTitle, isSocialNoiseSource } from './_lib/newsDedupe.js';

const RSS_FEEDS = [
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
];

const BLOCKED_RE =
  /hava durumu|saatlik hava|namaz vakit|imsakiye|nöbetçi eczane|günlük burç|altın fiyat|döviz kuru|sayısal loto|şans topu|süper loto|on numara/i;

function decodeEntities(str = '') {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#8217;|&#039;|&apos;/g, "'")
    .replace(/&#8220;|&#8221;|&quot;/g, '"')
    .replace(/&#8211;|&#8212;/g, '–')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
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
    if (!titleLow.includes('uzunköprü') && !hay.includes('uzunköprü')) continue;
    if (feed.isGoogle && !titleLow.includes('uzunköprü')) continue;
    if (feed.isGoogle && (isClickbaitTitle(title) || isSocialNoiseSource(source))) continue;

    const ts = pubDate ? Date.parse(pubDate) : Date.now();
    items.push({
      title,
      link,
      source,
      isGoogle: feed.isGoogle,
      pubDate,
      timestamp: Number.isNaN(ts) ? Date.now() : ts,
      snippet: desc.slice(0, 320),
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
        const xml = await r.text();
        return parseRssItems(xml, feed);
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
