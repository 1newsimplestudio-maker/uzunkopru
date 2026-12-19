// Uzunköprü Yıl Boyu Millî, Yerel, Dinî ve Toplumsal Özel Günler Takvimi + Özel Kart Motoru
import { ImageResponse } from '@vercel/og';
import fs from 'node:fs/promises';
import path from 'node:path';

let cachedAssets = null;

function toArrayBuffer(buf) {
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}

async function loadAssets() {
  if (cachedAssets) return cachedAssets;
  const base = path.join(process.cwd(), 'assets');
  const [f500, f700, f800, fItalic, logoWhiteBuf, logoHdBuf, bridgeBuf, ataturkBuf, edirne1930Buf] = await Promise.all([
    fs.readFile(path.join(base, 'fonts', 'PlusJakartaSans-500.ttf')),
    fs.readFile(path.join(base, 'fonts', 'PlusJakartaSans-700.ttf')),
    fs.readFile(path.join(base, 'fonts', 'PlusJakartaSans-800.ttf')),
    fs.readFile(path.join(base, 'fonts', 'PlayfairDisplay-Italic.woff')),
    fs.readFile(path.join(base, 'img', 'logo-white.png')),
    fs.readFile(path.join(base, 'img', 'logo-hd.jpg')),
    fs.readFile(path.join(base, 'img', 'bridge-bg.jpg')),
    fs.readFile(path.join(base, 'img', 'ataturk-10kasim.jpg')).catch(() => null),
    fs.readFile(path.join(base, 'posts', 'ataturk-edirne-1930-hd.jpg')).catch(() => null),
  ]);
  cachedAssets = {
    fonts: [
      { name: 'PlusJakarta', data: toArrayBuffer(f500), weight: 500, style: 'normal' },
      { name: 'PlusJakarta', data: toArrayBuffer(f700), weight: 700, style: 'normal' },
      { name: 'PlusJakarta', data: toArrayBuffer(f800), weight: 800, style: 'normal' },
      { name: 'PlayfairItalic', data: toArrayBuffer(fItalic), weight: 400, style: 'italic' },
    ],
    logoWhiteUri: `data:image/png;base64,${logoWhiteBuf.toString('base64')}`,
    logoHdUri: `data:image/jpeg;base64,${logoHdBuf.toString('base64')}`,
    bridgeUri: `data:image/jpeg;base64,${bridgeBuf.toString('base64')}`,
    ataturkUri: ataturkBuf ? `data:image/jpeg;base64,${ataturkBuf.toString('base64')}` : null,
    edirne1930Uri: edirne1930Buf ? `data:image/jpeg;base64,${edirne1930Buf.toString('base64')}` : null,
  };
  return cachedAssets;
}

function h(type, props, ...children) {
  const flat = children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false);
  return {
    type,
    props: {
      ...(props || {}),
      children: flat.length === 0 ? undefined : flat.length === 1 ? flat[0] : flat,
    },
  };
}

// ============================================================================
// 1. ÖZEL RENK PALETLERİ (0% durak zeminle birebir aynı; sıfır köprü geçiş çizgisi)
// ============================================================================
const PALETTES = {
  crimson: {
    bg: '#1c0910',
    glow: 'radial-gradient(circle at 72% 28%, rgba(220, 38, 38, 0.38) 0%, rgba(28, 9, 16, 0) 48%)',
    heroGradient: 'linear-gradient(180deg, #1c0910 0%, rgba(28, 9, 16, 0.82) 38%, rgba(16, 5, 9, 0.84) 100%)',
    topLeft: '#dc2626',
    topRight: '#f7cf6d',
    accent: '#f7cf6d',
    badgeBg: '#b91c1c',
    badgeText: '#ffffff',
    motifColor: 'rgba(247, 207, 109, 0.20)',
    bridgeOpacity: 0.72,
  },
  navyGold: {
    bg: '#07162a',
    glow: 'radial-gradient(circle at 72% 28%, rgba(200, 30, 43, 0.34) 0%, rgba(7, 22, 42, 0) 46%)',
    heroGradient: 'linear-gradient(180deg, #07162a 0%, rgba(7, 22, 42, 0.82) 38%, rgba(5, 13, 25, 0.88) 100%)',
    topLeft: '#d62839',
    topRight: '#f7cf6d',
    accent: '#f7cf6d',
    badgeBg: '#c81e2b',
    badgeText: '#ffffff',
    motifColor: 'rgba(247, 207, 109, 0.18)',
    bridgeOpacity: 0.76,
  },
  skyRepublic: {
    bg: '#081d38',
    glow: 'radial-gradient(circle at 74% 26%, rgba(56, 189, 248, 0.28) 0%, rgba(8, 29, 56, 0) 48%)',
    heroGradient: 'linear-gradient(180deg, #081d38 0%, rgba(8, 29, 56, 0.82) 38%, rgba(5, 18, 36, 0.86) 100%)',
    topLeft: '#38bdf8',
    topRight: '#f7cf6d',
    accent: '#f7cf6d',
    badgeBg: '#0369a1',
    badgeText: '#ffffff',
    motifColor: 'rgba(186, 230, 253, 0.22)',
    bridgeOpacity: 0.74,
  },
  solemn: {
    bg: '#090d14',
    glow: 'radial-gradient(circle at 74% 28%, rgba(226, 196, 120, 0.16) 0%, rgba(9, 13, 20, 0) 48%)',
    heroGradient: 'linear-gradient(180deg, #090d14 0%, rgba(9, 13, 20, 0.86) 38%, rgba(5, 7, 11, 0.90) 100%)',
    topLeft: '#475569',
    topRight: '#e2c478',
    accent: '#e2c478',
    badgeBg: '#1e293b',
    badgeText: '#f1f5f9',
    motifColor: 'rgba(226, 196, 120, 0.18)',
    bridgeOpacity: 0.56,
  },
  emeraldGold: {
    bg: '#09221d',
    glow: 'radial-gradient(circle at 74% 28%, rgba(16, 185, 129, 0.24) 0%, rgba(9, 34, 29, 0) 48%)',
    heroGradient: 'linear-gradient(180deg, #09221d 0%, rgba(9, 34, 29, 0.82) 38%, rgba(6, 22, 18, 0.88) 100%)',
    topLeft: '#10b981',
    topRight: '#f7cf6d',
    accent: '#f7cf6d',
    badgeBg: '#145345',
    badgeText: '#fef08a',
    motifColor: 'rgba(247, 207, 109, 0.20)',
    bridgeOpacity: 0.72,
  },
  royalPurple: {
    bg: '#160d2b',
    glow: 'radial-gradient(circle at 74% 28%, rgba(168, 85, 247, 0.30) 0%, rgba(22, 13, 43, 0) 48%)',
    heroGradient: 'linear-gradient(180deg, #160d2b 0%, rgba(22, 13, 43, 0.82) 38%, rgba(12, 7, 24, 0.88) 100%)',
    topLeft: '#a855f7',
    topRight: '#f7cf6d',
    accent: '#f7cf6d',
    badgeBg: '#6b21a8',
    badgeText: '#ffffff',
    motifColor: 'rgba(247, 207, 109, 0.20)',
    bridgeOpacity: 0.68,
  },
  amberEarth: {
    bg: '#1e1608',
    glow: 'radial-gradient(circle at 74% 28%, rgba(217, 119, 6, 0.32) 0%, rgba(30, 22, 8, 0) 48%)',
    heroGradient: 'linear-gradient(180deg, #1e1608 0%, rgba(30, 22, 8, 0.82) 38%, rgba(18, 13, 5, 0.88) 100%)',
    topLeft: '#d97706',
    topRight: '#fde047',
    accent: '#f7cf6d',
    badgeBg: '#b45309',
    badgeText: '#ffffff',
    motifColor: 'rgba(253, 224, 71, 0.20)',
    bridgeOpacity: 0.74,
  },
  springGreen: {
    bg: '#0b2618',
    glow: 'radial-gradient(circle at 74% 28%, rgba(34, 197, 94, 0.30) 0%, rgba(11, 38, 24, 0) 48%)',
    heroGradient: 'linear-gradient(180deg, #0b2618 0%, rgba(11, 38, 24, 0.82) 38%, rgba(7, 24, 15, 0.88) 100%)',
    topLeft: '#22c55e',
    topRight: '#f7cf6d',
    accent: '#f7cf6d',
    badgeBg: '#15803d',
    badgeText: '#ffffff',
    motifColor: 'rgba(134, 239, 172, 0.22)',
    bridgeOpacity: 0.74,
  },
  tealMed: {
    bg: '#08202c',
    glow: 'radial-gradient(circle at 74% 28%, rgba(20, 184, 166, 0.30) 0%, rgba(8, 32, 44, 0) 48%)',
    heroGradient: 'linear-gradient(180deg, #08202c 0%, rgba(8, 32, 44, 0.82) 38%, rgba(5, 20, 28, 0.88) 100%)',
    topLeft: '#14b8a6',
    topRight: '#f8fafc',
    accent: '#5eead4',
    badgeBg: '#0f766e',
    badgeText: '#ffffff',
    motifColor: 'rgba(94, 234, 212, 0.22)',
    bridgeOpacity: 0.7,
  },
  roseGold: {
    bg: '#240c18',
    glow: 'radial-gradient(circle at 74% 28%, rgba(244, 63, 94, 0.32) 0%, rgba(36, 12, 24, 0) 48%)',
    heroGradient: 'linear-gradient(180deg, #240c18 0%, rgba(36, 12, 24, 0.82) 38%, rgba(22, 7, 15, 0.88) 100%)',
    topLeft: '#f43f5e',
    topRight: '#fde68a',
    accent: '#f7cf6d',
    badgeBg: '#be123c',
    badgeText: '#ffffff',
    motifColor: 'rgba(253, 164, 175, 0.22)',
    bridgeOpacity: 0.7,
  },
  plumGold: {
    bg: '#1c0f24',
    glow: 'radial-gradient(circle at 74% 28%, rgba(217, 70, 239, 0.26) 0%, rgba(28, 15, 36, 0) 48%)',
    heroGradient: 'linear-gradient(180deg, #1c0f24 0%, rgba(28, 15, 36, 0.82) 38%, rgba(18, 9, 23, 0.88) 100%)',
    topLeft: '#c026d3',
    topRight: '#f7cf6d',
    accent: '#f7cf6d',
    badgeBg: '#86198f',
    badgeText: '#ffffff',
    motifColor: 'rgba(247, 207, 109, 0.20)',
    bridgeOpacity: 0.7,
  },
};

// ============================================================================
// 2. SATORI-UYUMLU VEKTÖREL SİMGE SETİ (Bezier & Polygon)
// ============================================================================
function renderMotifSvg(motif, size, color) {
  switch (motif) {
    case 'crescent-star':
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 200 200', fill: 'none' },
        h('path', { d: 'M118 26 C52 26 20 68 20 100 C20 132 52 174 118 174 C76 158 56 132 56 100 C56 68 76 42 118 26 Z', fill: color }),
        h('polygon', { points: '132,68 140,91 164,91 145,105 152,128 132,114 112,128 119,105 100,91 124,91', fill: color })
      );
    case 'crescent-mosque':
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 200 200', fill: 'none' },
        h('path', { d: 'M135 28 C95 28 74 52 74 74 C74 96 95 120 135 120 C110 110 98 92 98 74 C98 56 110 38 135 28 Z', fill: color }),
        h('path', { d: 'M55 156 L55 126 C55 96 145 96 145 126 L145 156 Z', fill: color }),
        h('rect', { x: 30, y: 88, width: 10, height: 68, rx: 3, fill: color }),
        h('rect', { x: 160, y: 88, width: 10, height: 68, rx: 3, fill: color }),
        h('rect', { x: 24, y: 156, width: 152, height: 12, rx: 4, fill: color })
      );
    case 'lantern':
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 200 200', fill: 'none' },
        h('rect', { x: 96, y: 12, width: 8, height: 28, fill: color }),
        h('path', { d: 'M72 44 L128 44 L144 74 L132 148 L68 148 L56 74 Z', stroke: color, strokeWidth: 8, fill: 'none' }),
        h('path', { d: 'M100 58 C88 76 82 96 82 114 C82 126 90 134 100 134 C110 134 118 126 118 114 C118 96 112 76 100 58 Z', fill: color }),
        h('rect', { x: 64, y: 152, width: 72, height: 14, rx: 5, fill: color })
      );
    case 'torch':
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 200 200', fill: 'none' },
        h('path', { d: 'M100 16 C126 42 134 68 118 86 C112 72 104 66 100 52 C92 68 84 76 82 86 C66 68 74 42 100 16 Z', fill: color }),
        h('path', { d: 'M68 92 L132 92 L116 122 L84 122 Z', fill: color }),
        h('rect', { x: 89, y: 124, width: 22, height: 58, rx: 6, fill: color })
      );
    case 'wheat':
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 200 200', fill: 'none' },
        h('rect', { x: 96, y: 40, width: 8, height: 140, rx: 4, fill: color }),
        h('path', { d: 'M96 42 C72 34 64 56 88 72 Z', fill: color }),
        h('path', { d: 'M104 42 C128 34 136 56 112 72 Z', fill: color }),
        h('path', { d: 'M96 76 C68 68 60 92 88 108 Z', fill: color }),
        h('path', { d: 'M104 76 C132 68 140 92 112 108 Z', fill: color }),
        h('path', { d: 'M96 112 C68 104 60 128 88 144 Z', fill: color }),
        h('path', { d: 'M104 112 C132 104 140 128 112 144 Z', fill: color })
      );
    case 'flower':
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 200 200', fill: 'none' },
        h('circle', { cx: 100, cy: 52, r: 24, fill: color }),
        h('circle', { cx: 146, cy: 86, r: 24, fill: color }),
        h('circle', { cx: 128, cy: 138, r: 24, fill: color }),
        h('circle', { cx: 72, cy: 138, r: 24, fill: color }),
        h('circle', { cx: 54, cy: 86, r: 24, fill: color }),
        h('circle', { cx: 100, cy: 100, r: 22, fill: color })
      );
    case 'feather-book':
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 200 200', fill: 'none' },
        h('path', { d: 'M24 62 C52 54 82 58 98 72 L98 158 C82 146 52 142 24 150 Z', fill: color }),
        h('path', { d: 'M176 62 C148 54 118 58 102 72 L102 158 C118 146 148 142 176 150 Z', fill: color }),
        h('path', { d: 'M148 22 C164 38 146 70 112 94 L104 86 C120 56 132 34 148 22 Z', fill: color })
      );
    case 'shield':
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 200 200', fill: 'none' },
        h('path', { d: 'M100 22 L164 46 L164 102 C164 142 134 168 100 182 C66 168 36 142 36 102 L36 46 Z', stroke: color, strokeWidth: 10, fill: 'none' }),
        h('polygon', { points: '100,62 110,88 138,88 115,104 124,132 100,115 76,132 85,104 62,88 90,88', fill: color })
      );
    case 'heart-med':
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 200 200', fill: 'none' },
        h('path', { d: 'M100 166 C44 132 24 98 24 68 C24 44 44 28 66 28 C82 28 94 38 100 50 C106 38 118 28 134 28 C156 28 176 44 176 68 C176 98 156 132 100 166 Z', stroke: color, strokeWidth: 10, fill: 'none' }),
        h('rect', { x: 92, y: 64, width: 16, height: 60, rx: 4, fill: color }),
        h('rect', { x: 70, y: 86, width: 60, height: 16, rx: 4, fill: color })
      );
    case 'justice-star':
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 200 200', fill: 'none' },
        h('rect', { x: 96, y: 34, width: 8, height: 126, fill: color }),
        h('rect', { x: 46, y: 52, width: 108, height: 8, rx: 4, fill: color }),
        h('path', { d: 'M38 114 L64 114 L51 64 Z', fill: color }),
        h('path', { d: 'M136 114 L162 114 L149 64 Z', fill: color }),
        h('rect', { x: 64, y: 158, width: 72, height: 12, rx: 5, fill: color })
      );
    case 'sparkles':
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 200 200', fill: 'none' },
        h('polygon', { points: '100,18 114,76 172,90 114,104 100,162 86,104 28,90 86,76', fill: color }),
        h('polygon', { points: '154,28 160,46 178,52 160,58 154,76 148,58 130,52 148,46', fill: color })
      );
    case 'laurel-crest':
    default:
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 200 200', fill: 'none' },
        h('circle', { cx: 100, cy: 100, r: 66, stroke: color, strokeWidth: 8, fill: 'none' }),
        h('polygon', { points: '100,50 112,84 148,84 119,106 130,142 100,120 70,142 81,106 52,84 88,84', fill: color })
      );
  }
}

function renderLaurelDividerSvg(widthPx = 280, color = '#f7cf6d') {
  return h(
    'svg',
    { width: widthPx, height: 32, viewBox: '0 0 280 32', fill: 'none' },
    h('line', { x1: 6, y1: 16, x2: 112, y2: 16, stroke: color, strokeWidth: 2, strokeOpacity: 0.7 }),
    h('line', { x1: 168, y1: 16, x2: 274, y2: 16, stroke: color, strokeWidth: 2, strokeOpacity: 0.7 }),
    h('polygon', { points: '140,4 144,12 152,12 146,17 148,25 140,20 132,25 134,17 128,12 136,12', fill: color })
  );
}

// ============================================================================
// 3. SABİT MİLLÎ, YEREL, KÜLTÜREL VE TOPLUMSAL GÜNLER (MM-DD)
// ============================================================================
function makeFixedEntry({ tag, title, subtitle, quote, palette, motif, yearSeal = '', hashtags }) {
  return {
    tag,
    title,
    subtitle,
    quote,
    palette,
    motif,
    yearSeal,
    caption: `${title.replace(/\n/g, ' ')}\n\n${subtitle}\n\n${hashtags}`,
  };
}

const FIXED_SPECIAL_DAYS = {
  '01-01': makeFixedEntry({
    tag: 'YENİ YIL',
    title: 'Mutlu Yıllar\nUzunköprü',
    subtitle: 'Yeni yılın ilçemize, bölgemize ve tüm vatandaşlarımıza sağlık, huzur, birlik ve bereket getirmesini dileriz.',
    quote: 'Umut, sağlık ve başarı dolu güzel bir yıl dileriz.',
    palette: 'skyRepublic',
    motif: 'sparkles',
    yearSeal: '',
    hashtags: '#UzunköprüdeYaşam #Uzunköprü #YeniYıl #Edirne',
  }),
  '03-12': makeFixedEntry({
    tag: '12 MART 1921 • İSTİKLAL MARŞI',
    title: 'İstiklal Marşı’nın Kabulü\nve Akif’i Anma Günü',
    subtitle: 'Millî mücadelemizin ölümsüz dizelerini milletimize armağan eden Millî Şairimiz Mehmet Akif Ersoy’u rahmet ve minnetle anıyoruz.',
    quote: 'Allah bu millete bir daha İstiklal Marşı yazdırmasın.',
    palette: 'navyGold',
    motif: 'feather-book',
    yearSeal: '1921',
    hashtags: '#UzunköprüdeYaşam #12Mart #İstiklalMarşı #MehmetAkifErsoy #Uzunköprü',
  }),
  '03-14': makeFixedEntry({
    tag: '14 MART • TIP BAYRAMI',
    title: 'Tüm Sağlık Çalışanlarının\nTıp Bayramı Kutlu Olsun',
    subtitle: 'İnsan sağlığı için gece gündüz demeden büyük özveriyle görev yapan tüm hekimlerimizin ve sağlık emekçilerimizin 14 Mart Tıp Bayramı kutlu olsun.',
    quote: 'Şifa dağıtan tüm ellere sonsuz teşekkürlerle.',
    palette: 'tealMed',
    motif: 'heart-med',
    yearSeal: '',
    hashtags: '#UzunköprüdeYaşam #14MartTıpBayramı #SağlıkÇalışanları #Uzunköprü',
  }),
  '03-18': makeFixedEntry({
    tag: '18 MART 1915 • ÇANAKKALE ZAFERİ',
    title: 'Çanakkale Zaferi ve\nŞehitleri Anma Günü',
    subtitle: 'Tarihe "Çanakkale Geçilmez" diye kazınan büyük destanın yıl dönümünde Gazi Mustafa Kemal Atatürk ve tüm aziz şehitlerimizi rahmetle anıyoruz.',
    quote: 'Ruhları şad, mekânları cennet olsun.',
    palette: 'crimson',
    motif: 'crescent-star',
    yearSeal: '1915',
    hashtags: '#UzunköprüdeYaşam #18Mart #ÇanakkaleGeçilmez #Uzunköprü',
  }),
  '03-21': makeFixedEntry({
    tag: '21 MART • NEVRUZ & ORMAN GÜNÜ',
    title: 'Nevruz Bayramı ve\nOrmancılık Günü Kutlu Olsun',
    subtitle: 'Baharın uyanışını, birlik ve kardeşliği simgeleyen Nevruz Bayramı’nın ve doğaya nefes katan Dünya Ormancılık Günü’nün bölgemize bereket getirmesini dileriz.',
    quote: 'Baharın müjdesi, doğanın bereketi daim olsun.',
    palette: 'springGreen',
    motif: 'flower',
    yearSeal: '',
    hashtags: '#UzunköprüdeYaşam #21Mart #NevruzBayramı #DünyaOrmancılıkGünü #Uzunköprü',
  }),
  '04-10': makeFixedEntry({
    tag: '10 NİSAN 1845 • POLİS GÜNÜ',
    title: 'Türk Polis Teşkilatı’nın\nKuruluş Yıl Dönümü Kutlu Olsun',
    subtitle: 'Halkımızın huzuru ve güvenliği için fedakârca görev yapan tüm emniyet mensuplarımızın 10 Nisan Polis Günü ve Polis Haftası kutlu olsun.',
    quote: 'Huzur ve güvenliğimizin teminatı emniyet güçlerimize saygıyla.',
    palette: 'navyGold',
    motif: 'shield',
    yearSeal: '1845',
    hashtags: '#UzunköprüdeYaşam #10Nisan #PolisGünü #TürkPolisTeşkilatı #Uzunköprü',
  }),
  '04-23': makeFixedEntry({
    tag: '23 NİSAN 1920 • MİLLÎ BAYRAM',
    title: 'Ulusal Egemenlik ve\nÇocuk Bayramı Kutlu Olsun',
    subtitle: 'Türkiye Büyük Millet Meclisinin açılışının yıl dönümünde Gazi Mustafa Kemal Atatürk’ün tüm dünya çocuklarına armağanı 23 Nisan kutlu olsun.',
    quote: 'Egemenlik kayıtsız şartsız milletindir.',
    palette: 'skyRepublic',
    motif: 'crescent-star',
    yearSeal: '1920',
    hashtags: '#UzunköprüdeYaşam #23Nisan #UlusalEgemenlik #Uzunköprü',
  }),
  '05-01': makeFixedEntry({
    tag: '1 MAYIS • EMEK VE DAYANIŞMA',
    title: '1 Mayıs Emek ve\nDayanışma Günü Kutlu Olsun',
    subtitle: 'Alın teri ve emeğiyle tarlamıza, fabrikamıza ve Uzunköprü’müze değer katan tüm işçi ve emekçilerin 1 Mayıs Emek ve Dayanışma Günü kutlu olsun.',
    quote: 'Alın teriyle üreten tüm emekçilere saygıyla.',
    palette: 'amberEarth',
    motif: 'wheat',
    yearSeal: '',
    hashtags: '#UzunköprüdeYaşam #1Mayıs #EmekVeDayanışma #Uzunköprü',
  }),
  '05-06': makeFixedEntry({
    tag: '6 MAYIS • HIDIRELLEZ',
    title: 'Baharın Müjdecisi\nHıdırellez Kutlu Olsun',
    subtitle: 'Trakya ve Balkan kültürümüzün köklü bahar geleneği Hıdırellez’in hanelerimize bolluk, bereket, sağlık ve mutluluk getirmesini dileriz.',
    quote: 'Sağlık, bereket ve bahar sevinci hep sizinle olsun.',
    palette: 'springGreen',
    motif: 'flower',
    yearSeal: '',
    hashtags: '#UzunköprüdeYaşam #Hıdırellez #6Mayıs #Trakya #Uzunköprü',
  }),
  '05-14': makeFixedEntry({
    tag: '14 MAYIS • ÇİFTÇİLER GÜNÜ',
    title: 'Dünya Çiftçiler Günü\nKutlu Olsun',
    subtitle: 'Verimli Ergene ve Trakya topraklarını alın teriyle işleyip sofralarımıza bereket taşıyan tüm çiftçilerimizin ve üreticilerimizin günü kutlu olsun.',
    quote: 'Toprağa emek veren tüm üreticilerimize minnetle.',
    palette: 'amberEarth',
    motif: 'wheat',
    yearSeal: '',
    hashtags: '#UzunköprüdeYaşam #14Mayıs #DünyaÇiftçilerGünü #Uzunköprü #Tarım',
  }),
  '05-19': makeFixedEntry({
    tag: '19 MAYIS 1919 • GENÇLİK VE SPOR',
    title: 'Atatürk’ü Anma, Gençlik\nve Spor Bayramı Kutlu Olsun',
    subtitle: '19 Mayıs 1919’da Samsun’da yakılan bağımsızlık meşalesinin yıl dönümünde Gazi Mustafa Kemal Atatürk ve silah arkadaşlarını saygıyla anıyoruz.',
    quote: 'Bütün ümidim gençliktedir.',
    palette: 'crimson',
    motif: 'torch',
    yearSeal: '1919',
    hashtags: '#UzunköprüdeYaşam #19Mayıs #GençlikVeSporBayramı #Uzunköprü',
  }),
  '05-29': makeFixedEntry({
    tag: '29 MAYIS 1453 • İSTANBUL’UN FETHİ',
    title: 'İstanbul’un Fethi’nin\nYıl Dönümü Kutlu Olsun',
    subtitle: 'Çağ açıp çağ kapatan büyük fetihle tarihimizin akışını değiştiren Fatih Sultan Mehmet Han ve şanlı ecdadımızı rahmet ve minnetle yâd ediyoruz.',
    quote: 'Tarihimizin en görkemli dönüm noktalarından biri.',
    palette: 'royalPurple',
    motif: 'laurel-crest',
    yearSeal: '1453',
    hashtags: '#UzunköprüdeYaşam #29Mayıs #İstanbulunFethi #Uzunköprü',
  }),
  '07-15': makeFixedEntry({
    tag: '15 TEMMUZ • MİLLÎ BİRLİK GÜNÜ',
    title: '15 Temmuz Demokrasi ve\nMillî Birlik Günü',
    subtitle: 'Vatanımızın bölünmez bütünlüğü ve millî irademiz uğruna can veren tüm aziz şehitlerimizi rahmetle, kahraman gazilerimizi minnetle anıyoruz.',
    quote: 'Milletimizin birlik ve beraberliği daim olsun.',
    palette: 'navyGold',
    motif: 'crescent-star',
    yearSeal: '2016',
    hashtags: '#UzunköprüdeYaşam #15Temmuz #MillîBirlikGünü #Uzunköprü',
  }),
  '08-26': makeFixedEntry({
    tag: '26 AĞUSTOS • MALAZGİRT & BÜYÜK TAARRUZ',
    title: 'Malazgirt Zaferi ve Büyük\nTaarruz’un Başlangıcı Kutlu Olsun',
    subtitle: '1071’de Anadolu’nun kapılarını açan Sultan Alparslan’ı ve 1922’de Büyük Taarruz’u başlatan Gazi Mustafa Kemal Atatürk’ü saygı ve rahmetle anıyoruz.',
    quote: 'Bin yıllık vatan sevdası, sarsılmaz zafer ruhu.',
    palette: 'crimson',
    motif: 'laurel-crest',
    yearSeal: '1071',
    hashtags: '#UzunköprüdeYaşam #26Ağustos #MalazgirtZaferi #BüyükTaarruz #Uzunköprü',
  }),
  '08-30': makeFixedEntry({
    tag: '30 AĞUSTOS 1922 • ZAFER BAYRAMI',
    title: '30 Ağustos Zafer\nBayramımız Kutlu Olsun',
    subtitle: 'Büyük Taarruz zaferinin yıl dönümünde Başkomutan Gazi Mustafa Kemal Atatürk ve İstiklal Mücadelemizin tüm kahramanlarını minnetle anıyoruz.',
    quote: 'Tarihimize altın harflerle yazılan büyük zafer.',
    palette: 'crimson',
    motif: 'crescent-star',
    yearSeal: '1922',
    hashtags: '#UzunköprüdeYaşam #30Ağustos #ZaferBayramı #Uzunköprü',
  }),
  '09-19': makeFixedEntry({
    tag: '19 EYLÜL • GAZİLER GÜNÜ',
    title: 'Kahraman Gazilerimizin\n19 Eylül Gaziler Günü Kutlu Olsun',
    subtitle: 'Vatan savunmasında gösterdikleri eşsiz cesaret ve fedakârlıkla milletimizin onuru olan tüm kahraman gazilerimize şükran ve minnetlerimizi sunuyoruz.',
    quote: 'Gazilerimize vefa, vatanımıza şükran borcumuzdur.',
    palette: 'solemn',
    motif: 'laurel-crest',
    yearSeal: '',
    hashtags: '#UzunköprüdeYaşam #19Eylül #GazilerGünü #Uzunköprü',
  }),
  '09-26': makeFixedEntry({
    tag: '26 EYLÜL 1932 • TÜRK DİL BAYRAMI',
    title: '26 Eylül Türk Dil\nBayramı Kutlu Olsun',
    subtitle: 'Kimliğimizin ve ortak kültürümüzün en güçlü bağı güzel Türkçemizi koruyan ve yaşatan tüm dil gönüllülerinin Türk Dil Bayramı kutlu olsun.',
    quote: 'Türkçemiz varlığımızın ve birliğimizin sesidir.',
    palette: 'skyRepublic',
    motif: 'feather-book',
    yearSeal: '1932',
    hashtags: '#UzunköprüdeYaşam #26Eylül #TürkDilBayramı #Türkçe #Uzunköprü',
  }),
  '10-04': makeFixedEntry({
    tag: '4 EKİM • HAYVANLARI KORUMA GÜNÜ',
    title: 'Can Dostlarımız İçin\nSevgi ve Merhamet Günü',
    subtitle: 'Dünyayı paylaştığımız tüm can dostlarımıza sahip çıkalım; bir kap su, bir kap mama ve sonsuz sevgiyle yaşamlarına umut olalım.',
    quote: 'Doğadaki her canlı yaşam hakkıyla değerlidir.',
    palette: 'springGreen',
    motif: 'heart-med',
    yearSeal: '',
    hashtags: '#UzunköprüdeYaşam #4Ekim #HayvanlarıKorumaGünü #CanDostlarımız #Uzunköprü',
  }),
  '10-29': makeFixedEntry({
    tag: '29 EKİM 1923 • CUMHURİYET BAYRAMI',
    title: 'Cumhuriyet Bayramımız\nKutlu Olsun',
    subtitle: 'Cumhuriyetimizin ilanının yıl dönümünde başta Gazi Mustafa Kemal Atatürk ve silah arkadaşları olmak üzere tüm aziz şehitlerimizi minnetle anıyoruz.',
    quote: 'Yaşasın Türkiye Cumhuriyeti.',
    palette: 'crimson',
    motif: 'crescent-star',
    yearSeal: '1923',
    hashtags: '#UzunköprüdeYaşam #29Ekim #CumhuriyetBayramı #Uzunköprü',
  }),
  '11-10': makeFixedEntry({
    tag: '10 KASIM • ATATÜRK’Ü ANMA',
    title: 'Saygı, Özlem ve\nMinnetle Anıyoruz',
    subtitle: 'Cumhuriyetimizin kurucusu Gazi Mustafa Kemal Atatürk’ü ebediyete irtihalinin yıl dönümünde rahmet, saygı ve derin bir özlemle anıyoruz.',
    quote: 'Fikirlerin, ilkelerin ve eserlerin daima yaşayacak.',
    palette: 'solemn',
    motif: 'crescent-star',
    yearSeal: '193∞',
    hashtags: '#UzunköprüdeYaşam #10Kasım #Atatürk #Uzunköprü',
  }),
  '11-15': makeFixedEntry({
    tag: '15 KASIM 1983 • KKTC',
    title: 'Kuzey Kıbrıs Türk Cumhuriyeti\nKuruluş Yıl Dönümü Kutlu Olsun',
    subtitle: 'Yavru vatan Kuzey Kıbrıs Türk Cumhuriyeti’nin kuruluş yıl dönümünde Kıbrıs Türk halkının özgürlük mücadelesini saygıyla selamlıyoruz.',
    quote: 'Kıbrıs Türkü’nün bağımsızlık ve özgürlük günü kutlu olsun.',
    palette: 'skyRepublic',
    motif: 'crescent-star',
    yearSeal: '1983',
    hashtags: '#UzunköprüdeYaşam #15Kasım #KKTC #Kıbrıs #Uzunköprü',
  }),
  '11-18': makeFixedEntry({
    tag: '18 KASIM 1922 • KURTULUŞ BAYRAMI',
    title: 'Uzunköprü’nün Kurtuluş\nGünü Kutlu Olsun',
    subtitle: 'Tarihi Taş Köprümüzün gölgesinde özgürlüğe kavuşan güzel ilçemiz Uzunköprü’nün düşman işgalinden kurtuluşunun yıl dönümü kutlu olsun.',
    quote: 'Özgürlükle, tarihle ve emekle büyüyen şehir: Uzunköprü.',
    palette: 'navyGold',
    motif: 'crescent-star',
    yearSeal: '18 KASIM',
    hashtags: '#UzunköprüdeYaşam #18Kasım #UzunköprüKurtuluş #Uzunköprü',
  }),
  '11-24': makeFixedEntry({
    tag: '24 KASIM • ÖĞRETMENLER GÜNÜ',
    title: 'Öğretmenler Günü\nKutlu Olsun',
    subtitle: 'Gelecek nesilleri sabır, sevgi ve bilgiyle yetiştiren Başöğretmen Gazi Mustafa Kemal Atatürk ve tüm değerli öğretmenlerimizin günü kutlu olsun.',
    quote: 'Fikri hür, vicdanı hür nesillerin mimarlarına saygıyla.',
    palette: 'emeraldGold',
    motif: 'torch',
    yearSeal: '',
    hashtags: '#UzunköprüdeYaşam #24Kasım #ÖğretmenlerGünü #Uzunköprü',
  }),
  '11-25': makeFixedEntry({
    tag: '25 KASIM 1922 • EDİRNE’NİN KURTULUŞU',
    title: 'Edirne’mizin Kurtuluş\nGünü Kutlu Olsun',
    subtitle: 'Serhat şehrimiz güzel Edirne’nin düşman işgalinden kurtuluşunun yıl dönümünde başta Gazi Mustafa Kemal Atatürk ve tüm kahramanlarımızı rahmetle anıyoruz.',
    quote: 'Serhat şehri Edirne ilelebet özgür ve gururla.',
    palette: 'crimson',
    motif: 'crescent-star',
    yearSeal: '1922',
    hashtags: '#UzunköprüdeYaşam #25Kasım #EdirneninKurtuluşu #Edirne #Uzunköprü',
  }),
  '12-05': makeFixedEntry({
    tag: '5 ARALIK 1934 • KADIN HAKLARI GÜNÜ',
    title: 'Türk Kadınına Seçme ve\nSeçilme Hakkı Verilişi Kutlu Olsun',
    subtitle: 'Cumhuriyetimizin aydınlık yüzü Türk kadınlarının hak ettiği toplumsal haklara kavuşmasının yıl dönümü ve Kadın Hakları Günü kutlu olsun.',
    quote: 'Dünyada her şey kadının eseridir.',
    palette: 'plumGold',
    motif: 'justice-star',
    yearSeal: '1934',
    hashtags: '#UzunköprüdeYaşam #5Aralık #KadınHaklarıGünü #Uzunköprü',
  }),
  '12-13': makeFixedEntry({
    tag: '12–18 ARALIK • YERLİ MALI HAFTASI',
    title: 'Tutum, Yatırım ve Türk\nMalları Haftası Kutlu Olsun',
    subtitle: 'Yerli üretimi, tasarrufu ve ilçemizin kendi çiftçi ve esnafının emeğini desteklemek geleceğimize yapılan en güçlü yatırımdır.',
    quote: 'Yerli üretelim, emeğimize ve geleceğimize sahip çıkalım.',
    palette: 'amberEarth',
    motif: 'wheat',
    yearSeal: '',
    hashtags: '#UzunköprüdeYaşam #YerliMalıHaftası #YerliÜretim #Uzunköprü',
  }),
  '12-23': makeFixedEntry({
    tag: '23 ARALIK 1930 • EDİRNE HATIRASI',
    title: 'Atatürk’ün Edirne’ye\nGelişi Kutlu Olsun',
    subtitle: '23 Aralık 1930’da serhat şehrimiz Edirne’yi teşrif ederek halkımızla kucaklaşan Gazi Mustafa Kemal Atatürk’ü sevgi, saygı ve özlemle anıyoruz.',
    quote: 'Tarihî 1930 Edirne ziyareti hatırasıyla, sonsuz saygıyla.',
    palette: 'solemn',
    motif: 'crescent-star',
    yearSeal: '1930',
    hashtags: '#UzunköprüdeYaşam #23Aralık #AtatürkEdirnede #Edirne #Uzunköprü',
  }),
  '12-27': makeFixedEntry({
    tag: '27 ARALIK 1936 • MEHMET AKİF ERSOY',
    title: 'Millî Şairimiz Mehmet Akif\nErsoy’u Rahmetle Anıyoruz',
    subtitle: 'İstiklal Marşımızın yazarı, vatan ve iman şairi büyük fikir adamı Mehmet Akif Ersoy’u vefatının yıl dönümünde rahmet, saygı ve minnetle yâd ediyoruz.',
    quote: 'Sahipsiz olan memleketin batması haktır; sen sahip olursan bu vatan batmayacaktır.',
    palette: 'solemn',
    motif: 'feather-book',
    yearSeal: '1936',
    hashtags: '#UzunköprüdeYaşam #27Aralık #MehmetAkifErsoy #Uzunköprü',
  }),
  '12-31': makeFixedEntry({
    tag: '31 ARALIK • MEKKE’NİN FETHİ',
    title: 'Mekke’nin Fethi’nin\nYıl Dönümü Mübarek Olsun',
    subtitle: 'Barış, merhamet ve affın tarihî simgesi Mekke’nin Fethi’nin yıl dönümünün gönüllerimize huzur, ülkemize ve tüm insanlığa hayırlar getirmesini dileriz.',
    quote: 'Sevgi, barış ve kardeşlik iklimi daim olsun.',
    palette: 'emeraldGold',
    motif: 'crescent-mosque',
    yearSeal: '',
    hashtags: '#UzunköprüdeYaşam #MekkeninFethi #31Aralık #Uzunköprü',
  }),
};

// ============================================================================
// 4. DİYANET DİNÎ GÜNLER TAKVİMİ (2026 - 2028) & HAREKETLİ GÜNLER
// ============================================================================
function makeReligious(tag, title, subtitle, motif = 'crescent-mosque') {
  return makeFixedEntry({
    tag,
    title,
    subtitle,
    quote: 'Uzunköprü’de birlik, huzur ve bereket daim olsun.',
    palette: 'emeraldGold',
    motif,
    hashtags: '#UzunköprüdeYaşam #Uzunköprü #HayırlıGünler #Edirne',
  });
}

function makeKandil(name, subtitle) {
  return makeReligious('MÜBAREK KANDİL', `${name}\nMübarek Olsun`, subtitle, 'crescent-mosque');
}

function makeBayram(name, subtitle) {
  return makeReligious('HAYIRLI BAYRAMLAR', `${name}nız\nMübarek Olsun`, subtitle, 'lantern');
}

const RELIGIOUS_SPECIAL_DAYS = {
  '2026-12-10': makeKandil('Regaip Kandili', 'Üç ayların başlangıcı ve Regaip Kandili’nin ilçemize, ülkemize ve tüm İslam âlemine hayırlar getirmesini dileriz.'),
  '2027-01-04': makeKandil('Miraç Kandili', 'Mübarek Miraç Kandili’nin gönüllerimize huzur, hanelerimize bereket getirmesini temenni ederiz.'),
  '2027-01-22': makeKandil('Berat Kandili', 'Berat Kandili’nin birlik, kardeşlik ve muhabbet bağlarımızı güçlendirmesini dileriz.'),
  '2027-02-08': makeReligious('RAMAZAN BAŞLANGICI', 'Hoş Geldin On Bir Ayın\nSultanı Ramazan', 'Rahmet, bereket ve mağfiret ayı Ramazan-ı Şerif’in ilçemize ve tüm hemşehrilerimize hayırlı olmasını dileriz.', 'lantern'),
  '2027-03-05': makeKandil('Kadir Gecesi', 'Bin aydan daha hayırlı mübarek Kadir Gecesi’nin sağlık, barış ve huzura vesile olmasını dileriz.'),
  '2027-03-09': makeBayram('Ramazan Bayramı', 'Ramazan Bayramı’nın Uzunköprü’müze ve tüm vatandaşlarımıza sağlık, mutluluk ve huzur getirmesini dileriz.'),
  '2027-05-16': makeBayram('Kurban Bayramı', 'Mübarek Kurban Bayramı’nın sevdiklerinizle paylaşacağınız bereketli, huzurlu ve sağlıklı günlere vesile olmasını dileriz.'),
  '2027-06-06': makeReligious('HİCRİ YILBAŞI • 1 MUHARREM', 'Hicri Yılbaşınız\nMübarek Olsun', 'Yeni Hicri yılın Uzunköprü’müze, ülkemize ve tüm İslam âlemine barış, sağlık ve bereket getirmesini temenni ederiz.', 'crescent-mosque'),
  '2027-06-15': makeReligious('10 MUHARREM • AŞURE GÜNÜ', 'Bereket ve Paylaşma Günü\nAşure Günü Mübarek Olsun', 'Paylaşmanın, dayanışmanın ve şükrün simgesi mübarek Aşure Günü’nün hanelerimize bolluk ve kardeşlik getirmesini dileriz.', 'lantern'),
  '2027-08-13': makeKandil('Mevlid Kandili', 'Alemlere rahmet olarak gönderilen Peygamber Efendimizin doğum yıl dönümü Mevlid Kandili mübarek olsun.'),
  '2027-12-02': makeKandil('Regaip Kandili', 'Üç ayların feyzini taşıyan Regaip Kandili’nin hanelerimize huzur ve bereket getirmesini dileriz.'),
  '2027-12-24': makeKandil('Miraç Kandili', 'Mübarek Miraç Kandili’nin ilçemize, ülkemize ve tüm İslam âlemine hayırlar getirmesini dileriz.'),
  '2028-01-12': makeKandil('Berat Kandili', 'Mübarek Berat Kandili’nin tüm hemşehrilerimize huzur, sağlık ve bereket getirmesini dileriz.'),
  '2028-01-28': makeReligious('RAMAZAN BAŞLANGICI', 'Hoş Geldin On Bir Ayın\nSultanı Ramazan', 'Rahmet ve bereket ayı Ramazan-ı Şerif’in Uzunköprü’müze hayırlar getirmesini dileriz.', 'lantern'),
  '2028-02-22': makeKandil('Kadir Gecesi', 'Mübarek Kadir Gecesi’nin sağlık, esenlik ve hayırlara vesile olmasını temenni ederiz.'),
  '2028-02-26': makeBayram('Ramazan Bayramı', 'Ramazan Bayramı’nın tüm hemşehrilerimize huzur, mutluluk ve bereket getirmesini dileriz.'),
  '2028-05-05': makeBayram('Kurban Bayramı', 'Mübarek Kurban Bayramı’nın sevdiklerinizle paylaşacağınız sağlık ve huzur dolu günler getirmesini dileriz.'),
  '2028-05-25': makeReligious('HİCRİ YILBAŞI • 1 MUHARREM', 'Hicri Yılbaşınız\nMübarek Olsun', 'Yeni Hicri yılın Uzunköprü’müze ve tüm İslam âlemine hayır, sağlık ve esenlik getirmesini temenni ederiz.', 'crescent-mosque'),
  '2028-06-03': makeReligious('10 MUHARREM • AŞURE GÜNÜ', 'Bereket ve Paylaşma Günü\nAşure Günü Mübarek Olsun', 'Paylaşmanın ve kardeşliğin simgesi Aşure Günü’nün hanelerimize bolluk ve bereket getirmesini dileriz.', 'lantern'),
  '2028-08-02': makeKandil('Mevlid Kandili', 'Mevlid Kandili’nin birlik, sevgi ve kardeşliğimizi pekiştirmesini temenni ederiz.'),
  '2028-11-23': makeKandil('Regaip Kandili', 'Regaip Kandili’nin hanelerimize huzur, gönüllerimize ferahlık getirmesini dileriz.'),
  '2028-12-13': makeKandil('Miraç Kandili', 'Mübarek Miraç Kandili’nin tüm ilçemize sağlık ve hayırlar getirmesini dileriz.'),
  '2028-12-30': makeKandil('Berat Kandili', 'Mübarek Berat Kandili’nin birlik ve beraberliğimize vesile olmasını dileriz.'),
};

function getNthWeekdayOfMonth(year, month1Based, targetDayOfWeek, nth) {
  const firstDow = new Date(Date.UTC(year, month1Based - 1, 1)).getUTCDay();
  const offset = (targetDayOfWeek - firstDow + 7) % 7;
  return 1 + offset + (nth - 1) * 7;
}

function getMovableSpecialDay(dateIso) {
  const [y, m, d] = String(dateIso || '').split('-').map(Number);
  if (!y || !m || !d) return null;

  // Anneler Günü: Mayıs ayının 2. Pazarı
  if (m === 5 && d === getNthWeekdayOfMonth(y, 5, 0, 2)) {
    return makeFixedEntry({
      tag: 'ANNELER GÜNÜ',
      title: 'Tüm Annelerimizin\nAnneler Günü Kutlu Olsun',
      subtitle: 'Karşılıksız sevgileri, sabırları ve şefkatleriyle hayatımıza anlam katan tüm annelerimizin ve anne adaylarımızın Anneler Günü kutlu olsun.',
      quote: 'Sevgisiyle dünyayı güzelleştiren tüm annelere minnetle.',
      palette: 'roseGold',
      motif: 'flower',
      hashtags: '#UzunköprüdeYaşam #AnnelerGünü #Uzunköprü #Edirne',
    });
  }

  // Babalar Günü: Haziran ayının 3. Pazarı
  if (m === 6 && d === getNthWeekdayOfMonth(y, 6, 0, 3)) {
    return makeFixedEntry({
      tag: 'BABALAR GÜNÜ',
      title: 'Tüm Babalarımızın\nBabalar Günü Kutlu Olsun',
      subtitle: 'Gölgesiyle güç veren, emeği ve sevgisiyle ailesine her daim dayanak olan tüm babalarımızın Babalar Günü’nü saygı ve sevgiyle kutlarız.',
      quote: 'Varlığıyla güven veren tüm babalara sonsuz sevgiyle.',
      palette: 'navyGold',
      motif: 'laurel-crest',
      hashtags: '#UzunköprüdeYaşam #BabalarGünü #Uzunköprü #Edirne',
    });
  }

  return null;
}

export function getSpecialDayForDate(dateIso) {
  const mmdd = String(dateIso || '').slice(5, 10);
  if (FIXED_SPECIAL_DAYS[mmdd]) {
    const entry = { ...FIXED_SPECIAL_DAYS[mmdd], dateIso };
    if (mmdd === '01-01') {
      const yr = String(dateIso || '').slice(0, 4) || String(new Date().getUTCFullYear());
      entry.tag = `YENİ YIL • ${yr}`;
      entry.yearSeal = yr;
    }
    return entry;
  }
  if (RELIGIOUS_SPECIAL_DAYS[dateIso]) return { ...RELIGIOUS_SPECIAL_DAYS[dateIso], dateIso };
  const movable = getMovableSpecialDay(dateIso);
  if (movable) return { ...movable, dateIso };
  return null;
}

// ============================================================================
// 5. ÖZEL FOTOĞRAFLI & VEKTÖREL TASARIM YERLEŞİMLERİ
// ============================================================================
function buildNov10MemorialElement(assets, specialDay, isStory) {
  const width = isStory ? 1080 : 1350;
  const height = isStory ? 1920 : 1080;
  const gold = '#e5c579';
  const padX = isStory ? 74 : 72;
  const padTop = isStory ? 78 : 54;
  const padBottom = isStory ? 64 : 44;
  const logoSize = isStory ? 148 : 112;

  const portraitLayer = assets.ataturkUri
    ? isStory
      ? h(
          'div',
          { style: { position: 'absolute', top: 150, left: 0, width, height: 1080, display: 'flex', overflow: 'hidden' } },
          h('img', { src: assets.ataturkUri, width, height: 1080, style: { width, height: 1080, objectFit: 'cover', objectPosition: '50% 0%', opacity: 0.9 } }),
          h('div', {
            style: {
              position: 'absolute',
              inset: 0,
              width,
              height: 1080,
              backgroundImage: 'linear-gradient(180deg, #05070b 0%, rgba(5, 7, 11, 0.12) 22%, rgba(5, 7, 11, 0.18) 65%, #05070b 100%)',
            },
          })
        )
      : h(
          'div',
          { style: { position: 'absolute', top: 0, right: 0, width: 780, height, display: 'flex', overflow: 'hidden' } },
          h('img', { src: assets.ataturkUri, width: 780, height, style: { width: 780, height, objectFit: 'cover', objectPosition: '50% 12%', opacity: 0.9 } }),
          h('div', {
            style: {
              position: 'absolute',
              inset: 0,
              width: 780,
              height,
              backgroundImage: 'linear-gradient(90deg, #05070b 0%, rgba(5, 7, 11, 0.82) 22%, rgba(5, 7, 11, 0.22) 58%, rgba(5, 7, 11, 0.32) 100%)',
            },
          }),
          h('div', {
            style: {
              position: 'absolute',
              inset: 0,
              width: 780,
              height,
              backgroundImage: 'linear-gradient(180deg, rgba(5, 7, 11, 0.35) 0%, rgba(5, 7, 11, 0) 35%, rgba(5, 7, 11, 0.86) 86%, #05070b 100%)',
            },
          })
        )
    : null;

  return h(
    'div',
    {
      style: {
        position: 'relative',
        width,
        height,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        backgroundColor: '#05070b',
        backgroundImage: 'radial-gradient(circle at 74% 38%, rgba(229, 197, 121, 0.14) 0%, rgba(5, 7, 11, 0) 58%)',
        color: '#ffffff',
        fontFamily: 'PlusJakarta',
        overflow: 'hidden',
      },
    },
    portraitLayer,
    h('div', { style: { position: 'absolute', top: 0, left: 0, width, height: 6, backgroundColor: gold } }),
    h(
      'div',
      {
        style: {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          width: '100%',
          height: '100%',
          padding: `${padTop}px ${padX}px ${padBottom}px ${padX}px`,
        },
      },
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: '100%' } },
        h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: 10 } },
          h('div', { style: { display: 'flex', fontSize: isStory ? 24 : 20, fontWeight: 800, letterSpacing: '2.2px', color: gold } }, "UZUNKÖPRÜ'DE YAŞAM"),
          h(
            'div',
            {
              style: {
                display: 'flex',
                alignItems: 'center',
                backgroundColor: 'rgba(229, 197, 121, 0.14)',
                border: '1.5px solid rgba(229, 197, 121, 0.48)',
                borderRadius: 999,
                padding: isStory ? '8px 22px' : '7px 20px',
                fontSize: isStory ? 21 : 17,
                fontWeight: 800,
                letterSpacing: '1.8px',
                color: gold,
              },
            },
            '10 KASIM  •  09:05'
          )
        ),
        h('img', { src: assets.logoWhiteUri, width: logoSize, height: logoSize, style: { width: logoSize, height: logoSize, opacity: 0.94 } })
      ),
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', maxWidth: isStory ? '100%' : 650, marginTop: isStory ? 620 : 0, gap: isStory ? 22 : 16 } },
        h('div', { style: { display: 'flex', fontSize: isStory ? 74 : 62, fontWeight: 800, letterSpacing: '2px', color: gold, lineHeight: 1.0 } }, '1881 – 193∞'),
        h('div', { style: { display: 'flex', width: 118, height: 5, backgroundColor: gold, borderRadius: 3 } }),
        h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: 4 } },
          h('div', { style: { display: 'flex', fontSize: isStory ? 66 : 56, fontWeight: 800, color: '#ffffff', lineHeight: 1.12 } }, 'Saygı, Özlem ve'),
          h('div', { style: { display: 'flex', fontSize: isStory ? 66 : 56, fontWeight: 800, color: '#ffffff', lineHeight: 1.12 } }, 'Minnetle Anıyoruz')
        ),
        h('div', { style: { display: 'flex', fontSize: isStory ? 30 : 24, fontWeight: 500, color: '#d7e0ea', lineHeight: 1.48, marginTop: 4 } }, specialDay.subtitle)
      ),
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: isStory ? 'column' : 'row',
            justifyContent: 'space-between',
            alignItems: isStory ? 'flex-start' : 'flex-end',
            width: '100%',
            borderTop: '1.5px solid rgba(229, 197, 121, 0.34)',
            paddingTop: isStory ? 24 : 18,
            gap: 14,
          },
        },
        h('div', { style: { display: 'flex', fontFamily: 'PlayfairItalic', fontStyle: 'italic', fontSize: isStory ? 30 : 25, color: gold } }, specialDay.quote),
        h('div', { style: { display: 'flex', fontSize: isStory ? 22 : 19, fontWeight: 800, color: '#ffffff' } }, "Uzunköprü'de Yaşam © 2026")
      )
    )
  );
}

function buildDec23EdirneElement(assets, specialDay, isStory) {
  const width = isStory ? 1080 : 1350;
  const height = isStory ? 1920 : 1080;
  const gold = '#f2cc78';
  const padX = isStory ? 68 : 68;
  const padTop = isStory ? 74 : 46;
  const padBottom = isStory ? 58 : 38;
  const logoSize = isStory ? 196 : 164;

  const photoBox = assets.edirne1930Uri
    ? h(
        'div',
        {
          style: {
            position: 'relative',
            width: '100%',
            height: isStory ? 620 : 410,
            borderRadius: 20,
            overflow: 'hidden',
            border: '2px solid rgba(242, 204, 120, 0.58)',
            display: 'flex',
          },
        },
        h('img', {
          src: assets.edirne1930Uri,
          width: width - padX * 2,
          height: isStory ? 620 : 410,
          style: { width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 24%' },
        }),
        h('div', {
          style: {
            position: 'absolute',
            inset: 0,
            backgroundImage: 'linear-gradient(180deg, rgba(10,16,28,0) 62%, rgba(10,16,28,0.82) 100%)',
          },
        }),
        h(
          'div',
          {
            style: {
              position: 'absolute',
              bottom: 14,
              left: 20,
              display: 'flex',
              fontSize: isStory ? 18 : 15,
              fontWeight: 700,
              letterSpacing: '1.2px',
              color: gold,
            },
          },
          'ARŞİV FOTOĞRAFI  •  EDİRNE  •  23 ARALIK 1930'
        )
      )
    : null;

  return h(
    'div',
    {
      style: {
        position: 'relative',
        width,
        height,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        backgroundColor: '#0c1628',
        backgroundImage: 'radial-gradient(circle at 80% 18%, rgba(242, 204, 120, 0.18) 0%, rgba(12, 22, 40, 0) 50%)',
        color: '#ffffff',
        fontFamily: 'PlusJakarta',
        padding: `${padTop}px ${padX}px ${padBottom}px ${padX}px`,
        overflow: 'hidden',
      },
    },
    h('div', { style: { position: 'absolute', top: 0, left: 0, width, height: 8, backgroundColor: gold } }),
    h(
      'div',
      { style: { display: 'flex', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: '100%' } },
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', gap: 10 } },
        h('div', { style: { display: 'flex', fontSize: isStory ? 28 : 24, fontWeight: 800, letterSpacing: '1.8px', color: gold } }, "UZUNKÖPRÜ'DE YAŞAM"),
        h(
          'div',
          {
            style: {
              display: 'flex',
              backgroundColor: 'rgba(242, 204, 120, 0.16)',
              border: '1.5px solid rgba(242, 204, 120, 0.50)',
              color: gold,
              borderRadius: 999,
              padding: isStory ? '9px 24px' : '7px 20px',
              fontSize: isStory ? 20 : 17,
              fontWeight: 800,
              letterSpacing: '1.6px',
            },
          },
          specialDay.tag
        )
      ),
      h(
        'div',
        {
          style: {
            display: 'flex',
            width: logoSize,
            height: logoSize,
            borderRadius: Math.round(logoSize / 2),
            overflow: 'hidden',
            border: '2px solid rgba(242, 204, 120, 0.48)',
            backgroundColor: '#0b2d4b',
          },
        },
        h('img', { src: assets.logoHdUri, width: logoSize, height: logoSize, style: { width: logoSize, height: logoSize, objectFit: 'contain' } })
      )
    ),
    photoBox,
    h(
      'div',
      { style: { display: 'flex', flexDirection: 'column', gap: isStory ? 18 : 10, width: '100%' } },
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', gap: 2 } },
        ...String(specialDay.title || '')
          .split('\n')
          .map((ln) => h('div', { style: { display: 'flex', fontSize: isStory ? 54 : 44, fontWeight: 800, color: '#ffffff', lineHeight: 1.12 } }, ln))
      ),
      h('div', { style: { display: 'flex', fontSize: isStory ? 28 : 22, fontWeight: 500, color: '#dbe7f5', lineHeight: 1.45 } }, specialDay.subtitle)
    ),
    h(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: isStory ? 'column' : 'row',
          justifyContent: 'space-between',
          alignItems: isStory ? 'flex-start' : 'flex-end',
          width: '100%',
          borderTop: '1.5px solid rgba(242, 204, 120, 0.42)',
          paddingTop: isStory ? 20 : 14,
          gap: 10,
        },
      },
      h('div', { style: { display: 'flex', fontFamily: 'PlayfairItalic', fontStyle: 'italic', fontSize: isStory ? 28 : 23, color: gold } }, specialDay.quote),
      h('div', { style: { display: 'flex', fontSize: isStory ? 22 : 19, fontWeight: 800, color: '#ffffff' } }, "Uzunköprü'de Yaşam © 2026")
    )
  );
}

function buildBespokeThemedElement(assets, specialDay, isStory) {
  const width = isStory ? 1080 : 1350;
  const height = isStory ? 1920 : 1080;
  const p = PALETTES[specialDay.palette] || PALETTES.navyGold;
  const padX = isStory ? 74 : 74;
  const padTop = isStory ? 76 : 48;
  const padBottom = isStory ? 60 : 38;
  const logoSize = isStory ? 214 : 186;
  const botH = isStory ? 760 : 440;
  const titleLines = String(specialDay.title || '').split('\n').filter(Boolean);
  const headlineSize = isStory ? (titleLines.some((l) => l.length > 22) ? 54 : 62) : titleLines.some((l) => l.length > 24) ? 46 : 52;

  return h(
    'div',
    {
      style: {
        position: 'relative',
        width,
        height,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        backgroundColor: p.bg,
        backgroundImage: p.glow,
        color: '#ffffff',
        fontFamily: 'PlusJakarta',
        overflow: 'hidden',
      },
    },
    h('div', { style: { position: 'absolute', top: 0, left: 0, width: Math.round(width * 0.5), height: 8, backgroundColor: p.topLeft } }),
    h('div', { style: { position: 'absolute', top: 0, right: 0, width: Math.round(width * 0.5), height: 8, backgroundColor: p.topRight } }),
    h(
      'div',
      {
        style: {
          position: 'absolute',
          top: isStory ? 330 : 245,
          right: isStory ? 390 : 120,
          display: 'flex',
        },
      },
      renderMotifSvg(specialDay.motif || 'crescent-star', isStory ? 300 : 250, p.motifColor)
    ),
    h(
      'div',
      { style: { position: 'absolute', bottom: 0, left: 0, width, height: botH, display: 'flex', overflow: 'hidden' } },
      h('img', { src: assets.bridgeUri, width, height: botH, style: { width, height: botH, objectFit: 'cover', opacity: p.bridgeOpacity } }),
      h('div', { style: { position: 'absolute', inset: 0, width, height: botH, backgroundImage: p.heroGradient } })
    ),
    h(
      'div',
      {
        style: {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          width: '100%',
          height: '100%',
          padding: `${padTop}px ${padX}px ${padBottom}px ${padX}px`,
        },
      },
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: '100%' } },
        h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 12, maxWidth: width - padX * 2 - logoSize - 24 } },
          h('div', { style: { display: 'flex', fontSize: isStory ? 32 : 28, fontWeight: 800, letterSpacing: '1.8px', color: p.accent } }, "UZUNKÖPRÜ'DE YAŞAM"),
          h(
            'div',
            {
              style: {
                display: 'flex',
                alignItems: 'center',
                backgroundColor: p.badgeBg,
                color: p.badgeText,
                borderRadius: 999,
                padding: isStory ? '10px 26px' : '8px 22px',
                fontSize: isStory ? 21 : 17,
                fontWeight: 800,
                letterSpacing: '1.6px',
              },
            },
            specialDay.tag
          )
        ),
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: logoSize,
              height: logoSize,
              borderRadius: Math.round(logoSize / 2),
              overflow: 'hidden',
              border: '2px solid rgba(255, 255, 255, 0.22)',
              backgroundColor: '#0b2d4b',
            },
          },
          h('img', { src: assets.logoHdUri, width: logoSize, height: logoSize, style: { width: logoSize, height: logoSize, objectFit: 'contain' } })
        )
      ),
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            alignItems: isStory ? 'center' : 'flex-start',
            textAlign: isStory ? 'center' : 'left',
            width: '100%',
            gap: isStory ? 22 : 14,
            marginBottom: isStory ? 50 : 8,
          },
        },
        specialDay.yearSeal
          ? h('div', { style: { display: 'flex', fontSize: isStory ? 84 : 74, fontWeight: 800, color: p.accent, letterSpacing: '2px', lineHeight: 0.96 } }, specialDay.yearSeal)
          : null,
        h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: 2, alignItems: isStory ? 'center' : 'flex-start' } },
          ...titleLines.map((ln) => h('div', { style: { display: 'flex', fontSize: headlineSize, fontWeight: 800, color: '#ffffff', lineHeight: 1.12 } }, ln))
        ),
        h('div', { style: { display: 'flex', marginTop: 4 } }, renderLaurelDividerSvg(isStory ? 320 : 280, p.accent)),
        h(
          'div',
          {
            style: {
              display: 'flex',
              fontSize: isStory ? 31 : 25,
              fontWeight: 500,
              color: '#e5eef9',
              lineHeight: 1.46,
              maxWidth: isStory ? '100%' : 950,
            },
          },
          specialDay.subtitle
        )
      ),
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            width: '100%',
            borderTop: '2px solid rgba(255, 255, 255, 0.24)',
            paddingTop: isStory ? 24 : 16,
            gap: isStory ? 16 : 8,
          },
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              justifyContent: 'center',
              width: '100%',
              fontFamily: 'PlayfairItalic',
              fontStyle: 'italic',
              fontSize: isStory ? 34 : 26,
              color: p.accent,
              textAlign: 'center',
            },
          },
          specialDay.quote
        ),
        h(
          'div',
          {
            style: {
              display: 'flex',
              justifyContent: 'center',
              width: '100%',
              fontSize: isStory ? 26 : 22,
              fontWeight: 800,
              color: '#ffffff',
              textAlign: 'center',
            },
          },
          "Uzunköprü'de Yaşam © 2026"
        )
      )
    )
  );
}

export async function renderSpecialDayCardBuffer(specialDay, type = 'post') {
  const assets = await loadAssets();
  const isStory = type === 'story';
  const width = isStory ? 1080 : 1350;
  const height = isStory ? 1920 : 1080;

  const mmdd = String(specialDay.dateIso || '').slice(5, 10);
  let element;
  if (mmdd === '11-10') {
    element = buildNov10MemorialElement(assets, specialDay, isStory);
  } else if (mmdd === '12-23') {
    element = buildDec23EdirneElement(assets, specialDay, isStory);
  } else {
    element = buildBespokeThemedElement(assets, specialDay, isStory);
  }

  const imageResponse = new ImageResponse(element, { width, height, fonts: assets.fonts });
  return Buffer.from(await imageResponse.arrayBuffer());
}
