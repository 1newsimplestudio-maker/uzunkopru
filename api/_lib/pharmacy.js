// Uzunköprü Nöbetçi Eczane servisi
// Birincil: widget.eczaneleri.org get.php (hafif, tek istek, GPS koordinatlı, 403 engeli yok)
// Yedekler: edirneeo.org.tr (Resmi Edirne Eczacı Odası) ve eczaneler.gen.tr
const WIDGET_GET_URL =
  'https://widget.eczaneleri.org/api/widget/get.php?key=1f3b69c829e2eff0a40ca79ce64f7856&theme=light-minimal';
const ECZANELER_URL = 'https://www.eczaneler.gen.tr/nobetci-edirne-uzunkopru';
const EDIRNEEO_URL = 'https://www.edirneeo.org.tr/nobetci-eczaneler';

const TR_MONTHS = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
];
const TR_DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

function decodeHtml(str = '') {
  return str
    .replace(/&nbsp;/g, ' ')
    .replace(/&#039;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeTurkishAddress(str = '') {
  return str
    .replace(/\bKesan\b/gi, 'Keşan')
    .replace(/\bUzunkopru\b/gi, 'Uzunköprü')
    .replace(/\bPasaji\b/gi, 'Pasajı')
    .replace(/\bCaddesi\b/gi, 'Caddesi')
    .replace(/\bMahallesi\b/gi, 'Mahallesi')
    .replace(/\bAtaturk\b/gi, 'Atatürk')
    .replace(/\bInonu\b/gi, 'İnönü')
    .replace(/\bHurriyet\b/gi, 'Hürriyet')
    .replace(/\bCumhuriyet\b/gi, 'Cumhuriyet')
    .replace(/\bMuradiye\b/gi, 'Muradiye')
    .replace(/\s+/g, ' ')
    .trim();
}

function toTurkishTitleCase(str = '') {
  const asciiFixes = {
    muradıye: 'Muradiye',
    gazı: 'Gazi',
    cumhurıyet: 'Cumhuriyet',
    hurrıyet: 'Hürriyet',
    hürrıyet: 'Hürriyet',
    ıstasyon: 'İstasyon',
    ınönü: 'İnönü',
    habıb: 'Habib',
    mescıt: 'Mescit',
    demırtaş: 'Demirtaş',
    demırtas: 'Demirtaş',
    mıllî: 'Milli',
    mıllı: 'Milli',
    edırne: 'Edirne',
    eczanesı: 'Eczanesi',
    mahallesı: 'Mahallesi',
    caddesı: 'Caddesi',
    sokağı: 'Sokağı',
    beledıyesı: 'Belediyesi',
    hastanesı: 'Hastanesi',
    karşısı: 'Karşısı',
    karsısı: 'Karşısı',
  };

  return str
    .trim()
    .split(/\s+/)
    .map((word) => {
      if (!word) return '';
      if (/^no:/i.test(word)) return 'No:' + word.slice(3).toUpperCase();
      const lower = word.toLocaleLowerCase('tr-TR');
      const cleanKey = lower.replace(/[.,;:]+$/, '');
      const punct = lower.slice(cleanKey.length);
      if (asciiFixes[cleanKey]) return asciiFixes[cleanKey] + punct;
      return lower.charAt(0).toLocaleUpperCase('tr-TR') + lower.slice(1);
    })
    .join(' ');
}

function formatTrPhone(raw = '') {
  const digits = raw.replace(/\D/g, '');
  const d10 = digits.length === 11 && digits.startsWith('0') ? digits.slice(1) : digits;
  if (d10.length === 10) {
    return `0${d10.slice(0, 3)} ${d10.slice(3, 6)} ${d10.slice(6, 8)} ${d10.slice(8, 10)}`;
  }
  return raw.trim();
}

function getIstanbulToday() {
  const tr = new Date(Date.now() + 3 * 3600 * 1000);
  const day = tr.getUTCDate();
  const monthIdx = tr.getUTCMonth();
  const year = tr.getUTCFullYear();
  const dayName = TR_DAYS[tr.getUTCDay()];
  const monthName = TR_MONTHS[monthIdx];
  return {
    day,
    monthName,
    year,
    dayName,
    dayMonthKey: `${day} ${monthName}`,
    dateFull: `${day} ${monthName} ${year} • ${dayName}`,
    dateShort: `${day} ${monthName} ${dayName}`,
    dateIso: `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
  };
}

async function fetchFromEczaneleriWidget(today) {
  const res = await fetch(WIDGET_GET_URL, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      'Accept-Language': 'tr-TR,tr;q=0.9',
    },
  });
  if (!res.ok) throw new Error(`widget.eczaneleri.org HTTP ${res.status}`);
  const jsText = await res.text();

  const match = jsText.match(/var\s+eorg_html\s*=\s*"([\s\S]*?)";/);
  if (!match) throw new Error('widget.eczaneleri.org yanıtında eorg_html bulunamadı');

  const html = match[1]
    .replace(/\\"/g, '"')
    .replace(/\\\//g, '/')
    .replace(/\\n/g, ' ')
    .replace(/\\t/g, ' ');

  const pharmacies = [];
  const blockRe = /<div\s+class=["']eczane["'][^>]*>([\s\S]*?)<\/div>/gi;
  let m;
  while ((m = blockRe.exec(html)) !== null) {
    const block = m[1];
    const linkMatch = block.match(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
    const mapsUrlRaw = linkMatch ? decodeHtml(linkMatch[1]) : '';
    const nameRaw = linkMatch ? decodeHtml(linkMatch[2].replace(/<[^>]+>/g, ' ')) : '';
    if (!nameRaw) continue;

    const cleanName = toTurkishTitleCase(nameRaw);
    const phoneMatch = block.match(/<i[^>]+class=["']_p["'][^>]*><\/i>\s*:?\s*([^<\r\n]+)/i);
    const phone = formatTrPhone(phoneMatch ? decodeHtml(phoneMatch[1]) : '') || 'Telefon bilgisi yok';

    const addrMatch = block.match(/<i[^>]+class=["']_a["'][^>]*><\/i>\s*:?\s*([\s\S]*?)(?:<\/p>|$)/i);
    const addrClean = normalizeTurkishAddress(
      decodeHtml((addrMatch ? addrMatch[1] : '').replace(/<[^>]+>/g, ' '))
    );

    pharmacies.push({
      name: cleanName,
      address: addrClean || 'Uzunköprü / Edirne',
      phone,
      mapsUrl:
        mapsUrlRaw ||
        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${cleanName} Uzunköprü Edirne`)}`,
    });
  }

  if (pharmacies.length === 0) {
    throw new Error('widget.eczaneleri.org üzerinde Uzunköprü nöbetçi eczane listesi boş');
  }

  return {
    source: 'widget.eczaneleri.org',
    period: `${today.dateShort} • Ertesi gün 09:00'a kadar açık`,
    badgeText: "ERTESİ GÜN 09:00'A KADAR AÇIK",
    pharmacies,
  };
}

function parseTabPane(paneHtml) {
  if (!paneHtml) return { period: '', pharmacies: [] };
  const period = decodeHtml(
    paneHtml.match(/alert-warning[^>]*>([\s\S]*?)<\/div>/)?.[1]?.replace(/<[^>]+>/g, ' ') || ''
  );

  const pharmacies = [];
  const rowRe = /<tr>\s*<td[^>]*border-bottom[^>]*>([\s\S]*?)<\/td>\s*<\/tr>/g;
  let m;
  while ((m = rowRe.exec(paneHtml)) !== null) {
    const cell = m[1];
    const name = decodeHtml(cell.match(/class="isim"[^>]*>([\s\S]*?)<\/span>/)?.[1] || '');
    const addrRaw = cell.match(/col-lg-6[^>]*>([\s\S]*?)<\/div>/)?.[1] || '';
    const address = decodeHtml(
      addrRaw
        .replace(/<span[^>]*class="text-secondary"[\s\S]*?<\/span>/gi, '')
        .replace(/<br\s*\/?>/gi, ', ')
        .replace(/<[^>]+>/g, ' ')
    )
      .replace(/,\s*,/g, ',')
      .replace(/,\s*$/, '')
      .trim();
    const phoneRaw = decodeHtml(
      (cell.match(/col-lg-3\s+py-lg-2[^>]*>([\s\S]*?)<\/div>/)?.[1] || '').replace(/<[^>]+>/g, ' ')
    );
    const phone = formatTrPhone(phoneRaw);

    if (name) {
      pharmacies.push({
        name,
        address: address || 'Uzunköprü / Edirne',
        phone: phone || 'Telefon bilgisi yok',
        mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} Uzunköprü Edirne`)}`,
      });
    }
  }

  return { period, pharmacies };
}

async function fetchFromEczanelerGenTr(today) {
  const res = await fetch(ECZANELER_URL, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      'Accept-Language': 'tr-TR,tr;q=0.9',
    },
  });
  if (!res.ok) throw new Error(`eczaneler.gen.tr HTTP ${res.status}`);
  const html = await res.text();

  const bugunIdx = html.indexOf('id="nav-bugun"');
  const yarinIdx = html.indexOf('id="nav-yarin"');
  if (bugunIdx < 0) throw new Error('eczaneler.gen.tr nöbetçi tablosu bulunamadı');

  const bugunHtml = yarinIdx > bugunIdx ? html.slice(bugunIdx, yarinIdx) : html.slice(bugunIdx);
  const yarinHtml = yarinIdx > 0 ? html.slice(yarinIdx, yarinIdx + 5000) : '';

  const bugun = parseTabPane(bugunHtml);
  const yarin = parseTabPane(yarinHtml);

  let chosen = bugun;
  const startsWithToday = (p) =>
    p.period && p.period.toLocaleLowerCase('tr-TR').startsWith(today.dayMonthKey.toLocaleLowerCase('tr-TR'));

  if (!startsWithToday(bugun) && startsWithToday(yarin) && yarin.pharmacies.length > 0) {
    chosen = yarin;
  }

  if (chosen.pharmacies.length === 0) {
    throw new Error('eczaneler.gen.tr üzerinde Uzunköprü nöbetçi eczane listesi boş');
  }

  return {
    source: 'eczaneler.gen.tr',
    period: chosen.period || `${today.dateShort} nöbetçi eczane`,
    badgeText: "ERTESİ GÜN 09:00'A KADAR AÇIK",
    pharmacies: chosen.pharmacies,
  };
}

async function fetchFromEdirneEo(today) {
  const res = await fetch(EDIRNEEO_URL, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; UzunkoprudeYasam/1.0)' },
  });
  if (!res.ok) throw new Error(`edirneeo.org.tr HTTP ${res.status}`);
  const html = await res.text();

  const startIdx = html.search(/UZUNKÖPRÜ\s+BUGÜN\s+NÖBETÇİ\s+ECZANELER/i);
  if (startIdx < 0) throw new Error('Edirne Eczacı Odası sayfasında Uzunköprü bölümü bulunamadı');

  const rest = html.slice(startIdx + 30);
  const nextSectionIdx = rest.search(/BUGÜN\s+NÖBETÇİ\s+ECZANELER/i);
  const section = nextSectionIdx > 0 ? rest.slice(0, nextSectionIdx) : rest.slice(0, 6000);

  const pharmacies = [];
  const blockRe = /<div class="col-md-12 nobetci"[\s\S]*?<hr>/g;
  let m;
  while ((m = blockRe.exec(section)) !== null) {
    const b = m[0];
    const nameRaw = decodeHtml(b.match(/<h4[^>]*>[\s\S]*?<strong>([\s\S]*?)<\/strong>/i)?.[1] || '');
    const addrRaw = decodeHtml(
      (b.match(/fa-home[^>]*><\/i>([\s\S]*?)<br/i)?.[1] || '').replace(/<[^>]+>/g, ' ')
    );
    const phoneRaw = decodeHtml(b.match(/href="tel:([^"]+)"/i)?.[1] || '');
    const mapsUrl = b.match(/href="(https?:\/\/maps\.google\.com[^"]+)"/i)?.[1] || '';

    if (nameRaw) {
      const cleanName = toTurkishTitleCase(nameRaw);
      pharmacies.push({
        name: cleanName,
        address: addrRaw ? `${toTurkishTitleCase(addrRaw)}, Uzunköprü / Edirne` : 'Uzunköprü / Edirne',
        phone: formatTrPhone(phoneRaw) || 'Telefon bilgisi yok',
        mapsUrl:
          mapsUrl ||
          `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${cleanName} Uzunköprü Edirne`)}`,
      });
    }
  }

  if (pharmacies.length === 0) {
    throw new Error('Edirne Eczacı Odası Uzunköprü listesi boş');
  }

  return {
    source: 'edirneeo.org.tr',
    period: `${today.dateShort} • Edirne Eczacı Odası Resmi Listesi`,
    badgeText: "ERTESİ GÜN 09:00'A KADAR AÇIK",
    pharmacies,
  };
}

function buildPharmacyCaption(data) {
  const { dateFull, period, pharmacies } = data;
  const lines = [
    `💊 UZUNKÖPRÜ NÖBETÇİ ECZANE | ${dateFull}`,
    `🕒 ${period}`,
    '',
  ];

  pharmacies.forEach((p, idx) => {
    const prefix = pharmacies.length > 1 ? `${idx + 1}. ` : '';
    lines.push(`🏥 ${prefix}${p.name}`);
    lines.push(`📍 Adres: ${p.address}`);
    lines.push(`📞 Telefon: ${p.phone}`);
    if (p.mapsUrl) lines.push(`🗺️ Yol Tarifi: ${p.mapsUrl}`);
    if (idx < pharmacies.length - 1) lines.push('');
  });

  lines.push('');
  lines.push('ℹ️ Acil durumlarda eczaneye gitmeden önce telefonla teyit etmeniz önerilir.');
  lines.push('Tüm Uzunköprülü hemşehrilerimize sağlıklı ve huzurlu bir gün, hastalarımıza acil şifalar dileriz. 💛');
  lines.push('');
  lines.push('#Uzunköprü #NöbetçiEczane #UzunköprüNöbetçiEczane #UzunköprüdeYaşam #Edirne #Sağlık');

  return lines.join('\n');
}

export async function fetchUzunkopruPharmacy() {
  const today = getIstanbulToday();

  const [widgetRes, eoRes, genTrRes] = await Promise.allSettled([
    fetchFromEczaneleriWidget(today),
    fetchFromEdirneEo(today),
    fetchFromEczanelerGenTr(today),
  ]);

  let result;
  if (widgetRes.status === 'fulfilled') {
    result = widgetRes.value;
  } else if (eoRes.status === 'fulfilled') {
    result = eoRes.value;
  } else if (genTrRes.status === 'fulfilled') {
    result = genTrRes.value;
  } else {
    throw new Error(
      `Nöbetçi eczane verisi alınamadı: ${widgetRes.reason?.message || ''} | ${eoRes.reason?.message || ''} | ${genTrRes.reason?.message || ''}`
    );
  }

  const payload = {
    location: 'Uzunköprü',
    dateIso: today.dateIso,
    dateFull: today.dateFull,
    dateShort: today.dateShort,
    day: today.day,
    monthName: today.monthName,
    year: today.year,
    dayName: today.dayName,
    period: result.period,
    badgeText: result.badgeText || "ERTESİ GÜN 09:00'A KADAR AÇIK",
    source: result.source,
    pharmacies: result.pharmacies,
  };
  payload.caption = buildPharmacyCaption(payload);
  return payload;
}
