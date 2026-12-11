// Manuel Haber Kartı & Facebook Metni Üretici (Gemini Fallback + Tarih Bağlamı Destekli)
const GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash-lite'];
const TR_MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const TR_DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

function formatIstanbulDateTime(ms = Date.now()) {
  const tr = new Date(ms + 3 * 3600 * 1000);
  return `${tr.getUTCDate()} ${TR_MONTHS[tr.getUTCMonth()]} ${tr.getUTCFullYear()} ${TR_DAYS[tr.getUTCDay()]}, Saat ${String(tr.getUTCHours()).padStart(2, '0')}:${String(tr.getUTCMinutes()).padStart(2, '0')}`;
}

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

function isSafePublicHttpsUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^(\d{1,3}\.){3}\d{1,3}$/.test(host) ||
      host.includes(':')
    ) {
      return false;
    }
    if (host.includes('news.google.com')) return false;
    return true;
  } catch {
    return false;
  }
}

async function fetchArticleBody(link, fallbackText) {
  if (!link || !isSafePublicHttpsUrl(link)) return fallbackText || '';

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    const r = await fetch(link, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0' },
    });
    clearTimeout(timer);
    if (!r.ok) return fallbackText || '';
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
            const cleanLd = decodeEntities(node.articleBody);
            if (cleanLd.length > jsonLdBody.length) jsonLdBody = cleanLd;
          }
        }
      } catch {}
    }

    let html = rawHtml
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<(?:nav|header|footer|aside)[\s\S]*?<\/(?:nav|header|footer|aside)>/gi, ' ');
    const otherIdx = html.indexOf('Diğer Duyurular');
    if (otherIdx > 0) html = html.slice(0, otherIdx);
    const ps = [];
    const pRe = /<p[^>]*>([\s\S]*?)<\/p>/gi;
    let pm;
    while ((pm = pRe.exec(html)) !== null) {
      const text = decodeEntities(pm[1]);
      if (text.length >= 45 && !/çerez|cookie|abone ol|tüm hakları|reklam/i.test(text)) {
        ps.push(text);
      }
      if (ps.join(' ').length > 3200) break;
    }
    const best = [ps.join('\n').trim(), jsonLdBody.trim(), fallbackText || ''].sort((a, b) => b.length - a.length)[0];
    return best ? best.slice(0, 3400) : fallbackText || '';
  } catch {
    return fallbackText || '';
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Sadece POST isteği kabul edilir.' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const title = String(body.title || '').trim();
    const snippet = String(body.snippet || '').trim();
    const link = String(body.link || '').trim();
    const source = String(body.source || 'Yerel Kaynak').trim();

    if (!title && !snippet) {
      return res.status(400).json({ ok: false, error: 'Lütfen en azından bir haber başlığı veya kısa not girin.' });
    }

    const headerKey = String(req.headers['x-gemini-key'] || '').trim();
    const headerPin = String(req.headers['x-admin-pin'] || '').trim();
    const serverKey = String(process.env.GEMINI_API_KEY || '').trim();
    const serverPin = String(process.env.ADMIN_PIN || '').trim();

    let geminiKeysRaw = '';
    if (headerKey) {
      geminiKeysRaw = headerKey;
    } else if (serverKey) {
      if (serverPin && headerPin !== serverPin) {
        return res.status(401).json({ ok: false, error: 'Yönetici PIN kodu hatalı veya eksik.' });
      }
      geminiKeysRaw = serverKey;
    } else {
      return res.status(400).json({
        ok: false,
        error: 'Gemini API anahtarı bulunamadı. Aşağıdaki "Yayın Ayarları" bölümünden Gemini API anahtarınızı girip kaydedin.',
      });
    }

    const geminiKeys = geminiKeysRaw
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean);

    const pubDate = String(body.pubDate || '').trim();
    const pubMs = pubDate ? Date.parse(pubDate) : NaN;
    const nowStr = formatIstanbulDateTime(Date.now());
    const pubStr = !Number.isNaN(pubMs) ? formatIstanbulDateTime(pubMs) : 'Belirtilmedi';

    const articleText = await fetchArticleBody(link, snippet || title);

    const prompt = [
      'Sen "Uzunköprü\'de Yaşam" Facebook sayfasının yerel haber editörüsün.',
      'Aşağıdaki haberden kart ve Facebook paylaşım içeriği üret; SADECE geçerli bir JSON objesi döndür.',
      '',
      `ŞU ANKİ TÜRKİYE TARİHİ VE SAATİ: ${nowStr}`,
      `HABERİN KAYNAK YAYIN TARİHİ: ${pubStr}`,
      '',
      'KURALLAR:',
      '1. Haberde GEÇMEYEN hiçbir bilgi, sayı, isim veya detay UYDURMA. Metinde başka ilçe/takımlara ait bilgileri Uzunköprü veya Uzunköprüspor ile karıştırma ("Ergene Stadı", Uzunköprüspor\'un Uzunköprü\'deki kendi iç saha stadıdır; iç saha maçına asla deplasman/konuk oluyor yazma).',
      '2. GÖRELİ ZAMAN DÜZELTMESİ: Haberde geçen "yarın", "bugün", "dün", "bu akşam" gibi ifadeleri haberin yayın tarihine göre hesaplayıp ŞU ANKİ TARİHE göre düzelt (ör. dün yayınlanan haberdeki "yarın" ifadesi bugün paylaşılırken "bugün" olur).',
      '3. "cardTitle": Görsel haber kartı için vurucu, sade ve okunaklı başlık (toplam 3-8 kelime, satır bölmek için \\n kullan, en fazla 3 satır, TÜMÜ BÜYÜK HARF YAPMA, normal başlık düzeninde ve %100 doğru Türkçe imla ile yaz).',
      '4. "cardSubtitle": Karttaki renkli alt başlık (mutlaka anlamlı, eksiksiz, yüklemi tam tek bir Türkçe cümle; 5-12 kelime, asla yarım veya virgülle biten ifade yazma).',
      '5. "accent": Haber türüne göre sadece biri: "red" (asayiş, kaza, operasyon, son dakika), "navy" (belediye, kaymakamlık, atama, resmi duyuru), "green" (spor, başarı, yatırım, müjde), "gold" (kültür, tarih, tarım, etkinlik).',
      '6. "facebookPost": Facebook gönderisi için 5N1K bilgileri ve tüm somut rakamlar/tarifeler/tarihler eksiksiz 2 kısa paragraflık özgün Türkçe haber özeti + en alta uygun 4-5 yerel etiket (#UzunköprüdeYaşam #Uzunköprü #Edirne vb.). DİKKAT: Sayfamızda dış link paylaşılmadığı için metinde ASLA "Detaylar haberimizde", "Gelişmeler haberimizde", "Haberin devamı sitemizde/linkte" gibi ifadeler KULLANMA! Ayrıca metinde veya hashtag\'lerde ASLA başka bir yerel gazetenin/haber sitesinin adını veya reklamını ("Hür Gazete", "#HürGazete", "gazetemize konuşan" vb.) geçirme!',
      '',
      `Kaynak: ${source}`,
      `Haber Yayın Tarihi: ${pubStr}`,
      `Başlık: ${title}`,
      `Metin / Notlar: ${articleText}`,
      '',
      'İSTENEN JSON FORMATI:',
      '{"cardTitle":"Satır 1\\nSatır 2","cardSubtitle":"Tam Türkçe açıklama cümlesi.","accent":"red","facebookPost":"Özgün haber metni..."}',
    ].join('\n');

    let lastErr = null;
    for (const key of geminiKeys) {
      for (const modelName of GEMINI_MODELS) {
        try {
          const gRes = await fetch(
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
          const data = await gRes.json();
          if (!gRes.ok || data.error) {
            throw new Error(data?.error?.message || `HTTP ${gRes.status}`);
          }
          const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          const cleaned = rawText.replace(/^```json\s*/i, '').replace(/\s*```$/, '').trim();
          const parsed = JSON.parse(cleaned);

          const validAccent = ['red', 'navy', 'gold', 'green'].includes(parsed.accent) ? parsed.accent : 'red';
          return res.status(200).json({
            ok: true,
            cardTitle: String(parsed.cardTitle || title).trim(),
            cardSubtitle: String(parsed.cardSubtitle || '').trim(),
            accent: validAccent,
            facebookPost: String(parsed.facebookPost || '')
              .replace(/[^.!?\n]*\b(?:detaylar|ayrıntılar|gelişmeler|haberin\s+(?:detayı|detayları|devamı|tamamı))[^.!?\n]*\b(?:haberimizde|sitemizde|linkte|bağlantıda|yorumda|yorumlarda|tıklayın|tıklayınız)\b[^.!?\n]*[.!?]?/gi, '')
              .replace(/#(?:uzunköprühürgazete|uzunkopruhurgazete|hürgazete|hurgazete|uzunköprügazetesi|uzunkoprugazetesi|adaletgazetesi|hudutgazetesi|gündemsaros|gundemsaros|edirnegazetesi|edirneninsesi|edirnepostası|edirnepostasi|edirnemedya|ilkhabergazetesi|edirnehaber|edirneahval|batıekspres|batiekspres|edirnesonhaber|keşanpostası|kesanpostasi|trakyagazetesi)\b/gi, '')
              .replace(/#UzunköprüydeYaşam/gi, '#UzunköprüdeYaşam')
              .replace(/#UzunkoprudeYasam/gi, '#UzunköprüdeYaşam')
              .replace(/[ \t]{2,}/g, ' ')
              .replace(/\n{3,}/g, '\n\n')
              .trim(),
          });
        } catch (err) {
          lastErr = err;
        }
      }
    }

    throw new Error(lastErr?.message || 'Gemini yanıtı alınamadı.');
  } catch (err) {
    console.error('[api/news-ai] Error:', err);
    return res.status(500).json({ ok: false, error: err?.message || 'AI içerik üretilemedi.' });
  }
}
