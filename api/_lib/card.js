// Uzunköprü Günlük Hava Durumu Kart Motoru (Editoryal Gönderi 1:1 & Story 9:16 — Gün Doğumu Köprü + Beyaz Logo)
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
  const [f500, f700, f800, fItalic, logoWhiteBuf, bridgeBuf] = await Promise.all([
    fs.readFile(path.join(base, 'fonts', 'PlusJakartaSans-500.ttf')),
    fs.readFile(path.join(base, 'fonts', 'PlusJakartaSans-700.ttf')),
    fs.readFile(path.join(base, 'fonts', 'PlusJakartaSans-800.ttf')),
    fs.readFile(path.join(base, 'fonts', 'PlayfairDisplay-Italic.woff')),
    fs.readFile(path.join(base, 'img', 'logo-white.png')),
    fs.readFile(path.join(base, 'img', 'bridge-bg.jpg')),
  ]);

  cachedAssets = {
    fonts: [
      { name: 'PlusJakarta', data: toArrayBuffer(f500), weight: 500, style: 'normal' },
      { name: 'PlusJakarta', data: toArrayBuffer(f700), weight: 700, style: 'normal' },
      { name: 'PlusJakarta', data: toArrayBuffer(f800), weight: 800, style: 'normal' },
      { name: 'PlayfairItalic', data: toArrayBuffer(fItalic), weight: 400, style: 'italic' },
    ],
    logoWhiteUri: `data:image/png;base64,${logoWhiteBuf.toString('base64')}`,
    bridgeUri: `data:image/jpeg;base64,${bridgeBuf.toString('base64')}`,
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

// Zengin, boyutlu, gölgeli hava durumu SVG ikonları
function RichWeatherIcon(type, size = 120, uid = 'ic') {
  const s = String(size);
  const sunGradId = `sg_${uid}`;
  const cloudGradId = `cg_${uid}`;

  const defs = h(
    'defs',
    null,
    h(
      'linearGradient',
      { id: sunGradId, x1: '0', y1: '0', x2: '0', y2: '1' },
      h('stop', { offset: '0%', stopColor: '#fde047' }),
      h('stop', { offset: '100%', stopColor: '#f59e0b' })
    ),
    h(
      'linearGradient',
      { id: cloudGradId, x1: '0', y1: '0', x2: '0', y2: '1' },
      h('stop', { offset: '0%', stopColor: '#ffffff' }),
      h('stop', { offset: '100%', stopColor: '#cbdcf0' })
    )
  );

  const cloudShape = (dy = 0, scale = 1, dx = 0) =>
    h('path', {
      d: `M${19 * scale + dx} ${47 * scale + dy}H${47 * scale + dx}C${52.8 * scale + dx} ${47 * scale + dy} ${57 * scale + dx} ${42.6 * scale + dy} ${57 * scale + dx} ${37 * scale + dy}C${57 * scale + dx} ${31.8 * scale + dy} ${53 * scale + dx} ${27.4 * scale + dy} ${47.8 * scale + dx} ${27 * scale + dy}C${46 * scale + dx} ${20.2 * scale + dy} ${39.8 * scale + dx} ${15.5 * scale + dy} ${32.8 * scale + dx} ${15.5 * scale + dy}C${25.2 * scale + dx} ${15.5 * scale + dy} ${19 * scale + dx} ${21.4 * scale + dy} ${18.4 * scale + dx} ${28.8 * scale + dy}C${13.5 * scale + dx} ${29.4 * scale + dy} ${10 * scale + dx} ${33.6 * scale + dy} ${10 * scale + dx} ${38.6 * scale + dy}C${10 * scale + dx} ${43.2 * scale + dy} ${14 * scale + dx} ${47 * scale + dy} ${19 * scale + dx} ${47 * scale + dy}Z`,
      fill: `url(#${cloudGradId})`,
    });

  if (type === 'sun') {
    return h(
      'svg',
      { width: s, height: s, viewBox: '0 0 64 64', fill: 'none' },
      defs,
      h('circle', { cx: '32', cy: '32', r: '25', fill: 'rgba(251, 191, 36, 0.22)' }),
      h('circle', { cx: '32', cy: '32', r: '16', fill: `url(#${sunGradId})` })
    );
  }

  if (type === 'partly') {
    return h(
      'svg',
      { width: s, height: s, viewBox: '0 0 64 64', fill: 'none' },
      defs,
      h('circle', { cx: '41', cy: '23', r: '17', fill: 'rgba(251, 191, 36, 0.22)' }),
      h('circle', { cx: '41', cy: '23', r: '11.5', fill: `url(#${sunGradId})` }),
      cloudShape(6, 0.92, -3)
    );
  }

  if (type === 'fog') {
    return h(
      'svg',
      { width: s, height: s, viewBox: '0 0 64 64', fill: 'none' },
      defs,
      cloudShape(-3, 0.95, 0),
      h('rect', { x: '13', y: '47', width: '36', height: '3.2', rx: '1.6', fill: 'rgba(186, 214, 245, 0.85)' }),
      h('rect', { x: '18', y: '53', width: '26', height: '3.2', rx: '1.6', fill: 'rgba(148, 184, 224, 0.75)' })
    );
  }

  if (type === 'rain') {
    return h(
      'svg',
      { width: s, height: s, viewBox: '0 0 64 64', fill: 'none' },
      defs,
      cloudShape(-4, 0.95, 0),
      h('line', { x1: '22', y1: '47', x2: '18', y2: '56', stroke: '#38bdf8', strokeWidth: '3.4', strokeLinecap: 'round' }),
      h('line', { x1: '32', y1: '47', x2: '28', y2: '58', stroke: '#60a5fa', strokeWidth: '3.4', strokeLinecap: 'round' }),
      h('line', { x1: '42', y1: '47', x2: '38', y2: '56', stroke: '#38bdf8', strokeWidth: '3.4', strokeLinecap: 'round' })
    );
  }

  if (type === 'snow') {
    return h(
      'svg',
      { width: s, height: s, viewBox: '0 0 64 64', fill: 'none' },
      defs,
      cloudShape(-4, 0.95, 0),
      h('circle', { cx: '21', cy: '51', r: '3.2', fill: '#e0f2fe' }),
      h('circle', { cx: '32', cy: '55', r: '3.4', fill: '#bae6fd' }),
      h('circle', { cx: '43', cy: '51', r: '3.2', fill: '#e0f2fe' })
    );
  }

  if (type === 'storm') {
    return h(
      'svg',
      { width: s, height: s, viewBox: '0 0 64 64', fill: 'none' },
      defs,
      cloudShape(-4, 0.95, 0),
      h('path', { d: 'M34 43L25 53H32L29 61L40 50H33L36 43Z', fill: '#fbbf24' })
    );
  }

  // Default: cloud
  return h(
    'svg',
    { width: s, height: s, viewBox: '0 0 64 64', fill: 'none' },
    defs,
    cloudShape(2, 0.98, 0)
  );
}

function buildWeatherTopHero(weather, assets, isStory, { includeHeroIcon = true } = {}) {
  const heroIconSize = isStory ? 270 : 216;
  const logoSize = isStory ? 204 : 164;
  const tempSize = isStory ? 210 : 164;
  const gold = '#f4c55e';
  const muted = '#b6cae2';

  return h(
    'div',
    { style: { display: 'flex', flexDirection: 'column', width: '100%' } },
    h(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          width: '100%',
        },
      },
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', gap: isStory ? 6 : 4 } },
        h(
          'div',
          {
            style: {
              display: 'flex',
              fontSize: isStory ? 25 : 20,
              fontWeight: 800,
              letterSpacing: '2.2px',
              color: gold,
            },
          },
          'UZUNKÖPRÜ  •  HAVA DURUMU'
        ),
        h(
          'div',
          {
            style: {
              display: 'flex',
              fontSize: isStory ? 42 : 33,
              fontWeight: 800,
              color: '#ffffff',
              lineHeight: 1.1,
            },
          },
          weather.dateShort
        ),
        h(
          'div',
          {
            style: {
              display: 'flex',
              fontSize: isStory ? 26 : 21,
              fontWeight: 500,
              color: muted,
            },
          },
          'Sabah Gün Doğumu Raporu'
        )
      ),
      h('img', {
        src: assets.logoWhiteUri,
        width: logoSize,
        height: logoSize,
        style: { width: logoSize, height: logoSize, marginTop: -8 },
      })
    ),
    h(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          width: '100%',
          marginTop: isStory ? 115 : 44,
        },
      },
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'column' } },
        h(
          'div',
          {
            style: {
              display: 'flex',
              fontSize: tempSize,
              fontWeight: 800,
              color: '#ffffff',
              lineHeight: 0.94,
              letterSpacing: '-4px',
            },
          },
          `${weather.current.temp}°`
        ),
        h('div', {
          style: {
            display: 'flex',
            width: 78,
            height: 3,
            backgroundColor: gold,
            marginTop: isStory ? 24 : 16,
            marginBottom: isStory ? 14 : 10,
          },
        }),
        h(
          'div',
          {
            style: {
              display: 'flex',
              fontSize: isStory ? 46 : 36,
              fontWeight: 800,
              color: '#ffffff',
              lineHeight: 1.1,
            },
          },
          weather.current.label
        ),
        h(
          'div',
          {
            style: {
              display: 'flex',
              fontSize: isStory ? 27 : 21,
              fontWeight: 500,
              color: muted,
              marginTop: isStory ? 10 : 6,
            },
          },
          `Hissedilen ${weather.current.feelsLike}°   •   En Yüksek ${weather.today.max}° / En Düşük ${weather.today.min}°`
        )
      ),
      includeHeroIcon
        ? h(
            'div',
            { style: { display: 'flex', alignItems: 'center', justifyContent: 'center', paddingTop: isStory ? 10 : 0 } },
            RichWeatherIcon(weather.current.icon, heroIconSize, `hero_${isStory ? 'story' : 'post'}`)
          )
        : h('div', { style: { display: 'flex', width: heroIconSize, height: heroIconSize } })
    )
  );
}

function buildWeatherBottomGrid(weather, isStory) {
  const hairline = '1px solid rgba(255, 255, 255, 0.16)';
  const gold = '#f4c55e';
  const muted = '#b6cae2';
  const metrics = [
    { lbl: 'RÜZGAR', val: `${weather.current.wind} km/s` },
    { lbl: 'NEM', val: `%${weather.current.humidity}` },
    { lbl: 'YAĞIŞ', val: `%${weather.today.rainProb}` },
    { lbl: 'GÜN BATIMI', val: weather.today.sunset || '17:45' },
  ];

  return h(
    'div',
    { style: { display: 'flex', flexDirection: 'column', width: '100%', gap: isStory ? 34 : 20 } },
    h(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'row',
          width: '100%',
          borderTop: hairline,
          paddingTop: isStory ? 32 : 20,
        },
      },
      ...metrics.map((m, i) =>
        h(
          'div',
          {
            style: {
              display: 'flex',
              flexDirection: 'column',
              flex: 1,
              borderLeft: i > 0 ? hairline : 'none',
              paddingLeft: i > 0 ? 22 : 0,
              gap: isStory ? 6 : 3,
            },
          },
          h('div', { style: { display: 'flex', fontSize: isStory ? 20 : 16, fontWeight: 800, letterSpacing: '1.4px', color: gold } }, m.lbl),
          h('div', { style: { display: 'flex', fontSize: isStory ? 34 : 26, fontWeight: 800, color: '#ffffff' } }, m.val)
        )
      )
    ),
    h(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          borderTop: hairline,
          paddingTop: isStory ? 28 : 18,
          gap: isStory ? 20 : 12,
        },
      },
      h('div', { style: { display: 'flex', fontSize: isStory ? 20 : 16, fontWeight: 800, letterSpacing: '1.6px', color: gold } }, 'GÜN İÇİ SEYİR'),
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'row', width: '100%' } },
        ...weather.slots.map((slot, i) =>
          h(
            'div',
            {
              style: {
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                flex: 1,
                borderLeft: i > 0 ? hairline : 'none',
                paddingLeft: i > 0 ? 26 : 0,
                paddingRight: i < 2 ? 22 : 0,
              },
            },
            h(
              'div',
              { style: { display: 'flex', flexDirection: 'column' } },
              h('div', { style: { display: 'flex', fontSize: isStory ? 27 : 21, fontWeight: 800, color: '#ffffff' } }, slot.label),
              h('div', { style: { display: 'flex', fontSize: isStory ? 21 : 17, fontWeight: 500, color: muted } }, slot.time),
              h('div', { style: { display: 'flex', fontSize: isStory ? 50 : 38, fontWeight: 800, color: '#ffffff', marginTop: isStory ? 6 : 2 } }, `${slot.temp}°`)
            ),
            RichWeatherIcon(slot.icon, isStory ? 74 : 58, `sl_${i}_${isStory ? 's' : 'p'}`)
          )
        )
      )
    ),
    h(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          borderTop: hairline,
          paddingTop: isStory ? 28 : 18,
          gap: isStory ? 20 : 12,
        },
      },
      h('div', { style: { display: 'flex', fontSize: isStory ? 20 : 16, fontWeight: 800, letterSpacing: '1.6px', color: gold } }, 'ÖNÜMÜZDEKİ 3 GÜN'),
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'row', width: '100%' } },
        ...weather.nextDays.map((d, i) =>
          h(
            'div',
            {
              style: {
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                flex: 1,
                borderLeft: i > 0 ? hairline : 'none',
                paddingLeft: i > 0 ? 26 : 0,
                paddingRight: i < 2 ? 22 : 0,
              },
            },
            h(
              'div',
              { style: { display: 'flex', flexDirection: 'column' } },
              h('div', { style: { display: 'flex', fontSize: isStory ? 27 : 21, fontWeight: 800, color: '#ffffff' } }, d.dayName),
              h('div', { style: { display: 'flex', fontSize: isStory ? 21 : 17, fontWeight: 500, color: muted } }, d.dateShort),
              h(
                'div',
                { style: { display: 'flex', flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: isStory ? 8 : 4 } },
                h('span', { style: { fontSize: isStory ? 38 : 30, fontWeight: 800, color: gold } }, `${d.max}°`),
                h('span', { style: { fontSize: isStory ? 30 : 24, fontWeight: 500, color: muted } }, `/ ${d.min}°`)
              )
            ),
            RichWeatherIcon(d.icon, isStory ? 66 : 52, `nd_${i}_${isStory ? 's' : 'p'}`)
          )
        )
      )
    ),
    h(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          borderTop: hairline,
          paddingTop: isStory ? 28 : 16,
          gap: isStory ? 24 : 14,
        },
      },
      h(
        'div',
        {
          style: {
            display: 'flex',
            fontFamily: 'PlayfairItalic',
            fontStyle: 'italic',
            fontSize: isStory ? 31 : 23,
            fontWeight: 400,
            color: gold,
            lineHeight: 1.3,
          },
        },
        weather.advice
      ),
      h('div', { style: { display: 'flex', fontSize: isStory ? 20 : 16, fontWeight: 500, color: muted } }, "Uzunköprü'de Yaşam  •  Günlük Şehir Bülteni")
    )
  );
}

export async function renderWeatherCardBuffer(weather, type = 'post') {
  const assets = await loadAssets();
  const isStory = type === 'story';
  const width = isStory ? 1080 : 1350;
  const height = isStory ? 1920 : 1080;

  const padX = isStory ? 78 : 72;
  const padTop = isStory ? 90 : 56;
  const padBottom = isStory ? 66 : 38;
  const heroH = isStory ? Math.round(height * 0.5) : Math.round(height * 0.55);

  const element = h(
    'div',
    {
      style: {
        position: 'relative',
        width,
        height,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        backgroundColor: '#0a1628',
        fontFamily: 'PlusJakarta',
        overflow: 'hidden',
      },
    },
    h(
      'div',
      { style: { position: 'absolute', top: 0, left: 0, width, height: heroH, overflow: 'hidden', display: 'flex' } },
      h('img', { src: assets.bridgeUri, width, height: heroH, style: { width, height: heroH, objectFit: 'cover' } }),
      h('div', {
        style: {
          position: 'absolute',
          top: 0,
          left: 0,
          width,
          height: heroH,
          backgroundImage: 'linear-gradient(180deg, rgba(8, 19, 36, 0.62) 0%, rgba(8, 19, 36, 0.44) 46%, #0a1628 100%)',
        },
      })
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
      buildWeatherTopHero(weather, assets, isStory, { includeHeroIcon: true }),
      buildWeatherBottomGrid(weather, isStory)
    )
  );

  const imageResponse = new ImageResponse(element, { width, height, fonts: assets.fonts });
  return Buffer.from(await imageResponse.arrayBuffer());
}

export async function renderWeatherVideoLayers(weather) {
  const assets = await loadAssets();
  const width = 1080;
  const height = 1920;
  const heroH = 960;
  const padX = 78;
  const padTop = 90;
  const padBottom = 66;
  const iconType = weather?.current?.icon || 'partly';

  // 1. Üst köprü gölge gradyanı + alt lacivert zemin + başlık/sıcaklık (köprü ve ikon hariç şeffaf üst)
  const headerEl = h(
    'div',
    {
      style: {
        position: 'relative',
        width,
        height,
        display: 'flex',
        flexDirection: 'column',
        fontFamily: 'PlusJakarta',
      },
    },
    h('div', {
      style: {
        position: 'absolute',
        top: 0,
        left: 0,
        width,
        height: heroH,
        backgroundImage: 'linear-gradient(180deg, rgba(8, 19, 36, 0.62) 0%, rgba(8, 19, 36, 0.44) 46%, #0a1628 100%)',
      },
    }),
    h('div', {
      style: {
        position: 'absolute',
        top: heroH - 2,
        left: 0,
        width,
        height: height - heroH + 2,
        backgroundColor: '#0a1628',
      },
    }),
    h(
      'div',
      {
        style: {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          padding: `${padTop}px ${padX}px 0 ${padX}px`,
        },
      },
      buildWeatherTopHero(weather, assets, true, { includeHeroIcon: false })
    )
  );

  // 2. Alt bülten ızgarası (kayarak + görünürlükle gelecek katman)
  const bottomEl = h(
    'div',
    {
      style: {
        width,
        height,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end',
        padding: `0 ${padX}px ${padBottom}px ${padX}px`,
        fontFamily: 'PlusJakarta',
      },
    },
    buildWeatherBottomGrid(weather, true)
  );

  // 3. Yüzen ana hava ikonu (270x270 şeffaf)
  const iconEl = h(
    'div',
    { style: { width: 270, height: 270, display: 'flex', alignItems: 'center', justifyContent: 'center' } },
    RichWeatherIcon(iconType, 270, 'hero_anim')
  );

  // 4. Hava koşuluna özel kesintisiz döngüsel efekt şeridi (1080x960 şeffaf)
  const fxShapes = [];
  if (iconType === 'rain' || iconType === 'storm') {
    for (let i = 0; i < 42; i++) {
      const x1 = (i * 173 + 29) % 1060;
      const y1 = (i * 197 + 41) % 900;
      fxShapes.push(
        h('line', {
          x1: String(x1),
          y1: String(y1),
          x2: String(x1 - 14),
          y2: String(y1 + 36),
          stroke: 'rgba(147, 210, 255, 0.34)',
          strokeWidth: i % 3 === 0 ? '2.4' : '1.6',
          strokeLinecap: 'round',
        })
      );
    }
  } else if (iconType === 'snow') {
    for (let i = 0; i < 36; i++) {
      const cx = (i * 167 + 23) % 1060;
      const cy = (i * 193 + 37) % 920;
      fxShapes.push(
        h('circle', {
          cx: String(cx),
          cy: String(cy),
          r: String(2.5 + (i % 4) * 1.1),
          fill: 'rgba(224, 242, 254, 0.55)',
        })
      );
    }
  } else if (iconType === 'fog' || iconType === 'cloud') {
    for (let i = 0; i < 10; i++) {
      const cx = (i * 211 + 80) % 1080;
      const cy = 480 + ((i * 67) % 340);
      fxShapes.push(
        h('ellipse', {
          cx: String(cx),
          cy: String(cy),
          rx: String(190 + (i % 3) * 55),
          ry: String(28 + (i % 2) * 12),
          fill: 'rgba(203, 220, 245, 0.10)',
        })
      );
    }
  } else {
    // Güneşli / parçalı bulutlu: sıcak altın ışık tanecikleri
    for (let i = 0; i < 28; i++) {
      const cx = (i * 179 + 31) % 1060;
      const cy = (i * 151 + 19) % 860;
      fxShapes.push(
        h('circle', {
          cx: String(cx),
          cy: String(cy),
          r: String(2.2 + (i % 4) * 1.2),
          fill: 'rgba(253, 224, 71, 0.24)',
        })
      );
    }
  }

  const fxEl = h(
    'svg',
    { width: String(width), height: String(heroH), viewBox: `0 0 ${width} ${heroH}`, fill: 'none' },
    ...fxShapes
  );

  const [headerRes, bottomRes, iconRes, fxRes] = await Promise.all([
    new ImageResponse(headerEl, { width, height, fonts: assets.fonts }).arrayBuffer(),
    new ImageResponse(bottomEl, { width, height, fonts: assets.fonts }).arrayBuffer(),
    new ImageResponse(iconEl, { width: 270, height: 270 }).arrayBuffer(),
    new ImageResponse(fxEl, { width, height: heroH }).arrayBuffer(),
  ]);

  return {
    uiHeaderOverlayPng: Buffer.from(headerRes),
    uiBottomGridPng: Buffer.from(bottomRes),
    heroIconPng: Buffer.from(iconRes),
    fxTilePng: Buffer.from(fxRes),
    iconType,
  };
}

export async function renderWeeklyWeatherCardBuffer(weekly) {
  const assets = await loadAssets();
  const width = 1350;
  const height = 1080;
  const padX = 64;
  const padTop = 46;
  const padBottom = 38;
  const gold = '#f4c55e';
  const muted = '#b6cae2';

  const toneColors = {
    ok: { bg: 'rgba(22, 163, 74, 0.16)', border: 'rgba(74, 222, 128, 0.45)', title: '#86efac' },
    info: { bg: 'rgba(37, 99, 235, 0.16)', border: 'rgba(96, 165, 250, 0.45)', title: '#93c5fd' },
    warn: { bg: 'rgba(217, 119, 6, 0.16)', border: 'rgba(251, 191, 36, 0.45)', title: '#fcd34d' },
    alert: { bg: 'rgba(220, 38, 38, 0.18)', border: 'rgba(248, 113, 113, 0.50)', title: '#fca5a5' },
  };

  const element = h(
    'div',
    {
      style: {
        position: 'relative',
        width,
        height,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        backgroundColor: '#09182c',
        fontFamily: 'PlusJakarta',
        color: '#ffffff',
        overflow: 'hidden',
      },
    },
    h(
      'div',
      { style: { position: 'absolute', bottom: 0, left: 0, width, height: 480, display: 'flex', overflow: 'hidden' } },
      h('img', { src: assets.bridgeUri, width, height: 480, style: { width, height: 480, objectFit: 'cover', opacity: 0.42 } }),
      h('div', {
        style: {
          position: 'absolute',
          inset: 0,
          width,
          height: 480,
          backgroundImage: 'linear-gradient(180deg, #09182c 0%, rgba(9, 24, 44, 0.86) 44%, rgba(7, 18, 34, 0.90) 100%)',
        },
      })
    ),
    h('div', { style: { position: 'absolute', top: 0, left: 0, width, height: 7, backgroundColor: gold } }),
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
          { style: { display: 'flex', flexDirection: 'column', gap: 6 } },
          h(
            'div',
            { style: { display: 'flex', fontSize: 21, fontWeight: 800, letterSpacing: '2.2px', color: gold } },
            'UZUNKÖPRÜ  •  5 GÜNLÜK HAVA & TARIM TAHMİNİ'
          ),
          h(
            'div',
            { style: { display: 'flex', fontSize: 42, fontWeight: 800, color: '#ffffff', lineHeight: 1.1 } },
            weekly.rangeText
          ),
          h(
            'div',
            { style: { display: 'flex', fontSize: 22, fontWeight: 500, color: muted } },
            `Hafta Boyu Sıcaklık Bandı: ${weekly.minTempWeek}°C – ${weekly.maxTempWeek}°C`
          )
        ),
        h('img', { src: assets.logoWhiteUri, width: 158, height: 158, style: { width: 158, height: 158 } })
      ),
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'row', width: '100%', gap: 16 } },
        ...weekly.days.map((d, idx) =>
          h(
            'div',
            {
              style: {
                display: 'flex',
                flex: 1,
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: 'rgba(13, 33, 60, 0.86)',
                border: '1.5px solid rgba(255, 255, 255, 0.14)',
                borderRadius: 20,
                padding: '26px 14px',
                gap: 14,
              },
            },
            h(
              'div',
              { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 } },
              h('div', { style: { display: 'flex', fontSize: 24, fontWeight: 800, color: '#ffffff' } }, d.dayName),
              h('div', { style: { display: 'flex', fontSize: 17, fontWeight: 500, color: muted } }, d.dateShort)
            ),
            RichWeatherIcon(d.icon, 78, `wk_${idx}`),
            h('div', { style: { display: 'flex', fontSize: 17, fontWeight: 600, color: '#dce8f6', textAlign: 'center' } }, d.label),
            h(
              'div',
              { style: { display: 'flex', flexDirection: 'row', alignItems: 'baseline', gap: 10 } },
              h('div', { style: { display: 'flex', fontSize: 42, fontWeight: 800, color: '#ffffff' } }, `${d.max}°`),
              h('div', { style: { display: 'flex', fontSize: 24, fontWeight: 700, color: '#7dd3fc' } }, `${d.min}°`)
            ),
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  width: '100%',
                  borderTop: '1px solid rgba(255,255,255,0.12)',
                  paddingTop: 12,
                  gap: 4,
                  fontSize: 16,
                  fontWeight: 600,
                  color: muted,
                },
              },
              h('div', { style: { display: 'flex' } }, `Yağış: %${d.rainProb}`),
              h('div', { style: { display: 'flex' } }, `Rüzgâr: ${d.windMax} km/s`)
            )
          )
        )
      ),
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'row', width: '100%', gap: 16 } },
        ...weekly.badges.map((b) => {
          const tc = toneColors[b.tone] || toneColors.ok;
          return h(
            'div',
            {
              style: {
                display: 'flex',
                flex: 1,
                flexDirection: 'column',
                backgroundColor: tc.bg,
                border: `1.5px solid ${tc.border}`,
                borderRadius: 16,
                padding: '16px 20px',
                gap: 6,
              },
            },
            h('div', { style: { display: 'flex', fontSize: 15, fontWeight: 800, letterSpacing: '1.2px', color: tc.title } }, b.title),
            h('div', { style: { display: 'flex', fontSize: 21, fontWeight: 700, color: '#ffffff' } }, b.value)
          );
        })
      ),
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            width: '100%',
            borderTop: '1.5px solid rgba(244, 197, 94, 0.35)',
            paddingTop: 14,
          },
        },
        h('div', { style: { display: 'flex', fontFamily: 'PlayfairItalic', fontStyle: 'italic', fontSize: 23, color: gold } }, weekly.advice),
        h('div', { style: { display: 'flex', fontSize: 20, fontWeight: 800, color: '#ffffff' } }, "Uzunköprü'de Yaşam © 2026")
      )
    )
  );

  const imageResponse = new ImageResponse(element, { width, height, fonts: assets.fonts });
  return Buffer.from(await imageResponse.arrayBuffer());
}
