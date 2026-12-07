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
  const [f500, f700, f800, logoBuf, wmBuf] = await Promise.all([
    fs.readFile(path.join(base, 'fonts', 'PlusJakartaSans-500.ttf')),
    fs.readFile(path.join(base, 'fonts', 'PlusJakartaSans-700.ttf')),
    fs.readFile(path.join(base, 'fonts', 'PlusJakartaSans-800.ttf')),
    fs.readFile(path.join(base, 'img', 'logo-hd.jpg')),
    fs.readFile(path.join(base, 'img', 'bridge-watermark.jpg')),
  ]);

  cachedAssets = {
    fonts: [
      { name: 'PlusJakarta', data: toArrayBuffer(f500), weight: 500, style: 'normal' },
      { name: 'PlusJakarta', data: toArrayBuffer(f700), weight: 700, style: 'normal' },
      { name: 'PlusJakarta', data: toArrayBuffer(f800), weight: 800, style: 'normal' },
    ],
    logoUri: `data:image/jpeg;base64,${logoBuf.toString('base64')}`,
    wmUri: `data:image/jpeg;base64,${wmBuf.toString('base64')}`,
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

export const ZODIAC_SIGNS = [
  {
    key: 'koc',
    name: 'Koç',
    dates: '21 Mart – 20 Nisan',
    bg: '#fff5eb',
    border: '#fde1c4',
    stroke: '#d97706',
    tagBg: '#fef3e6',
    tagText: '#b45309',
    defaultFocus: 'Yeni Adımlar',
    defaultText: 'Hafta başında ertelediğiniz işleri hızla toparlayacaksınız. Perşembe günü yakın çevrenizden güzel bir destek gelebilir.',
  },
  {
    key: 'boga',
    name: 'Boğa',
    dates: '21 Nisan – 21 Mayıs',
    bg: '#eefbf4',
    border: '#cdeee0',
    stroke: '#059669',
    tagBg: '#e8f8f0',
    tagText: '#047857',
    defaultFocus: 'Bütçe & Huzur',
    defaultText: 'Maddi konularda dengeli adımlar atacağınız sakin bir hafta. Ev ve aile içindeki keyifli sohbetler moralinizi yükseltecek.',
  },
  {
    key: 'ikizler',
    name: 'İkizler',
    dates: '22 Mayıs – 22 Haziran',
    bg: '#eff7ff',
    border: '#cfe5fc',
    stroke: '#0284c7',
    tagBg: '#e8f3fe',
    tagText: '#0369a1',
    defaultFocus: 'İletişim & Haber',
    defaultText: 'Beklediğiniz bir telefon veya haber hafta ortasında kapınızı çalabilir. Yeni planlar yaparken önceliklerinizi sade tutun.',
  },
  {
    key: 'yengec',
    name: 'Yengeç',
    dates: '23 Haziran – 22 Temmuz',
    bg: '#f1f4ff',
    border: '#d8e0fc',
    stroke: '#4f46e5',
    tagBg: '#eceffd',
    tagText: '#4338ca',
    defaultFocus: 'Aile & Denge',
    defaultText: 'Sevdiklerinizle vakit geçirmek enerjinizi tazeleyecek. Kendinize ayıracağınız küçük molalar haftayı çok daha verimli kılacak.',
  },
  {
    key: 'aslan',
    name: 'Aslan',
    dates: '23 Temmuz – 22 Ağustos',
    bg: '#fef9e7',
    border: '#faecc0',
    stroke: '#ca8a04',
    tagBg: '#fdf5d7',
    tagText: '#a16207',
    defaultFocus: 'Özgüven & İş',
    defaultText: 'Çalışma hayatınızda emeklerinizin fark edileceği aydınlık bir hafta. Dost meclislerinde yapacağınız görüşmeler yeni fikirler açabilir.',
  },
  {
    key: 'basak',
    name: 'Başak',
    dates: '23 Ağustos – 22 Eylül',
    bg: '#eefbf4',
    border: '#cdeee0',
    stroke: '#059669',
    tagBg: '#e8f8f0',
    tagText: '#047857',
    defaultFocus: 'Düzen & Sağlık',
    defaultText: 'Günlük düzeninizi sadeleştirmek size büyük ferahlık sağlayacak. Hafta sonuna doğru küçük bir seyahat veya ziyaret gündeme gelebilir.',
  },
  {
    key: 'terazi',
    name: 'Terazi',
    dates: '23 Eylül – 22 Ekim',
    bg: '#eff7ff',
    border: '#cfe5fc',
    stroke: '#0284c7',
    tagBg: '#e8f3fe',
    tagText: '#0369a1',
    defaultFocus: 'Uyum & Dostluk',
    defaultText: 'İkili ilişkilerde yapıcı ve nazik tavrınızla kırgınlıkları kolayca çözeceksiniz. Hafta ortasında keyifli bir davet alabilirsiniz.',
  },
  {
    key: 'akrep',
    name: 'Akrep',
    dates: '23 Ekim – 21 Kasım',
    bg: '#fdf2f8',
    border: '#f9d8e9',
    stroke: '#be185d',
    tagBg: '#fcebf4',
    tagText: '#9d174d',
    defaultFocus: 'Kararlılık',
    defaultText: 'Uzun süredir üzerinde düşündüğünüz bir konuda netleşiyorsunuz. Sezgilerinize güvenin ancak acele karar vermekten kaçının.',
  },
  {
    key: 'yay',
    name: 'Yay',
    dates: '22 Kasım – 21 Aralık',
    bg: '#fff5eb',
    border: '#fde1c4',
    stroke: '#d97706',
    tagBg: '#fef3e6',
    tagText: '#b45309',
    defaultFocus: 'Enerji & Umut',
    defaultText: 'Motivasyonunuzun yükseldiği, yüzünüzü güldürecek gelişmelerin yaşanacağı bir hafta. Yeni bir hobi veya eğitim fikri heyecan verebilir.',
  },
  {
    key: 'oglak',
    name: 'Oğlak',
    dates: '22 Aralık – 20 Ocak',
    bg: '#eefbf4',
    border: '#cdeee0',
    stroke: '#15803d',
    tagBg: '#e8f8f0',
    tagText: '#166534',
    defaultFocus: 'Plan & Sabır',
    defaultText: 'Sorumluluklarınızı adım adım tamamlayıp rahat bir nefes alacaksınız. Cuma gününden itibaren dinlenmeye daha çok vakit ayırın.',
  },
  {
    key: 'kova',
    name: 'Kova',
    dates: '21 Ocak – 19 Şubat',
    bg: '#ecfeff',
    border: '#c7f2f7',
    stroke: '#0891b2',
    tagBg: '#e3f9fc',
    tagText: '#0e7490',
    defaultFocus: 'Yeni Fikirler',
    defaultText: 'Yaratıcı çözümlerinizle çevrenizdekilerin takdirini kazanacaksınız. Sosyal çevrenizden gelecek bir öneri ufkunuzu açabilir.',
  },
  {
    key: 'balik',
    name: 'Balık',
    dates: '20 Şubat – 20 Mart',
    bg: '#f1f4ff',
    border: '#d8e0fc',
    stroke: '#4f46e5',
    tagBg: '#eceffd',
    tagText: '#4338ca',
    defaultFocus: 'İç Huzur',
    defaultText: 'Gönlünüzü ferahlatacak sıcak gelişmeler kapıda. Sevdiklerinizle paylaşacağınız samimi anlar haftanın yorgunluğunu unutturacak.',
  },
];

function ZodiacGlyphSvg(signKey, color) {
  const p = { stroke: color, strokeWidth: '2.5', strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' };
  let nodes = [];
  switch (signKey) {
    case 'koc':
      nodes = [h('path', { ...p, d: 'M16 25V13M16 13C16 8.5 12 6.5 9.2 8.8C7 10.6 7.8 13.8 10.2 14.6M16 13C16 8.5 20 6.5 22.8 8.8C25 10.6 24.2 13.8 21.8 14.6' })];
      break;
    case 'boga':
      nodes = [
        h('circle', { ...p, cx: '16', cy: '18.8', r: '6.2' }),
        h('path', { ...p, d: 'M8.8 8.2C9.8 11.6 12.6 12.6 16 12.6C19.4 12.6 22.2 11.6 23.2 8.2' }),
      ];
      break;
    case 'ikizler':
      nodes = [h('path', { ...p, d: 'M8.5 8.5C11.5 10.3 20.5 10.3 23.5 8.5M8.5 23.5C11.5 21.7 20.5 21.7 23.5 23.5M12.8 9.8V22.2M19.2 9.8V22.2' })];
      break;
    case 'yengec':
      nodes = [
        h('circle', { ...p, cx: '10.8', cy: '12.8', r: '3.2' }),
        h('path', { ...p, d: 'M10.8 9.6C16 8.6 21.5 10.6 23.5 14.4' }),
        h('circle', { ...p, cx: '21.2', cy: '19.2', r: '3.2' }),
        h('path', { ...p, d: 'M21.2 22.4C16 23.4 10.5 21.4 8.5 17.6' }),
      ];
      break;
    case 'aslan':
      nodes = [
        h('circle', { ...p, cx: '10.8', cy: '18.2', r: '3.4' }),
        h('path', { ...p, d: 'M13.8 16.2C14.8 10 19.5 7.8 22 11.2C23.8 13.8 20.4 19.2 20.4 22.2C20.4 24.2 22.2 24.6 24.2 23.2' }),
      ];
      break;
    case 'basak':
      nodes = [h('path', { ...p, d: 'M7.5 10.5V21.5M7.5 13.2C7.5 10.2 12 10.2 12 13.2V21.5M12 13.2C12 10.2 16.5 10.2 16.5 13.2V21.5M16.5 14C18.8 11.2 22.8 12.2 21.8 16.8C21 21 17.8 23.4 15.4 24.4M17.4 19.2C19.6 21.6 21.8 23.4 24.5 24' })];
      break;
    case 'terazi':
      nodes = [h('path', { ...p, d: 'M7.5 22.5H24.5M7.5 18.2H12.2C11.2 16.2 11.8 11.5 16 11.5C20.2 11.5 20.8 16.2 19.8 18.2H24.5' })];
      break;
    case 'akrep':
      nodes = [h('path', { ...p, d: 'M7.2 10.5V20.8M7.2 13.2C7.2 10.2 12 10.2 12 13.2V20.8M12 13.2C12 10.2 16.8 10.2 16.8 13.2V20.8C16.8 23.2 19.4 24 23.2 22.2M21 19.8L24.2 22.2L21.8 25' })];
      break;
    case 'yay':
      nodes = [h('path', { ...p, d: 'M8.5 23.5L23.5 8.5M15.8 8.5H23.5V16.2M10.8 15.2L16.8 21.2' })];
      break;
    case 'oglak':
      nodes = [
        h('path', { ...p, d: 'M7.8 10.2L12.6 20.8L17.4 12.6C19.2 9.8 23.2 11.2 22.8 15.4C22.4 19.2 19 23 15.6 24' }),
        h('circle', { ...p, cx: '20.2', cy: '19.2', r: '2.8' }),
      ];
      break;
    case 'kova':
      nodes = [h('path', { ...p, d: 'M7 13.8L10.8 10.6L14.6 13.8L18.4 10.6L22.2 13.8L25 11.5M7 20.6L10.8 17.4L14.6 20.6L18.4 17.4L22.2 20.6L25 18.3' })];
      break;
    default:
      nodes = [h('path', { ...p, d: 'M9.2 8C13.4 12.2 13.4 19.8 9.2 24M22.8 8C18.6 12.2 18.6 19.8 22.8 24M7.8 16H24.2' })];
      break;
  }
  return h('svg', { width: '32', height: '32', viewBox: '0 0 32 32', fill: 'none' }, ...nodes);
}

export async function renderHoroscopeCardBuffer(params = {}) {
  const assets = await loadAssets();
  const isStory = params.type === 'story';

  if (isStory) {
    const weekLabel = String(params.weekLabel || 'Yeni Hafta').trim().slice(0, 48);
    const element = h(
      'div',
      {
        style: {
          position: 'relative',
          width: 1080,
          height: 1920,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundImage: 'linear-gradient(180deg, #ffffff 0%, #f8fafd 50%, #eef3f9 100%)',
          fontFamily: 'PlusJakarta',
          padding: '110px 76px',
          overflow: 'hidden',
        },
      },
      h('img', {
        src: assets.wmUri,
        width: 1080,
        height: 608,
        style: {
          position: 'absolute',
          top: 780,
          left: 0,
          width: 1080,
          height: 608,
          objectFit: 'cover',
          opacity: 0.55,
        },
      }),
      h('div', {
        style: {
          position: 'absolute',
          top: 0,
          left: 0,
          width: 1080,
          height: 12,
          backgroundImage: 'linear-gradient(90deg, #dfb456 0%, #14385c 50%, #dfb456 100%)',
        },
      }),
      h(
        'div',
        {
          style: {
            display: 'flex',
            padding: '12px 28px',
            borderRadius: 999,
            backgroundColor: '#fef6e2',
            border: '1.5px solid #f5dfa6',
            color: '#9a6b12',
            fontSize: 24,
            fontWeight: 800,
            letterSpacing: 1.5,
            marginBottom: 34,
          },
        },
        'HAFTALIK BURÇ YORUMLARI'
      ),
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            color: '#0f243d',
            fontSize: 74,
            fontWeight: 800,
            lineHeight: 1.18,
            letterSpacing: -1.2,
            marginBottom: 28,
          },
        },
        h('span', null, 'Yeni Haftada'),
        h('span', null, 'Burçları Neler'),
        h('span', null, 'Bekliyor?')
      ),
      h(
        'div',
        {
          style: {
            display: 'flex',
            textAlign: 'center',
            color: '#9a6b12',
            fontSize: 38,
            fontWeight: 700,
            marginBottom: 22,
          },
        },
        weekLabel
      ),
      h(
        'div',
        {
          style: {
            display: 'flex',
            textAlign: 'center',
            color: '#465c75',
            fontSize: 31,
            fontWeight: 500,
            lineHeight: 1.45,
            maxWidth: 820,
            marginBottom: 70,
          },
        },
        '12 burcun yeni hafta yorumları 4 kartlık sade albüm halinde sayfamızda yayında.'
      ),
      h(
        'div',
        {
          style: {
            width: 340,
            height: 340,
            borderRadius: 170,
            backgroundColor: '#ffffff',
            padding: 8,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 20px 44px rgba(15, 36, 61, 0.14)',
          },
        },
        h('img', {
          src: assets.logoUri,
          width: 324,
          height: 324,
          style: { width: 324, height: 324, borderRadius: 162, objectFit: 'cover' },
        })
      )
    );

    const response = new ImageResponse(element, { width: 1080, height: 1920, fonts: assets.fonts });
    return Buffer.from(await response.arrayBuffer());
  }

  // 1080x1080 Aydınlık, Ferah, Minimalist 3'lü Burç Kartı (Sayfa 1..4)
  const pageNum = Math.min(4, Math.max(1, Number(params.page || 1)));
  const startIdx = (pageNum - 1) * 3;
  const baseSigns = ZODIAC_SIGNS.slice(startIdx, startIdx + 3);
  const weekLabel = String(params.weekLabel || '8 – 14 Aralık Haftası').trim().slice(0, 44);

  // Dışarıdan gelen özel burç yorumları (POST items dizisi veya GET s1/s2/s3 + f1/f2/f3 parametreleri)
  const customItems = Array.isArray(params.items) ? params.items : [];
  const cardsData = baseSigns.map((meta, idx) => {
    const fromArr = customItems[idx] || {};
    const textParam = params[`s${idx + 1}`];
    const focusParam = params[`f${idx + 1}`];
    const rawText = String(fromArr.text || textParam || meta.defaultText).trim().slice(0, 185);
    const rawFocus = String(fromArr.focus || focusParam || meta.defaultFocus).trim().slice(0, 24);
    return {
      ...meta,
      text: rawText,
      focus: rawFocus,
    };
  });

  const groupNames = cardsData.map((c) => c.name).join('  •  ');
  const textFontSize = cardsData.some((c) => c.text.length > 145) ? 24 : 26;

  const element = h(
    'div',
    {
      style: {
        position: 'relative',
        width: 1080,
        height: 1080,
        display: 'flex',
        flexDirection: 'column',
        backgroundImage: 'linear-gradient(180deg, #ffffff 0%, #fafbfd 55%, #f2f6fb 100%)',
        fontFamily: 'PlusJakarta',
        padding: '44px 54px 40px 54px',
        overflow: 'hidden',
      },
    },
    // Çok hafif, gözü yormayan Uzunköprü taş köprü filigranı
    h('img', {
      src: assets.wmUri,
      width: 1080,
      height: 608,
      style: {
        position: 'absolute',
        bottom: -40,
        left: 0,
        width: 1080,
        height: 608,
        objectFit: 'cover',
        opacity: 0.24,
      },
    }),
    // İnce zarif üst şerit
    h('div', {
      style: {
        position: 'absolute',
        top: 0,
        left: 0,
        width: 1080,
        height: 8,
        backgroundImage: 'linear-gradient(90deg, #dfb456 0%, #14385c 52%, #dfb456 100%)',
      },
    }),

    // Üst Başlık Satırı
    h(
      'div',
      {
        style: {
          position: 'relative',
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 26,
          paddingBottom: 18,
          borderBottom: '1.5px solid #e5ecf4',
        },
      },
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
          },
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              color: '#9e6f14',
              fontSize: 19,
              fontWeight: 800,
              letterSpacing: 1.4,
              marginBottom: 6,
            },
          },
          h('span', null, `HAFTALIK BURÇ YORUMLARI`),
          h('span', { style: { color: '#cbd5e1' } }, '•'),
          h('span', { style: { color: '#5b728c', fontWeight: 700 } }, `KART ${pageNum} / 4`)
        ),
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'baseline',
              gap: 16,
            },
          },
          h(
            'span',
            {
              style: {
                color: '#0f243d',
                fontSize: 40,
                fontWeight: 800,
                letterSpacing: -0.8,
              },
            },
            weekLabel
          ),
          h(
            'span',
            {
              style: {
                color: '#647991',
                fontSize: 22,
                fontWeight: 700,
              },
            },
            groupNames
          )
        )
      ),
      // Sağ üst zarif sayfa logosu
      h(
        'div',
        {
          style: {
            width: 88,
            height: 88,
            borderRadius: 44,
            backgroundColor: '#ffffff',
            padding: 3,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 8px 20px rgba(15, 36, 61, 0.10)',
            border: '1px solid #e2e8f0',
          },
        },
        h('img', {
          src: assets.logoUri,
          width: 82,
          height: 82,
          style: { width: 82, height: 82, borderRadius: 41, objectFit: 'cover' },
        })
      )
    ),

    // 3 Ferah Burç Kartı
    h(
      'div',
      {
        style: {
          position: 'relative',
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: 20,
        },
      },
      ...cardsData.map((sign) =>
        h(
          'div',
          {
            style: {
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              flex: 1,
              backgroundColor: 'rgba(255, 255, 255, 0.94)',
              borderRadius: 24,
              border: '1.5px solid #e3ebf4',
              boxShadow: '0 6px 18px rgba(15, 36, 61, 0.035)',
              padding: '22px 30px',
            },
          },
          // Üst satır: İkon + Burç Adı + Tarih --- Sağda sade odak etiketi
          h(
            'div',
            {
              style: {
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 12,
              },
            },
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 16,
                },
              },
              h(
                'div',
                {
                  style: {
                    width: 58,
                    height: 58,
                    borderRadius: 18,
                    backgroundColor: sign.bg,
                    border: `1.5px solid ${sign.border}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  },
                },
                ZodiacGlyphSvg(sign.key, sign.stroke)
              ),
              h(
                'div',
                {
                  style: {
                    display: 'flex',
                    flexDirection: 'row',
                    alignItems: 'baseline',
                    gap: 12,
                  },
                },
                h(
                  'span',
                  {
                    style: {
                      color: '#0f243d',
                      fontSize: 33,
                      fontWeight: 800,
                      letterSpacing: -0.4,
                    },
                  },
                  sign.name
                ),
                h(
                  'span',
                  {
                    style: {
                      color: '#73879e',
                      fontSize: 19,
                      fontWeight: 500,
                    },
                  },
                  sign.dates
                )
              )
            ),
            sign.focus
              ? h(
                  'div',
                  {
                    style: {
                      display: 'flex',
                      padding: '6px 16px',
                      borderRadius: 999,
                      backgroundColor: sign.tagBg,
                      color: sign.tagText,
                      fontSize: 18,
                      fontWeight: 700,
                    },
                  },
                  sign.focus
                )
              : null
          ),
          // Yorum Metni
          h(
            'div',
            {
              style: {
                display: 'flex',
                color: '#22364e',
                fontSize: textFontSize,
                fontWeight: 500,
                lineHeight: 1.44,
              },
            },
            sign.text
          )
        )
      )
    ),

    // Alt ince bilgi satırı
    h(
      'div',
      {
        style: {
          position: 'relative',
          display: 'flex',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginTop: 18,
          paddingTop: 10,
          color: '#7b8fa6',
          fontSize: 18,
          fontWeight: 500,
        },
      },
      h('span', null, 'Uzunköprü’de Yaşam  •  Haftalık Burç Rehberi'),
      h('span', { style: { fontWeight: 700, color: '#5c728a' } }, 'facebook.com/uzunkoprudeyasam')
    )
  );

  const response = new ImageResponse(element, { width: 1080, height: 1080, fonts: assets.fonts });
  return Buffer.from(await response.arrayBuffer());
}
