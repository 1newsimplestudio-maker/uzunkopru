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
  const [f500, f700, f800, logoBuf, bgBuf] = await Promise.all([
    fs.readFile(path.join(base, 'fonts', 'PlusJakartaSans-500.ttf')),
    fs.readFile(path.join(base, 'fonts', 'PlusJakartaSans-700.ttf')),
    fs.readFile(path.join(base, 'fonts', 'PlusJakartaSans-800.ttf')),
    fs.readFile(path.join(base, 'img', 'logo.jpg')),
    fs.readFile(path.join(base, 'img', 'bridge-bg.jpg')),
  ]);

  cachedAssets = {
    fonts: [
      { name: 'PlusJakarta', data: toArrayBuffer(f500), weight: 500, style: 'normal' },
      { name: 'PlusJakarta', data: toArrayBuffer(f700), weight: 700, style: 'normal' },
      { name: 'PlusJakarta', data: toArrayBuffer(f800), weight: 800, style: 'normal' },
    ],
    logoUri: `data:image/jpeg;base64,${logoBuf.toString('base64')}`,
    bgUri: `data:image/jpeg;base64,${bgBuf.toString('base64')}`,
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
        bgGrad: 'linear-gradient(160deg, #0b1e36 0%, #143252 46%, #3d3328 100%)',
        accent: '#f5cf76',
        accentSoft: 'rgba(245, 207, 118, 0.16)',
        glow: 'radial-gradient(circle at 82% 16%, rgba(245, 192, 92, 0.28) 0%, rgba(11, 30, 54, 0) 60%)',
      };
    case 'rain':
    case 'storm':
      return {
        bgGrad: 'linear-gradient(160deg, #09182b 0%, #122944 52%, #1d354d 100%)',
        accent: '#7cc4ff',
        accentSoft: 'rgba(124, 196, 255, 0.15)',
        glow: 'radial-gradient(circle at 82% 16%, rgba(92, 169, 245, 0.24) 0%, rgba(9, 24, 43, 0) 60%)',
      };
    case 'snow':
      return {
        bgGrad: 'linear-gradient(160deg, #0c1f38 0%, #1a3757 52%, #2a4763 100%)',
        accent: '#bfe6ff',
        accentSoft: 'rgba(191, 230, 255, 0.16)',
        glow: 'radial-gradient(circle at 82% 16%, rgba(191, 230, 255, 0.24) 0%, rgba(12, 31, 56, 0) 60%)',
      };
    default:
      return {
        bgGrad: 'linear-gradient(160deg, #0a1b31 0%, #132c4a 52%, #2b3440 100%)',
        accent: '#f0ca75',
        accentSoft: 'rgba(240, 202, 117, 0.15)',
        glow: 'radial-gradient(circle at 82% 16%, rgba(240, 202, 117, 0.22) 0%, rgba(10, 27, 49, 0) 60%)',
      };
  }
}

function WeatherIcon(type, size = 120) {
  const s = String(size);
  const sunCircle = h('circle', { cx: '32', cy: '32', r: '13', fill: '#f6c85f' });
  const sunRays = [
    [32, 6, 32, 13], [32, 51, 32, 58], [6, 32, 13, 32], [51, 32, 58, 32],
    [13.6, 13.6, 18.6, 18.6], [45.4, 45.4, 50.4, 50.4],
    [50.4, 13.6, 45.4, 18.6], [18.6, 45.4, 13.6, 50.4],
  ].map(([x1, y1, x2, y2]) =>
    h('line', {
      x1: String(x1), y1: String(y1), x2: String(x2), y2: String(y2),
      stroke: '#f6c85f', strokeWidth: '4', strokeLinecap: 'round',
    })
  );

  const cloudPath = (fill = '#e9f1fa', dy = 0) =>
    h('path', {
      d: `M19 ${46 + dy}H47C52.5 ${46 + dy} 57 ${41.5 + dy} 57 ${36 + dy}C57 ${30.8 + dy} 53 ${26.5 + dy} 47.9 ${26.1 + dy}C46.3 ${19.7 + dy} 40.5 ${15 + dy} 33.6 ${15 + dy}C26 ${15 + dy} 19.7 ${20.8 + dy} 19 ${28.2 + dy}C14 ${28.7 + dy} 10 ${33 + dy} 10 ${38.1 + dy}C10 ${42.5 + dy} 14 ${46 + dy} 19 ${46 + dy}Z`,
      fill,
    });

  if (type === 'sun') {
    return h('svg', { width: s, height: s, viewBox: '0 0 64 64', fill: 'none' }, ...sunRays, sunCircle);
  }
  if (type === 'partly') {
    return h(
      'svg',
      { width: s, height: s, viewBox: '0 0 64 64', fill: 'none' },
      h('circle', { cx: '24', cy: '23', r: '10', fill: '#f6c85f' }),
      h('line', { x1: '24', y1: '6', x2: '24', y2: '10', stroke: '#f6c85f', strokeWidth: '3.2', strokeLinecap: 'round' }),
      h('line', { x1: '7', y1: '23', x2: '11', y2: '23', stroke: '#f6c85f', strokeWidth: '3.2', strokeLinecap: 'round' }),
      h('line', { x1: '12', y1: '11', x2: '15', y2: '14', stroke: '#f6c85f', strokeWidth: '3.2', strokeLinecap: 'round' }),
      h('line', { x1: '36', y1: '11', x2: '33', y2: '14', stroke: '#f6c85f', strokeWidth: '3.2', strokeLinecap: 'round' }),
      cloudPath('#edf4fc', 5)
    );
  }
  if (type === 'rain') {
    return h(
      'svg',
      { width: s, height: s, viewBox: '0 0 64 64', fill: 'none' },
      cloudPath('#d9e7f7', -3),
      h('line', { x1: '22', y1: '47', x2: '19', y2: '56', stroke: '#6bc1ff', strokeWidth: '4', strokeLinecap: 'round' }),
      h('line', { x1: '33', y1: '47', x2: '30', y2: '58', stroke: '#6bc1ff', strokeWidth: '4', strokeLinecap: 'round' }),
      h('line', { x1: '44', y1: '47', x2: '41', y2: '56', stroke: '#6bc1ff', strokeWidth: '4', strokeLinecap: 'round' })
    );
  }
  if (type === 'storm') {
    return h(
      'svg',
      { width: s, height: s, viewBox: '0 0 64 64', fill: 'none' },
      cloudPath('#c8daee', -4),
      h('path', { d: 'M34 40L26 51H33L30 60L42 47H35L38 40H34Z', fill: '#f7c954' })
    );
  }
  if (type === 'snow') {
    return h(
      'svg',
      { width: s, height: s, viewBox: '0 0 64 64', fill: 'none' },
      cloudPath('#e3f0fc', -3),
      h('circle', { cx: '22', cy: '51', r: '3.2', fill: '#bfe6ff' }),
      h('circle', { cx: '33', cy: '55', r: '3.2', fill: '#bfe6ff' }),
      h('circle', { cx: '44', cy: '51', r: '3.2', fill: '#bfe6ff' })
    );
  }
  if (type === 'fog') {
    return h(
      'svg',
      { width: s, height: s, viewBox: '0 0 64 64', fill: 'none' },
      cloudPath('#dce7f3', -5),
      h('line', { x1: '14', y1: '47', x2: '50', y2: '47', stroke: '#c7d9ec', strokeWidth: '3.6', strokeLinecap: 'round' }),
      h('line', { x1: '18', y1: '55', x2: '46', y2: '55', stroke: '#c7d9ec', strokeWidth: '3.6', strokeLinecap: 'round' })
    );
  }
  return h('svg', { width: s, height: s, viewBox: '0 0 64 64', fill: 'none' }, cloudPath('#e7f0fa', 2));
}

function StatBox(label, value, accent, compact = false) {
  return h(
    'div',
    {
      style: {
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        backgroundColor: 'rgba(9, 23, 41, 0.72)',
        border: '1px solid rgba(240, 202, 117, 0.24)',
        borderRadius: compact ? 18 : 22,
        padding: compact ? '13px 18px' : '20px 22px',
        alignItems: 'center',
        justifyContent: 'center',
      },
    },
    h(
      'div',
      {
        style: {
          fontSize: compact ? 16 : 20,
          fontWeight: 700,
          color: accent,
          letterSpacing: '1.6px',
          marginBottom: compact ? 4 : 8,
        },
      },
      label
    ),
    h('div', { style: { fontSize: compact ? 28 : 36, fontWeight: 800, color: '#ffffff' } }, value)
  );
}

function buildLayout(weather, type, assets) {
  const isStory = type === 'story';
  const width = 1080;
  const height = isStory ? 1920 : 1080;
  const colors = getThemeColors(weather.current.theme);

  const padTop = isStory ? 150 : 34;
  const padBottom = isStory ? 160 : 28;
  const padX = isStory ? 60 : 50;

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
        color: '#ffffff',
        fontFamily: 'PlusJakarta',
        overflow: 'hidden',
      },
    },
    // Background Uzunköprü historic bridge artwork blended softly into lower half
    h('img', {
      src: assets.bgUri,
      width,
      height: Math.round(width * 0.563),
      style: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        width,
        height: isStory ? 740 : 580,
        objectFit: 'cover',
        opacity: 0.42,
      },
    }),
    // Seamless atmospheric gradient overlay over bridge & glow at top
    h('div', {
      style: {
        position: 'absolute',
        top: 0,
        left: 0,
        width,
        height,
        backgroundImage: `linear-gradient(180deg, rgba(10, 26, 46, 0.72) 0%, rgba(10, 26, 46, 0.52) 48%, rgba(10, 26, 46, 0.84) 100%), ${colors.glow}`,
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

      // 1. HEADER: Brand logo + Title + Date pill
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
          { style: { display: 'flex', flexDirection: 'row', alignItems: 'center' } },
          h('img', {
            src: assets.logoUri,
            width: isStory ? 88 : 70,
            height: isStory ? 88 : 70,
            style: {
              borderRadius: 44,
              border: `3px solid ${colors.accent}`,
              marginRight: isStory ? 20 : 16,
            },
          }),
          h(
            'div',
            { style: { display: 'flex', flexDirection: 'column' } },
            h(
              'div',
              { style: { fontSize: isStory ? 32 : 27, fontWeight: 800, color: '#f7df9d', letterSpacing: '0.6px' } },
              "UZUNKÖPRÜ'DE YAŞAM"
            ),
            h(
              'div',
              { style: { fontSize: isStory ? 22 : 18, fontWeight: 500, color: '#cbd9eb', marginTop: 2 } },
              'Günlük Hava Durumu Raporu'
            )
          )
        ),
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              backgroundColor: colors.accentSoft,
              border: `1.5px solid ${colors.accent}`,
              borderRadius: 999,
              padding: isStory ? '12px 24px' : '9px 20px',
              fontSize: isStory ? 22 : 19,
              fontWeight: 700,
              color: '#fdf3d4',
            },
          },
          weather.dateShort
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
            backgroundColor: 'rgba(10, 25, 44, 0.72)',
            border: '1.5px solid rgba(240, 202, 117, 0.32)',
            borderRadius: isStory ? 34 : 28,
            padding: isStory ? '48px 44px' : '22px 32px',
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
                  fontSize: isStory ? 22 : 18,
                  fontWeight: 700,
                  color: colors.accent,
                  letterSpacing: '2.4px',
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
                { style: { fontSize: isStory ? 148 : 98, fontWeight: 800, lineHeight: 0.96, color: '#ffffff' } },
                `${weather.current.temp}°`
              ),
              h(
                'div',
                {
                  style: {
                    fontSize: isStory ? 44 : 34,
                    fontWeight: 700,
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
              { style: { fontSize: isStory ? 38 : 28, fontWeight: 700, color: '#f4f8fd', marginTop: isStory ? 14 : 8 } },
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
                width: isStory ? 210 : 144,
                height: isStory ? 210 : 144,
                borderRadius: 110,
                backgroundColor: 'rgba(255, 255, 255, 0.06)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
              },
            },
            WeatherIcon(weather.current.icon, isStory ? 148 : 102)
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
              marginTop: isStory ? 28 : 14,
              paddingTop: isStory ? 22 : 12,
              borderTop: '1px solid rgba(255, 255, 255, 0.12)',
              fontSize: isStory ? 24 : 20,
              fontWeight: 500,
              color: '#d4e2f3',
            },
          },
          h('div', { style: { display: 'flex' } }, `Hissedilen: ${weather.current.feelsLike}°C`),
          h('div', { style: { display: 'flex', color: '#f7df9d', fontWeight: 700 } }, `En Yüksek ${weather.today.max}° / En Düşük ${weather.today.min}°`),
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
            backgroundColor: 'rgba(9, 23, 41, 0.72)',
            border: '1px solid rgba(255, 255, 255, 0.14)',
            borderRadius: isStory ? 28 : 22,
            padding: isStory ? '30px 34px' : '15px 24px',
          },
        },
        h(
          'div',
          {
            style: {
              fontSize: isStory ? 20 : 16,
              fontWeight: 700,
              color: colors.accent,
              letterSpacing: '2px',
              marginBottom: isStory ? 18 : 10,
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
                  backgroundColor: 'rgba(255, 255, 255, 0.05)',
                  borderRadius: isStory ? 20 : 16,
                  padding: isStory ? '22px 24px' : '11px 16px',
                },
              },
              h(
                'div',
                { style: { display: 'flex', flexDirection: 'column' } },
                h('div', { style: { fontSize: isStory ? 22 : 18, fontWeight: 700, color: '#ffffff' } }, slot.label),
                h('div', { style: { fontSize: isStory ? 18 : 15, fontWeight: 500, color: '#a8bed7', marginTop: 1 } }, slot.time),
                h('div', { style: { fontSize: isStory ? 36 : 28, fontWeight: 800, color: '#f7df9d', marginTop: isStory ? 8 : 4 } }, `${slot.temp}°`)
              ),
              WeatherIcon(slot.icon, isStory ? 64 : 50)
            )
          )
        )
      ),

      // 5. 3 GÜNLÜK BAKIŞ (extra visible on Story, compact on Post)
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
                backgroundColor: 'rgba(9, 23, 41, 0.72)',
                border: '1px solid rgba(255, 255, 255, 0.13)',
                borderRadius: isStory ? 22 : 18,
                padding: isStory ? '24px 24px' : '11px 18px',
              },
            },
            h(
              'div',
              { style: { display: 'flex', flexDirection: 'column' } },
              h('div', { style: { fontSize: isStory ? 22 : 18, fontWeight: 700, color: '#ffffff' } }, d.dayName),
              h('div', { style: { fontSize: isStory ? 18 : 15, fontWeight: 500, color: '#a8bed7', marginTop: 1 } }, d.dateShort),
              h(
                'div',
                { style: { fontSize: isStory ? 24 : 20, fontWeight: 800, color: '#f7df9d', marginTop: isStory ? 6 : 3 } },
                `${d.max}° / ${d.min}°`
              )
            ),
            WeatherIcon(d.icon, isStory ? 54 : 44)
          )
        )
      ),

      // 6. GÜNÜN NOTU + MARKA FOOTER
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
              backgroundColor: 'rgba(245, 207, 118, 0.14)',
              border: '1px solid rgba(245, 207, 118, 0.42)',
              borderRadius: isStory ? 20 : 16,
              padding: isStory ? '18px 26px' : '11px 22px',
              fontSize: isStory ? 23 : 19,
              fontWeight: 700,
              color: '#fdf2d0',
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
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: isStory ? 6 : 4,
              paddingTop: isStory ? 6 : 2,
            },
          },
          h(
            'div',
            { style: { display: 'flex', fontSize: isStory ? 21 : 18, fontWeight: 700, color: '#f5d787' } },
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
                letterSpacing: '1.2px',
                color: '#d8e6f6',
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
