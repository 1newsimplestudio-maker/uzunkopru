// Uzunköprü Nöbetçi Eczane Kart Motoru (Gönderi 1:1 & Story 9:16 — Beyaz Logo + Kırmızı Kurumsal Tasarım)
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
  const [f500, f700, f800, fItalic, logoWhiteBuf, wmBuf] = await Promise.all([
    fs.readFile(path.join(base, 'fonts', 'PlusJakartaSans-500.ttf')),
    fs.readFile(path.join(base, 'fonts', 'PlusJakartaSans-700.ttf')),
    fs.readFile(path.join(base, 'fonts', 'PlusJakartaSans-800.ttf')),
    fs.readFile(path.join(base, 'fonts', 'PlayfairDisplay-Italic.woff')),
    fs.readFile(path.join(base, 'img', 'logo-white.png')),
    fs.readFile(path.join(base, 'img', 'pharmacy-wm.png')),
  ]);

  cachedAssets = {
    fonts: [
      { name: 'PlusJakarta', data: toArrayBuffer(f500), weight: 500, style: 'normal' },
      { name: 'PlusJakarta', data: toArrayBuffer(f700), weight: 700, style: 'normal' },
      { name: 'PlusJakarta', data: toArrayBuffer(f800), weight: 800, style: 'normal' },
      { name: 'PlayfairItalic', data: toArrayBuffer(fItalic), weight: 400, style: 'italic' },
    ],
    logoWhiteUri: `data:image/png;base64,${logoWhiteBuf.toString('base64')}`,
    wmUri: `data:image/png;base64,${wmBuf.toString('base64')}`,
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

function WhitePhoneIcon(size = 32) {
  const s = String(size);
  return h(
    'svg',
    { width: s, height: s, viewBox: '0 0 24 24', fill: 'none' },
    h('path', {
      d: 'M6.62 10.79C8.06 13.62 10.38 15.93 13.21 17.38L15.41 15.18C15.68 14.91 16.08 14.82 16.43 14.94C17.55 15.31 18.76 15.51 20 15.51C20.55 15.51 21 15.96 21 16.51V20C21 20.55 20.55 21 20 21C10.61 21 3 13.39 3 4C3 3.45 3.45 3 4 3H7.5C8.05 3 8.5 3.45 8.5 4C8.5 5.25 8.7 6.45 9.07 7.57C9.18 7.92 9.1 8.31 8.82 8.59L6.62 10.79Z',
      fill: '#ffffff',
    })
  );
}

function WhitePinIcon(size = 32) {
  const s = String(size);
  return h(
    'svg',
    { width: s, height: s, viewBox: '0 0 24 24', fill: 'none' },
    h('path', {
      d: 'M12 2C8.13 2 5 5.13 5 9C5 14.25 12 22 12 22C12 22 19 14.25 19 9C19 5.13 15.87 2 12 2ZM12 11.5C10.62 11.5 9.5 10.38 9.5 9C9.5 7.62 10.62 6.5 12 6.5C13.38 6.5 14.5 7.62 14.5 9C14.5 10.38 13.38 11.5 12 11.5Z',
      fill: '#ffffff',
    })
  );
}

function DoubleEBadge(size) {
  return h(
    'div',
    {
      style: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: size,
        height: size,
        border: '5px solid #ffffff',
        padding: 8,
      },
    },
    h(
      'div',
      {
        style: {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '100%',
          height: '100%',
          border: '2.5px solid #ffffff',
          color: '#ffffff',
          fontSize: Math.round(size * 0.62),
          fontWeight: 800,
          lineHeight: 1,
        },
      },
      'E'
    )
  );
}

function parseDateParts(data) {
  if (data.day && data.monthName && data.year && data.dayName) {
    return {
      dayMonth: `${String(data.day).padStart(2, '0')} ${data.monthName.toLocaleUpperCase('tr-TR')}`,
      year: String(data.year),
      dayName: data.dayName.toLocaleUpperCase('tr-TR'),
    };
  }
  const clean = String(data.dateFull || '').replace('•', ' ').trim().split(/\s+/);
  const d = (clean[0] || '').padStart(2, '0');
  const m = (clean[1] || '').toLocaleUpperCase('tr-TR');
  const y = clean[2] || String(new Date().getFullYear());
  const dn = (clean[3] || '').toLocaleUpperCase('tr-TR');
  return { dayMonth: `${d} ${m}`.trim(), year: y, dayName: dn };
}

function PharmacyItemBlock(p, { isStory, count, badgeText }) {
  const isSingle = count === 1;
  const isTwo = count === 2;

  const nameSize = isStory
    ? isSingle ? 52 : isTwo ? 44 : 38
    : isSingle ? 40 : isTwo ? 33 : 28;
  const phoneSize = isStory
    ? isSingle ? 40 : isTwo ? 34 : 30
    : isSingle ? 31 : isTwo ? 26 : 22;
  const addrSize = isStory
    ? isSingle ? 36 : isTwo ? 31 : 27
    : isSingle ? 28 : isTwo ? 24 : 20;
  const iconSize = isStory ? (isSingle ? 34 : 28) : isSingle ? 27 : 22;

  return h(
    'div',
    {
      style: {
        display: 'flex',
        flexDirection: 'column',
        gap: isStory ? (isSingle ? 18 : 12) : isSingle ? 14 : 9,
        width: '100%',
      },
    },
    h(
      'div',
      {
        style: {
          display: 'flex',
          fontSize: nameSize,
          fontWeight: 800,
          color: '#ffffff',
          letterSpacing: '0.5px',
          lineHeight: 1.12,
        },
      },
      String(p.name || '').toLocaleUpperCase('tr-TR')
    ),
    h(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          gap: isStory ? 16 : 12,
        },
      },
      WhitePhoneIcon(iconSize),
      h(
        'div',
        {
          style: {
            display: 'flex',
            fontSize: phoneSize,
            fontWeight: 500,
            color: '#ffffff',
            lineHeight: 1.2,
          },
        },
        p.phone
      )
    ),
    h(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'flex-start',
          gap: isStory ? 16 : 12,
        },
      },
      h(
        'div',
        { style: { display: 'flex', paddingTop: isStory ? 5 : 4 } },
        WhitePinIcon(iconSize)
      ),
      h(
        'div',
        {
          style: {
            display: 'flex',
            flex: 1,
            fontSize: addrSize,
            fontWeight: 500,
            color: '#ffffff',
            lineHeight: 1.32,
          },
        },
        p.address
      )
    ),
    isSingle
      ? h(
          'div',
          {
            style: {
              display: 'flex',
              marginTop: isStory ? 10 : 6,
            },
          },
          h(
            'div',
            {
              style: {
                display: 'flex',
                backgroundColor: '#ffffff',
                color: '#a80c16',
                padding: isStory ? '10px 22px' : '8px 18px',
                fontSize: isStory ? 28 : 22,
                fontWeight: 800,
                letterSpacing: '0.6px',
              },
            },
            badgeText
          )
        )
      : null
  );
}

function buildPharmacyHeaderBlock({ isStory, eSize, logoSize, dateParts, count }) {
  return h(
    'div',
    { style: { position: 'relative', display: 'flex', flexDirection: 'column', width: '100%' } },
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
      DoubleEBadge(eSize),
      h('img', {
        src: assetsRef?.logoWhiteUri,
        width: logoSize,
        height: logoSize,
        style: { width: logoSize, height: logoSize, marginTop: -8 },
      })
    ),
    h(
      'div',
      { style: { display: 'flex', flexDirection: 'column', marginTop: isStory ? 44 : 26, gap: isStory ? 4 : 2 } },
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'baseline',
            gap: 14,
            fontSize: isStory ? 54 : 42,
            color: '#ffffff',
            lineHeight: 1.08,
          },
        },
        h('span', { style: { fontWeight: 800 } }, dateParts.dayMonth),
        h('span', { style: { fontWeight: 500 } }, dateParts.year)
      ),
      h('div', { style: { display: 'flex', fontSize: isStory ? 54 : 42, fontWeight: 800, color: '#ffffff', lineHeight: 1.08 } }, dateParts.dayName)
    ),
    h(
      'div',
      { style: { display: 'flex', flexDirection: 'column', marginTop: isStory ? 84 : count > 1 ? 36 : 50, gap: 2 } },
      h('div', { style: { display: 'flex', fontSize: isStory ? 44 : 34, fontWeight: 500, color: '#ffffff', lineHeight: 1.12 } }, 'UZUNKÖPRÜ'),
      h('div', { style: { display: 'flex', fontSize: isStory ? 56 : 44, fontWeight: 800, color: '#ffffff', lineHeight: 1.1 } }, 'NÖBETÇİ ECZANELER')
    )
  );
}

let assetsRef = null;

function buildPharmacyListBlock(list, { isStory, count, badgeText }) {
  return h(
    'div',
    {
      style: {
        display: 'flex',
        flexDirection: 'column',
        marginTop: isStory ? (count === 1 ? 92 : 64) : count === 1 ? 52 : 30,
        gap: isStory ? (count === 2 ? 56 : 42) : count === 2 ? 28 : 20,
        width: '100%',
      },
    },
    ...list.map((p) => PharmacyItemBlock(p, { isStory, count, badgeText })),
    count > 1
      ? h(
          'div',
          { style: { display: 'flex', marginTop: isStory ? 6 : 2 } },
          h(
            'div',
            {
              style: {
                display: 'flex',
                backgroundColor: '#ffffff',
                color: '#a80c16',
                padding: isStory ? '9px 20px' : '7px 16px',
                fontSize: isStory ? 25 : 20,
                fontWeight: 800,
                letterSpacing: '0.6px',
              },
            },
            badgeText
          )
        )
      : null
  );
}

function buildPharmacyFooterBlock(isStory) {
  return h(
    'div',
    { style: { position: 'relative', display: 'flex', justifyContent: 'flex-end', width: '100%' } },
    h(
      'div',
      {
        style: {
          display: 'flex',
          fontFamily: 'PlayfairItalic',
          fontStyle: 'italic',
          fontSize: isStory ? 44 : 35,
          fontWeight: 400,
          color: '#ffffff',
        },
      },
      'Acil şifalar dileriz.'
    )
  );
}

export async function renderPharmacyCardBuffer(data, type = 'post') {
  const assets = await loadAssets();
  assetsRef = assets;
  const isStory = type === 'story';
  const width = isStory ? 1080 : 1350;
  const height = isStory ? 1920 : 1080;

  const list = (data.pharmacies || []).slice(0, 4);
  const count = Math.max(1, list.length);
  const dateParts = parseDateParts(data);
  const badgeText = data.badgeText || "ERTESİ GÜN 09:00'A KADAR AÇIK";

  const padX = isStory ? 96 : 86;
  const padTop = isStory ? 118 : 74;
  const padBottom = isStory ? 120 : 68;
  const eSize = isStory ? 204 : 152;
  const logoSize = isStory ? 268 : 212;

  const wmSize = isStory ? 1280 : 980;
  const wmLeft = isStory ? 60 : 340;
  const wmTop = isStory ? 460 : 190;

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
        backgroundImage: 'linear-gradient(180deg, #c0121c 0%, #940912 100%)',
        padding: `${padTop}px ${padX}px ${padBottom}px ${padX}px`,
        fontFamily: 'PlusJakarta',
        overflow: 'hidden',
      },
    },
    h('img', {
      src: assets.wmUri,
      width: wmSize,
      height: wmSize,
      style: { position: 'absolute', left: wmLeft, top: wmTop, width: wmSize, height: wmSize },
    }),
    h(
      'div',
      { style: { position: 'relative', display: 'flex', flexDirection: 'column', width: '100%' } },
      buildPharmacyHeaderBlock({ isStory, eSize, logoSize, dateParts, count }),
      buildPharmacyListBlock(list, { isStory, count, badgeText })
    ),
    buildPharmacyFooterBlock(isStory)
  );

  const imageResponse = new ImageResponse(element, { width, height, fonts: assets.fonts });
  return Buffer.from(await imageResponse.arrayBuffer());
}

export async function renderPharmacyVideoLayers(data) {
  const assets = await loadAssets();
  assetsRef = assets;
  const width = 1080;
  const height = 1920;

  const list = (data.pharmacies || []).slice(0, 4);
  const count = Math.max(1, list.length);
  const dateParts = parseDateParts(data);
  const badgeText = data.badgeText || "ERTESİ GÜN 09:00'A KADAR AÇIK";

  const padX = 96;
  const padTop = 118;
  const padBottom = 120;
  const eSize = 204;
  const logoSize = 268;

  // 1. Kırmızı degrade arka plan (tam 1080x1920)
  const bgEl = h('div', {
    style: {
      width,
      height,
      backgroundImage: 'linear-gradient(180deg, #c0121c 0%, #940912 100%)',
    },
  });

  // 2. Hareketli köprü filigran katmanı (1280x1280 şeffaf)
  const wmEl = h(
    'div',
    { style: { width: 1280, height: 1280, display: 'flex' } },
    h('img', { src: assets.wmUri, width: 1280, height: 1280, style: { width: 1280, height: 1280 } })
  );

  // 3. Üst sabit başlık + logo + tarih + alt imza (şeffaf zemin)
  const frameEl = h(
    'div',
    {
      style: {
        width,
        height,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: `${padTop}px ${padX}px ${padBottom}px ${padX}px`,
        fontFamily: 'PlusJakarta',
      },
    },
    buildPharmacyHeaderBlock({ isStory: true, eSize, logoSize, dateParts, count }),
    buildPharmacyFooterBlock(true)
  );

  // 4. Aşağıdan süzülerek beliren eczane listesi katmanı (şeffaf zemin)
  const listEl = h(
    'div',
    {
      style: {
        width,
        height,
        display: 'flex',
        flexDirection: 'column',
        padding: `${padTop}px ${padX}px ${padBottom}px ${padX}px`,
        fontFamily: 'PlusJakarta',
      },
    },
    h('div', { style: { display: 'flex', opacity: 0 } }, buildPharmacyHeaderBlock({ isStory: true, eSize, logoSize, dateParts, count })),
    buildPharmacyListBlock(list, { isStory: true, count, badgeText })
  );

  // 5. Yumuşak beyaz ışık kürecikleri efekti
  const sparkleShapes = [];
  for (let i = 0; i < 18; i++) {
    const cx = (i * 193 + 47) % 1040;
    const cy = (i * 179 + 61) % 1860;
    sparkleShapes.push(
      h('circle', {
        cx: String(cx),
        cy: String(cy),
        r: String(2.2 + (i % 4) * 1.1),
        fill: 'rgba(255, 255, 255, 0.16)',
      })
    );
  }
  const fxEl = h('svg', { width: String(width), height: String(height), viewBox: `0 0 ${width} ${height}`, fill: 'none' }, ...sparkleShapes);

  const [bgRes, wmRes, frameRes, listRes, fxRes] = await Promise.all([
    new ImageResponse(bgEl, { width, height }).arrayBuffer(),
    new ImageResponse(wmEl, { width: 1280, height: 1280 }).arrayBuffer(),
    new ImageResponse(frameEl, { width, height, fonts: assets.fonts }).arrayBuffer(),
    new ImageResponse(listEl, { width, height, fonts: assets.fonts }).arrayBuffer(),
    new ImageResponse(fxEl, { width, height }).arrayBuffer(),
  ]);

  return {
    bgPng: Buffer.from(bgRes),
    wmPng: Buffer.from(wmRes),
    framePng: Buffer.from(frameRes),
    listPng: Buffer.from(listRes),
    fxPng: Buffer.from(fxRes),
  };
}
