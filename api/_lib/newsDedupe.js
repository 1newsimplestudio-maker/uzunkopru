// Türkçe Yerel Haber Olay Tekilleştirme (Deduplication) Motoru
// Hem web sitesi (/api/news-feed) hem de Gemini otomatik haber botu (scripts/auto-news.mjs) tarafından kullanılır.

const STOPWORDS = new Set([
  'uzunköprü',
  'uzunköprüde',
  'uzunköprünün',
  'uzunköprüye',
  'uzunköprüden',
  'uzunkopru',
  'edirne',
  'edirnede',
  'edirnenin',
  'edirneye',
  'edirneden',
  'ilçe',
  'ilçesi',
  'ilçesinde',
  'ilçemiz',
  'ilçemizde',
  'ilçede',
  'trakya',
  'türkiye',
  'son',
  'dakika',
  'haber',
  'haberler',
  'haberleri',
  'gündem',
  'yeni',
  'için',
  'olarak',
  'ile',
  'bir',
  'daha',
  'olan',
  'oldu',
  'olduğu',
  'yapılan',
  'yapıldı',
  'edildi',
  'edilen',
  'alındı',
  'alınan',
  'göre',
  'kadar',
  'sonra',
  'önce',
  'bugün',
  'dün',
  'yarın',
  've',
  'veya',
  'de',
  'da',
  'te',
  'ta',
  'bu',
  'şu',
  'ki',
  'mi',
  'mı',
  'mu',
  'mü',
  'çok',
  'az',
  'her',
  'tüm',
  'büyük',
  'küçük',
  'ihlas',
  'ajansı',
  'ajansi',
]);

const CLICKBAIT_RE = /şaşkına çevirdi|bakın ne çıktı|görenler inanamadı|gözlerine inanamadı|şoke oldu|hayrete düşürdü|çıkanlar .*çevirdi/i;
const SOCIAL_SOURCE_RE = /^(instagram|facebook|tiktok|youtube|twitter|x\.com)$/i;

export function isClickbaitTitle(title = '') {
  return CLICKBAIT_RE.test(title);
}

export function isSocialNoiseSource(source = '') {
  return SOCIAL_SOURCE_RE.test(String(source).trim());
}

function stemTurkishToken(raw) {
  if (/^\d+$/.test(raw)) return raw; // Sayılar olay parmak izidir (ör. "9", "2027", "16")
  if (raw.length < 3) return '';
  if (STOPWORDS.has(raw)) return '';

  // Yaygın eş anlamlı yerel haber normalizasyonu
  if (/^(kaçak|kacak|düzensiz|duzensiz|mülteci|multeci)/.test(raw)) return 'duzen';
  if (/^(yakalan|bulun|çıktı|cikti|ele)/.test(raw)) return 'yakal';
  if (/^(araç|arac|nakliye)/.test(raw)) return 'arac';
  if (/^(kamyonet|kamyon)/.test(raw)) return 'kamyo';
  if (/^(göçmen|gocmen)/.test(raw)) return 'gocme';
  if (/^(sürücü|surucu|şoför|sofor)/.test(raw)) return 'suruc';
  if (/^(gözalt|gozalt)/.test(raw)) return 'gozal';
  if (/^(kasa)/.test(raw)) return 'kasa';

  // ASCII sadeleştirme + 5 karakterlik kök kesimi (Türkçe ekleri yakalamak için)
  const ascii = raw
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ş/g, 's')
    .replace(/ü/g, 'u');

  if (STOPWORDS.has(ascii)) return '';
  return ascii.length >= 6 ? ascii.slice(0, 5) : ascii;
}

export function extractEventTokens(text = '') {
  const cleaned = String(text)
    .toLocaleLowerCase('tr-TR')
    // Kesme işaretli Türkçe ekleri kökten ayır: "Uzunköprü'de" -> "Uzunköprü", "5'inci" -> "5"
    .replace(/['’ʼ`][a-zçğıöşü]+/g, ' ')
    .replace(/[^a-zçğıöşü0-9\s]/g, ' ');

  const tokens = new Set();
  for (const part of cleaned.split(/\s+/)) {
    if (!part) continue;
    const stem = stemTurkishToken(part);
    if (stem) tokens.add(stem);
  }
  return tokens;
}

export function canonicalPrefix(title = '') {
  return String(title)
    .toLocaleLowerCase('tr-TR')
    .replace(/[^a-zçğıöşü0-9]/g, '')
    .slice(0, 38);
}

function countShared(setA, setB) {
  let hit = 0;
  for (const w of setA) {
    if (setB.has(w)) hit++;
  }
  return hit;
}

export function isSameNewsEvent(a, b, { maxWindowHours = 96 } = {}) {
  if (!a || !b) return false;
  if (a.link && b.link && a.link === b.link) return true;

  const tsA = Number(a.timestamp || 0);
  const tsB = Number(b.timestamp || 0);
  // Farklı haftalardaki benzer başlıkların (ör. her hafta atılan "Belediyede Bu Hafta") birbirini kalıcı engellemesini önle
  if (tsA > 0 && tsB > 0 && Math.abs(tsA - tsB) > maxWindowHours * 3600 * 1000) {
    return false;
  }

  const prefA = canonicalPrefix(a.title);
  const prefB = canonicalPrefix(b.title);
  if (prefA.length >= 20 && prefA === prefB) return true;

  const tokA = a._titleTokens || extractEventTokens(a.title);
  const tokB = b._titleTokens || extractEventTokens(b.title);
  if (tokA.size === 0 || tokB.size === 0) return false;

  const shared = countShared(tokA, tokB);
  const minSize = Math.min(tokA.size, tokB.size);
  const overlap = shared / minSize;

  // 1. Başlık bazlı doğrudan olay eşleşmesi
  if (shared >= 3) return true;
  if (shared >= 2 && overlap >= 0.45) return true;

  // 2. Yakın zamanlı (48 saat) haberlerde başlık <-> özet çapraz kontrolü (tık tuzağı başlıkları da yakalar)
  const withinWindow = !tsA || !tsB || Math.abs(tsA - tsB) <= 48 * 3600 * 1000;
  if (withinWindow) {
    const bodyA = a._bodyTokens || extractEventTokens(`${a.title} ${a.snippet || a.body || ''}`);
    const bodyB = b._bodyTokens || extractEventTokens(`${b.title} ${b.snippet || b.body || ''}`);

    const hitAInB = countShared(tokA, bodyB);
    if (hitAInB >= 3 && hitAInB / tokA.size >= 0.4) return true;

    const hitBInA = countShared(tokB, bodyA);
    if (hitBInA >= 3 && hitBInA / tokB.size >= 0.4) return true;
  }

  return false;
}

function sourcePriority(item) {
  let score = 0;
  if (!item.isGoogle) score += 12; // Doğrudan yerel Edirne gazeteleri her zaman öncelikli
  if (SOCIAL_SOURCE_RE.test(item.source || '')) score -= 10; // Sosyal medya gönderisi yerine haber sitesi başlığını seç
  if (CLICKBAIT_RE.test(item.title || '')) score -= 8; // Tık tuzağı başlıkları en alta it
  if ((item.title || '').length > 130) score -= 4; // Aşırı uzun sosyal medya metin başlıklarını düşür
  if ((item.snippet || item.body || '').length > 140) score += 2;
  const photoUrls = Array.isArray(item.candidatePhotoUrls) ? item.candidatePhotoUrls : [];
  if (!item.isMediaSource && photoUrls.length > 0) {
    const isVideoThumb = photoUrls.length === 1 && /\/t15\.5256-10\//i.test(photoUrls[0]);
    if (photoUrls.length >= 2) score += 16;
    else if (!isVideoThumb) score += 10;
  }
  return score;
}

export function dedupeNewsItems(items) {
  // Önce tüm öğelerin token'larını bir kez hesapla
  const enriched = items.map((item) => ({
    ...item,
    _titleTokens: extractEventTokens(item.title),
    _bodyTokens: extractEventTokens(`${item.title} ${item.snippet || item.body || ''}`),
  }));

  // Yeni olanlar önce, aynı gün içinde doğrudan yerel kaynaklar öncelikli işlensin
  enriched.sort((a, b) => {
    const dayDiff = Math.abs((b.timestamp || 0) - (a.timestamp || 0));
    if (dayDiff <= 18 * 3600 * 1000) {
      const pDiff = sourcePriority(b) - sourcePriority(a);
      if (pDiff !== 0) return pDiff;
    }
    return (b.timestamp || 0) - (a.timestamp || 0);
  });

  const clusters = [];

  for (const item of enriched) {
    let matchedCluster = null;

    for (const cluster of clusters) {
      // Kümedeki ana temsilci veya ilk 5 eşleşen varyantla kıyasla
      const isMatch = cluster.members.slice(0, 5).some((m) => isSameNewsEvent(item, m));
      if (isMatch) {
        matchedCluster = cluster;
        break;
      }
    }

    if (matchedCluster) {
      matchedCluster.members.push(item);
      matchedCluster.similarCount += 1;
      if ((item.timestamp || 0) > (matchedCluster.bestTimestamp || 0)) {
        matchedCluster.bestTimestamp = item.timestamp;
      }
      // Daha kaliteli (doğrudan yerel) bir kaynak geldiyse ana temsilciyi yükselt
      if (sourcePriority(item) > sourcePriority(matchedCluster.rep)) {
        matchedCluster.rep = item;
      }
    } else {
      clusters.push({
        rep: item,
        members: [item],
        similarCount: 1,
        bestTimestamp: item.timestamp || 0,
      });
    }
  }

  // Sonucu en yeniden eskiye sırala ve iç yardımcı alanları temizle
  clusters.sort((a, b) => (b.bestTimestamp || 0) - (a.bestTimestamp || 0));

  return clusters.map((c) => {
    const { _titleTokens, _bodyTokens, ...clean } = c.rep;
    return {
      ...clean,
      similarCount: c.similarCount,
    };
  });
}
