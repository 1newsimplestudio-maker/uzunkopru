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

export async function renderWeatherCardBuffer(weather, type = 'post') {
  const assets = await loadAssets();
  const isStory = type === 'story';
  const width = 1080;
  const height = isStory ? 1920 : 1080;

  const padX = isStory ? 78 : 72;
  const padTop = isStory ? 90 : 56;
  const padBottom = isStory ? 66 : 38;
  const heroH = isStory ? Math.round(height * 0.5) : Math.round(height * 0.55);

  const logoSize = isStory ? 204 : 164;
  const heroIconSize = isStory ? 270 : 216;
  const tempSize = isStory ? 210 : 164;

  const hairline = '1px solid rgba(255, 255, 255, 0.16)';
  const gold = '#f4c55e';
  const muted = '#b6cae2';

  const metrics = [
    { lbl: 'RÜZGAR', val: `${weather.current.wind} km/s` },
    { lbl: 'NEM', val: `%${weather.current.humidity}` },
    { lbl: 'YAĞIŞ', val: `%${weather.today.rainProb}` },
    { lbl: 'GÜN BATIMI', val: weather.today.sunset || '17:45' },
  ];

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
    // Üst atmosferik gün doğumu Uzunköprü Taş Köprü fotoğrafı (strictly clipped to heroH)
    h(
      'div',
      {
        style: {
          position: 'absolute',
          top: 0,
          left: 0,
          width,
          height: heroH,
          overflow: 'hidden',
          display: 'flex',
        },
      },
      h('img', {
        src: assets.bridgeUri,
        width,
        height: heroH,
        style: { width, height: heroH, objectFit: 'cover' },
      }),
      h('div', {
        style: {
          position: 'absolute',
          top: 0,
          left: 0,
          width,
          height: heroH,
          backgroundImage:
            'linear-gradient(180deg, rgba(8, 19, 36, 0.62) 0%, rgba(8, 19, 36, 0.44) 46%, #0a1628 100%)',
        },
      })
    ),

    // ANA İÇERİK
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
      // 1. ÜST HERO BÖLÜMÜ (Başlık + Beyaz Logo + Büyük Sıcaklık)
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', width: '100%' } },
        // Üst satır: Şehir / Tarih + Beyaz Logo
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

        // Sıcaklık + Boyutlu Hava İkonu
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
          h(
            'div',
            { style: { display: 'flex', alignItems: 'center', justifyContent: 'center', paddingTop: isStory ? 10 : 0 } },
            RichWeatherIcon(weather.current.icon, heroIconSize, `hero_${type}`)
          )
        )
      ),

      // 2. ALT EDİTORYAL IZGARA (Kutu yok, ince çizgili dergi düzeni)
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            width: '100%',
            gap: isStory ? 34 : 20,
          },
        },
        // 4 Metrik Şeridi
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
              h(
                'div',
                {
                  style: {
                    display: 'flex',
                    fontSize: isStory ? 20 : 16,
                    fontWeight: 800,
                    letterSpacing: '1.4px',
                    color: gold,
                  },
                },
                m.lbl
              ),
              h(
                'div',
                {
                  style: {
                    display: 'flex',
                    fontSize: isStory ? 34 : 26,
                    fontWeight: 800,
                    color: '#ffffff',
                  },
                },
                m.val
              )
            )
          )
        ),

        // Gün İçi Seyir (Sabah / Öğle / Akşam)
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
          h(
            'div',
            {
              style: {
                display: 'flex',
                fontSize: isStory ? 20 : 16,
                fontWeight: 800,
                letterSpacing: '1.6px',
                color: gold,
              },
            },
            'GÜN İÇİ SEYİR'
          ),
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
                  h(
                    'div',
                    { style: { display: 'flex', fontSize: isStory ? 27 : 21, fontWeight: 800, color: '#ffffff' } },
                    slot.label
                  ),
                  h(
                    'div',
                    { style: { display: 'flex', fontSize: isStory ? 21 : 17, fontWeight: 500, color: muted } },
                    slot.time
                  ),
                  h(
                    'div',
                    {
                      style: {
                        display: 'flex',
                        fontSize: isStory ? 50 : 38,
                        fontWeight: 800,
                        color: '#ffffff',
                        marginTop: isStory ? 6 : 2,
                      },
                    },
                    `${slot.temp}°`
                  )
                ),
                RichWeatherIcon(slot.icon, isStory ? 74 : 58, `sl_${i}_${type}`)
              )
            )
          )
        ),

        // Önümüzdeki 3 Gün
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
          h(
            'div',
            {
              style: {
                display: 'flex',
                fontSize: isStory ? 20 : 16,
                fontWeight: 800,
                letterSpacing: '1.6px',
                color: gold,
              },
            },
            'ÖNÜMÜZDEKİ 3 GÜN'
          ),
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
                  h(
                    'div',
                    { style: { display: 'flex', fontSize: isStory ? 27 : 21, fontWeight: 800, color: '#ffffff' } },
                    d.dayName
                  ),
                  h(
                    'div',
                    { style: { display: 'flex', fontSize: isStory ? 21 : 17, fontWeight: 500, color: muted } },
                    d.dateShort
                  ),
                  h(
                    'div',
                    {
                      style: {
                        display: 'flex',
                        flexDirection: 'row',
                        alignItems: 'baseline',
                        gap: 8,
                        marginTop: isStory ? 8 : 4,
                      },
                    },
                    h(
                      'span',
                      { style: { fontSize: isStory ? 38 : 30, fontWeight: 800, color: gold } },
                      `${d.max}°`
                    ),
                    h(
                      'span',
                      { style: { fontSize: isStory ? 30 : 24, fontWeight: 500, color: muted } },
                      `/ ${d.min}°`
                    )
                  )
                ),
                RichWeatherIcon(d.icon, isStory ? 66 : 52, `nd_${i}_${type}`)
              )
            )
          )
        ),

        // Günün Notu + Alt Bülten İmzası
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
          h(
            'div',
            {
              style: {
                display: 'flex',
                fontSize: isStory ? 20 : 16,
                fontWeight: 500,
                color: muted,
              },
            },
            "Uzunköprü'de Yaşam  •  Günlük Şehir Bülteni"
          )
        )
      )
    )
  );

  const imageResponse = new ImageResponse(element, { width, height, fonts: assets.fonts });
  return Buffer.from(await imageResponse.arrayBuffer());
}
