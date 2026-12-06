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

// Plain JS Satori vnode helper (zero JSX build step required)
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

function getThemeColors(theme) {
  switch (theme) {
    case 'sunny':
      return {
        bgGrad: 'linear-gradient(180deg, #ffffff 0%, #f6faff 50%, #eaf3fd 100%)',
        accent: '#0284c7',
        topBar: 'linear-gradient(90deg, #f59e0b 0%, #38bdf8 52%, #0284c7 100%)',
        glow: 'radial-gradient(circle at 82% 14%, rgba(251, 191, 36, 0.16) 0%, rgba(14, 165, 233, 0.08) 45%, rgba(255, 255, 255, 0) 70%)',
      };
    case 'rain':
    case 'storm':
      return {
        bgGrad: 'linear-gradient(180deg, #ffffff 0%, #f3f8fe 50%, #e5effb 100%)',
        accent: '#0369a1',
        topBar: 'linear-gradient(90deg, #0369a1 0%, #0ea5e9 55%, #0f294a 100%)',
        glow: 'radial-gradient(circle at 82% 14%, rgba(14, 165, 233, 0.14) 0%, rgba(255, 255, 255, 0) 65%)',
      };
    case 'snow':
      return {
        bgGrad: 'linear-gradient(180deg, #ffffff 0%, #f4f9ff 50%, #e6f2fe 100%)',
        accent: '#0284c7',
        topBar: 'linear-gradient(90deg, #38bdf8 0%, #0284c7 55%, #0f294a 100%)',
        glow: 'radial-gradient(circle at 82% 14%, rgba(56, 189, 248, 0.15) 0%, rgba(255, 255, 255, 0) 65%)',
      };
    default:
      return {
        bgGrad: 'linear-gradient(180deg, #ffffff 0%, #f5f9fe 50%, #e8f1fb 100%)',
        accent: '#0284c7',
        topBar: 'linear-gradient(90deg, #0284c7 0%, #38bdf8 52%, #f59e0b 100%)',
        glow: 'radial-gradient(circle at 82% 14%, rgba(14, 165, 233, 0.11) 0%, rgba(251, 191, 36, 0.08) 45%, rgba(255, 255, 255, 0) 68%)',
      };
  }
}

function WeatherIcon(type, size = 120) {
  const s = String(size);
  const sunCircle = h('circle', { cx: '32', cy: '32', r: '13', fill: '#fbbf24', stroke: '#f59e0b', strokeWidth: '1.5' });
  const sunRays = [
    [32, 6, 32, 13], [32, 51, 32, 58], [6, 32, 13, 32], [51, 32, 58, 32],
    [13.6, 13.6, 18.6, 18.6], [45.4, 45.4, 50.4, 50.4],
    [50.4, 13.6, 45.4, 18.6], [18.6, 45.4, 13.6, 50.4],
  ].map(([x1, y1, x2, y2]) =>
    h('line', {
      x1: String(x1), y1: String(y1), x2: String(x2), y2: String(y2),
      stroke: '#f59e0b', strokeWidth: '4', strokeLinecap: 'round',
    })
  );

  const cloudPath = (fill = '#e6f0fb', dy = 0, stroke = '#6d94bc') =>
    h('path', {
      d: `M19 ${46 + dy}H47C52.5 ${46 + dy} 57 ${41.5 + dy} 57 ${36 + dy}C57 ${30.8 + dy} 53 ${26.5 + dy} 47.9 ${26.1 + dy}C46.3 ${19.7 + dy} 40.5 ${15 + dy} 33.6 ${15 + dy}C26 ${15 + dy} 19.7 ${20.8 + dy} 19 ${28.2 + dy}C14 ${28.7 + dy} 10 ${33 + dy} 10 ${38.1 + dy}C10 ${42.5 + dy} 14 ${46 + dy} 19 ${46 + dy}Z`,
      fill,
      stroke,
      strokeWidth: '2.2',
      strokeLinejoin: 'round',
    });

  if (type === 'sun') {
    return h('svg', { width: s, height: s, viewBox: '0 0 64 64', fill: 'none' }, ...sunRays, sunCircle);
  }
  if (type === 'partly') {
    return h(
      'svg',
      { width: s, height: s, viewBox: '0 0 64 64', fill: 'none' },
      h('circle', { cx: '24', cy: '23', r: '10', fill: '#fbbf24', stroke: '#f59e0b', strokeWidth: '1.4' }),
      h('line', { x1: '24', y1: '6', x2: '24', y2: '10', stroke: '#f59e0b', strokeWidth: '3.4', strokeLinecap: 'round' }),
      h('line', { x1: '7', y1: '23', x2: '11', y2: '23', stroke: '#f59e0b', strokeWidth: '3.4', strokeLinecap: 'round' }),
      h('line', { x1: '12', y1: '11', x2: '15', y2: '14', stroke: '#f59e0b', strokeWidth: '3.4', strokeLinecap: 'round' }),
      h('line', { x1: '36', y1: '11', x2: '33', y2: '14', stroke: '#f59e0b', strokeWidth: '3.4', strokeLinecap: 'round' }),
      cloudPath('#eef5fd', 5, '#6b93bc')
    );
  }
  if (type === 'rain') {
    return h(
      'svg',
      { width: s, height: s, viewBox: '0 0 64 64', fill: 'none' },
      cloudPath('#dceaf8', -3, '#5d87b3'),
      h('line', { x1: '22', y1: '47', x2: '19', y2: '56', stroke: '#0284c7', strokeWidth: '4', strokeLinecap: 'round' }),
      h('line', { x1: '33', y1: '47', x2: '30', y2: '58', stroke: '#0284c7', strokeWidth: '4', strokeLinecap: 'round' }),
      h('line', { x1: '44', y1: '47', x2: '41', y2: '56', stroke: '#0284c7', strokeWidth: '4', strokeLinecap: 'round' })
    );
  }
  if (type === 'storm') {
    return h(
      'svg',
      { width: s, height: s, viewBox: '0 0 64 64', fill: 'none' },
      cloudPath('#d0e2f4', -4, '#4f7aa6'),
      h('path', { d: 'M34 40L26 51H33L30 60L42 47H35L38 40H34Z', fill: '#f59e0b' })
    );
  }
  if (type === 'snow') {
    return h(
      'svg',
      { width: s, height: s, viewBox: '0 0 64 64', fill: 'none' },
      cloudPath('#e6f2fd', -3, '#648eb8'),
      h('circle', { cx: '22', cy: '51', r: '3.4', fill: '#0ea5e9' }),
      h('circle', { cx: '33', cy: '55', r: '3.4', fill: '#0ea5e9' }),
      h('circle', { cx: '44', cy: '51', r: '3.4', fill: '#0ea5e9' })
    );
  }
  if (type === 'fog') {
    return h(
      'svg',
      { width: s, height: s, viewBox: '0 0 64 64', fill: 'none' },
      cloudPath('#e3eef9', -5, '#6c92b8'),
      h('line', { x1: '14', y1: '47', x2: '50', y2: '47', stroke: '#6c92b8', strokeWidth: '3.6', strokeLinecap: 'round' }),
      h('line', { x1: '18', y1: '55', x2: '46', y2: '55', stroke: '#6c92b8', strokeWidth: '3.6', strokeLinecap: 'round' })
    );
  }
  return h('svg', { width: s, height: s, viewBox: '0 0 64 64', fill: 'none' }, cloudPath('#e6f0fb', 2, '#6b93bc'));
}

function StatBox(label, value, accent, compact = false) {
  return h(
    'div',
    {
      style: {
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        backgroundColor: 'rgba(255, 255, 255, 0.95)',
        border: '1.5px solid #dbe8f5',
        borderRadius: compact ? 18 : 22,
        padding: compact ? '12px 16px' : '20px 22px',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: '0 8px 22px rgba(15, 41, 74, 0.05)',
      },
    },
    h(
      'div',
      {
        style: {
          fontSize: compact ? 15 : 19,
          fontWeight: 800,
          color: accent,
          letterSpacing: '1.6px',
          marginBottom: compact ? 4 : 8,
        },
      },
      label
    ),
    h('div', { style: { fontSize: compact ? 27 : 36, fontWeight: 800, color: '#0b1f38' } }, value)
  );
}

function buildLayout(weather, type, assets) {
  const isStory = type === 'story';
  const width = 1080;
  const height = isStory ? 1920 : 1080;
  const colors = getThemeColors(weather.current.theme);

  const padTop = isStory ? 135 : 30;
  const padBottom = isStory ? 135 : 22;
  const padX = isStory ? 60 : 48;
  const cornerLogoSize = isStory ? 88 : 70;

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
        backgroundImage: colors.bgGrad,
        color: '#0d213a',
        fontFamily: 'PlusJakarta',
        overflow: 'hidden',
      },
    },
    // Subtle Uzunköprü stone bridge watermark blended into lower canvas
    h('img', {
      src: assets.wmUri,
      width: 1080,
      height: 608,
      style: {
        position: 'absolute',
        bottom: isStory ? 50 : 0,
        left: 0,
        width: 1080,
        height: 608,
        objectFit: 'cover',
        opacity: 0.78,
      },
    }),
    // Soft ambient sky glow
    h('div', {
      style: {
        position: 'absolute',
        top: 0,
        left: 0,
        width,
        height,
        backgroundImage: colors.glow,
      },
    }),
    // Crisp top sky-blue & sun-gold accent strip
    h('div', {
      style: {
        position: 'absolute',
        top: 0,
        left: 0,
        width: 1080,
        height: isStory ? 10 : 8,
        backgroundImage: colors.topBar,
      },
    }),

    // Main content wrapper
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

      // 1. CENTERED HEADER: "GÜNLÜK HAVA DURUMU RAPORU" + Date & Day underneath
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            width: '100%',
            gap: isStory ? 12 : 7,
          },
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              fontSize: isStory ? 38 : 31,
              fontWeight: 800,
              color: '#0b213a',
              letterSpacing: '1.2px',
              textAlign: 'center',
            },
          },
          'GÜNLÜK HAVA DURUMU RAPORU'
        ),
        h(
          'div',
          {
            style: {
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              backgroundColor: '#eff6ff',
              border: '1.5px solid #bfdbfe',
              borderRadius: 999,
              padding: isStory ? '9px 26px' : '6px 20px',
              fontSize: isStory ? 22 : 18,
              fontWeight: 700,
              color: '#1d4ed8',
            },
          },
          h('div', {
            style: {
              width: 9,
              height: 9,
              borderRadius: 5,
              backgroundColor: colors.accent,
            },
          }),
          h('div', { style: { display: 'flex' } }, weather.dateText)
        )
      ),

      // 2. HERO WEATHER CARD
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            width: '100%',
            backgroundColor: 'rgba(255, 255, 255, 0.96)',
            border: '2px solid #dbe8f5',
            borderRadius: isStory ? 34 : 26,
            padding: isStory ? '44px 44px' : '18px 30px',
            boxShadow: '0 20px 46px rgba(15, 41, 74, 0.08)',
          },
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              width: '100%',
            },
          },
          h(
            'div',
            { style: { display: 'flex', flexDirection: 'column' } },
            h(
              'div',
              {
                style: {
                  fontSize: isStory ? 21 : 17,
                  fontWeight: 800,
                  color: colors.accent,
                  letterSpacing: '2.2px',
                  marginBottom: isStory ? 8 : 4,
                },
              },
              'UZUNKÖPRÜ • ANLIK HAVA'
            ),
            h(
              'div',
              { style: { display: 'flex', flexDirection: 'row', alignItems: 'flex-start' } },
              h(
                'div',
                { style: { fontSize: isStory ? 144 : 94, fontWeight: 800, lineHeight: 0.96, color: '#0b1f38' } },
                `${weather.current.temp}°`
              ),
              h(
                'div',
                {
                  style: {
                    fontSize: isStory ? 42 : 33,
                    fontWeight: 800,
                    color: colors.accent,
                    marginTop: isStory ? 14 : 8,
                    marginLeft: 4,
                  },
                },
                'C'
              )
            ),
            h(
              'div',
              { style: { fontSize: isStory ? 36 : 27, fontWeight: 700, color: '#1e3a5f', marginTop: isStory ? 12 : 6 } },
              weather.current.label
            )
          ),
          h(
            'div',
            {
              style: {
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: isStory ? 204 : 138,
                height: isStory ? 204 : 138,
                borderRadius: 110,
                backgroundImage: 'linear-gradient(145deg, #f0f7ff 0%, #dfeffe 100%)',
                border: '1.5px solid #cfe3f7',
              },
            },
            WeatherIcon(weather.current.icon, isStory ? 142 : 98)
          )
        ),
        // Sub-info bar inside hero
        h(
          'div',
          {
            style: {
              display: 'flex',
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: isStory ? 26 : 12,
              paddingTop: isStory ? 20 : 11,
              borderTop: '1.5px solid #e6eef7',
              fontSize: isStory ? 23 : 19,
              fontWeight: 600,
              color: '#3b5574',
            },
          },
          h('div', { style: { display: 'flex' } }, `Hissedilen: ${weather.current.feelsLike}°C`),
          h(
            'div',
            { style: { display: 'flex', color: '#0b213a', fontWeight: 800 } },
            `En Yüksek ${weather.today.max}° / En Düşük ${weather.today.min}°`
          ),
          h('div', { style: { display: 'flex' } }, `Gün Batımı: ${weather.today.sunset}`)
        )
      ),

      // 3. METRICS ROW (Rüzgar, Nem, Yağış)
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'row',
            width: '100%',
            gap: isStory ? 20 : 16,
          },
        },
        StatBox('RÜZGAR', `${weather.current.wind} km/s`, colors.accent, !isStory),
        StatBox('NEM ORANI', `%${weather.current.humidity}`, colors.accent, !isStory),
        StatBox('YAĞIŞ İHTİMALİ', `%${weather.today.rainProb}`, colors.accent, !isStory)
      ),

      // 4. GÜN İÇİ TAHMİN (Sabah / Öğle / Akşam)
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            width: '100%',
            backgroundColor: 'rgba(255, 255, 255, 0.95)',
            border: '1.5px solid #dbe8f5',
            borderRadius: isStory ? 28 : 22,
            padding: isStory ? '28px 32px' : '14px 22px',
            boxShadow: '0 10px 26px rgba(15, 41, 74, 0.05)',
          },
        },
        h(
          'div',
          {
            style: {
              fontSize: isStory ? 19 : 15,
              fontWeight: 800,
              color: colors.accent,
              letterSpacing: '2px',
              marginBottom: isStory ? 16 : 9,
            },
          },
          'GÜN İÇİ SAATLİK TAHMİN'
        ),
        h(
          'div',
          { style: { display: 'flex', flexDirection: 'row', justifyContent: 'space-between', gap: isStory ? 18 : 14 } },
          ...weather.slots.map((slot) =>
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flex: 1,
                  backgroundColor: '#f3f8fe',
                  border: '1px solid #dde9f6',
                  borderRadius: isStory ? 20 : 16,
                  padding: isStory ? '20px 22px' : '10px 16px',
                },
              },
              h(
                'div',
                { style: { display: 'flex', flexDirection: 'column' } },
                h('div', { style: { fontSize: isStory ? 22 : 18, fontWeight: 800, color: '#0f294a' } }, slot.label),
                h('div', { style: { fontSize: isStory ? 17 : 14, fontWeight: 600, color: '#5b7694', marginTop: 1 } }, slot.time),
                h(
                  'div',
                  { style: { fontSize: isStory ? 36 : 27, fontWeight: 800, color: colors.accent, marginTop: isStory ? 8 : 3 } },
                  `${slot.temp}°`
                )
              ),
              WeatherIcon(slot.icon, isStory ? 64 : 48)
            )
          )
        )
      ),

      // 5. 3 GÜNLÜK BAKIŞ
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'row',
            width: '100%',
            gap: isStory ? 18 : 14,
          },
        },
        ...weather.nextDays.map((d) =>
          h(
            'div',
            {
              style: {
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                flex: 1,
                backgroundColor: 'rgba(255, 255, 255, 0.94)',
                border: '1.5px solid #dbe8f5',
                borderRadius: isStory ? 22 : 18,
                padding: isStory ? '22px 24px' : '10px 18px',
                boxShadow: '0 8px 20px rgba(15, 41, 74, 0.04)',
              },
            },
            h(
              'div',
              { style: { display: 'flex', flexDirection: 'column' } },
              h('div', { style: { fontSize: isStory ? 22 : 18, fontWeight: 800, color: '#0f294a' } }, d.dayName),
              h('div', { style: { fontSize: isStory ? 17 : 14, fontWeight: 600, color: '#5b7694', marginTop: 1 } }, d.dateShort),
              h(
                'div',
                { style: { fontSize: isStory ? 24 : 20, fontWeight: 800, color: colors.accent, marginTop: isStory ? 6 : 3 } },
                `${d.max}° / ${d.min}°`
              )
            ),
            WeatherIcon(d.icon, isStory ? 54 : 44)
          )
        )
      ),

      // 6. GÜNÜN NOTU + EN ALT YAZILAR + SAĞ ALT KÖŞE LOGO
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            width: '100%',
            gap: isStory ? 18 : 10,
          },
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'rgba(255, 251, 235, 0.96)',
              border: '1.5px solid #fcd34d',
              borderRadius: isStory ? 20 : 16,
              padding: isStory ? '16px 26px' : '10px 22px',
              fontSize: isStory ? 22 : 18,
              fontWeight: 700,
              color: '#92400e',
              textAlign: 'center',
            },
          },
          weather.advice
        ),
        h(
          'div',
          {
            style: {
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              width: '100%',
            },
          },
          // Left symmetric spacer so footer text remains 100% horizontally centered
          h('div', { style: { display: 'flex', width: cornerLogoSize, height: 1 } }),
          // Center footer texts
          h(
            'div',
            {
              style: {
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                flex: 1,
                gap: isStory ? 6 : 4,
              },
            },
            h(
              'div',
              { style: { display: 'flex', fontSize: isStory ? 20 : 17, fontWeight: 800, color: '#0f294a', textAlign: 'center' } },
              'Her gün güncel Uzunköprü paylaşımları için sayfamızı takip edin!'
            ),
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  fontSize: isStory ? 17 : 15,
                  fontWeight: 700,
                  letterSpacing: '0.8px',
                  color: '#3e5a7a',
                },
              },
              h(
                'div',
                {
                  style: {
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: isStory ? 24 : 22,
                    height: isStory ? 24 : 22,
                    borderRadius: 12,
                    backgroundColor: '#1877f2',
                    color: '#ffffff',
                    fontSize: isStory ? 16 : 14,
                    fontWeight: 800,
                  },
                },
                'f'
              ),
              h('div', { style: { display: 'flex' } }, "Uzunköprü'de Yaşam  •  Beğen & Takip Et")
            )
          ),
          // Bottom-right corner brand logo only
          h('img', {
            src: assets.logoUri,
            width: cornerLogoSize,
            height: cornerLogoSize,
            style: {
              borderRadius: Math.round(cornerLogoSize / 2),
              border: '3px solid #0f294a',
              boxShadow: '0 8px 20px rgba(15, 41, 74, 0.18)',
            },
          })
        )
      )
    )
  );
}

export async function renderWeatherCardBuffer(weather, type = 'post') {
  const assets = await loadAssets();
  const isStory = type === 'story';
  const element = buildLayout(weather, isStory ? 'story' : 'post', assets);

  const imageResponse = new ImageResponse(element, {
    width: 1080,
    height: isStory ? 1920 : 1080,
    fonts: assets.fonts,
  });

  const arrayBuffer = await imageResponse.arrayBuffer();
  return Buffer.from(arrayBuffer);
}
