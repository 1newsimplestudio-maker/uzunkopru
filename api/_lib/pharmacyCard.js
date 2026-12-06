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

function PharmacyESign(size = 86) {
  const s = String(size);
  return h(
    'svg',
    { width: s, height: s, viewBox: '0 0 80 80', fill: 'none' },
    h('rect', { x: '4', y: '4', width: '72', height: '72', rx: '18', fill: '#d92638', stroke: '#ffffff', strokeWidth: '4' }),
    h('path', {
      d: 'M24 20H56V30H35V35.5H52V45H35V50.5H56V60.5H24V20Z',
      fill: '#ffffff',
    })
  );
}

function PinIcon(size = 30) {
  const s = String(size);
  return h(
    'svg',
    { width: s, height: s, viewBox: '0 0 24 24', fill: 'none' },
    h('path', {
      d: 'M12 2C8.13 2 5 5.13 5 9C5 14.25 12 22 12 22C12 22 19 14.25 19 9C19 5.13 15.87 2 12 2Z',
      stroke: '#ff6b78',
      strokeWidth: '2.2',
      fill: 'rgba(255, 107, 120, 0.16)',
    }),
    h('circle', { cx: '12', cy: '9', r: '2.6', fill: '#ffffff' })
  );
}

function PhoneIcon(size = 30) {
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

function PharmacyCardBox(p, isSingle, isStory) {
  return h(
    'div',
    {
      style: {
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        backgroundColor: 'rgba(11, 24, 42, 0.84)',
        border: '2px solid rgba(255, 92, 108, 0.45)',
        borderRadius: isStory ? 34 : 28,
        padding: isSingle ? (isStory ? '52px 46px' : '30px 38px') : isStory ? '28px 34px' : '18px 26px',
        gap: isSingle ? (isStory ? 34 : 20) : isStory ? 16 : 10,
      },
    },
    // Pharmacy Name Header
    h(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          gap: isSingle ? (isStory ? 24 : 20) : 16,
        },
      },
      PharmacyESign(isSingle ? (isStory ? 90 : 76) : isStory ? 66 : 52),
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', flex: 1 } },
        h(
          'div',
          {
            style: {
              display: 'flex',
              fontSize: isSingle ? (isStory ? 20 : 18) : isStory ? 17 : 15,
              fontWeight: 800,
              color: '#ff7a86',
              letterSpacing: '2.4px',
              marginBottom: isStory ? 6 : 4,
            },
          },
          'UZUNKÖPRÜ NÖBETÇİ ECZANESİ'
        ),
        h(
          'div',
          {
            style: {
              display: 'flex',
              fontSize: isSingle ? (isStory ? 62 : 48) : isStory ? 40 : 32,
              fontWeight: 800,
              color: '#ffffff',
              lineHeight: 1.08,
            },
          },
          p.name
        )
      )
    ),

    // Divider
    h('div', {
      style: {
        width: '100%',
        height: 2,
        backgroundImage: 'linear-gradient(90deg, rgba(217, 38, 56, 0.85) 0%, rgba(244, 208, 63, 0.65) 60%, rgba(255, 255, 255, 0.08) 100%)',
      },
    }),

    // Address box
    h(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'flex-start',
          gap: isStory ? 18 : 14,
          backgroundColor: 'rgba(255, 255, 255, 0.055)',
          border: '1px solid rgba(255, 255, 255, 0.12)',
          borderRadius: isStory ? 22 : 18,
          padding: isSingle ? (isStory ? '26px 28px' : '18px 24px') : isStory ? '18px 22px' : '12px 18px',
        },
      },
      h('div', { style: { display: 'flex', marginTop: 3 } }, PinIcon(isSingle ? (isStory ? 34 : 30) : isStory ? 28 : 24)),
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', flex: 1, gap: isStory ? 6 : 4 } },
        h(
          'div',
          {
            style: {
              display: 'flex',
              fontSize: isSingle ? (isStory ? 18 : 16) : 14,
              fontWeight: 800,
              color: '#f4d03f',
              letterSpacing: '2px',
            },
          },
          'ADRES'
        ),
        h(
          'div',
          {
            style: {
              display: 'flex',
              fontSize: isSingle ? (isStory ? 32 : 25) : isStory ? 23 : 19,
              fontWeight: 600,
              color: '#f2f7fd',
              lineHeight: 1.32,
            },
          },
          p.address
        )
      )
    ),

    // Phone CTA pill
    h(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: isStory ? 18 : 14,
          backgroundImage: 'linear-gradient(135deg, #d92638 0%, #a91928 100%)',
          border: '1.5px solid rgba(255, 168, 176, 0.5)',
          borderRadius: isStory ? 22 : 18,
          padding: isSingle ? (isStory ? '24px 30px' : '18px 26px') : isStory ? '16px 24px' : '12px 20px',
          boxShadow: '0 10px 28px rgba(217, 38, 56, 0.35)',
        },
      },
      PhoneIcon(isSingle ? (isStory ? 36 : 30) : isStory ? 28 : 24),
      h(
        'div',
        {
          style: {
            display: 'flex',
            fontSize: isSingle ? (isStory ? 44 : 36) : isStory ? 30 : 25,
            fontWeight: 800,
            color: '#ffffff',
            letterSpacing: '1.2px',
          },
        },
        p.phone
      )
    )
  );
}

export async function renderPharmacyCardBuffer(data, type = 'post') {
  const isStory = type === 'story';
  const width = 1080;
  const height = isStory ? 1920 : 1080;
  const assets = await loadAssets();

  const list = data.pharmacies.slice(0, 2);
  const isSingle = list.length === 1;
  const padTop = isStory ? 150 : 38;
  const padBottom = isStory ? 160 : 32;

  const element = h(
    'div',
    {
      style: {
        position: 'relative',
        width,
        height,
        display: 'flex',
        flexDirection: 'column',
        backgroundImage: 'linear-gradient(160deg, #09182b 0%, #161d34 50%, #2a1826 100%)',
        color: '#ffffff',
        fontFamily: 'PlusJakarta',
        overflow: 'hidden',
      },
    },
    h('img', {
      src: assets.bgUri,
      width,
      height: isStory ? 720 : 460,
      style: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        width,
        height: isStory ? 720 : 460,
        objectFit: 'cover',
        opacity: 0.30,
      },
    }),
    h('div', {
      style: {
        position: 'absolute',
        top: 0,
        left: 0,
        width,
        height,
        backgroundImage:
          'linear-gradient(180deg, rgba(9, 24, 43, 0.72) 0%, rgba(14, 22, 40, 0.56) 50%, rgba(9, 20, 36, 0.90) 100%), radial-gradient(circle at 80% 14%, rgba(217, 38, 56, 0.28) 0%, rgba(9, 24, 43, 0) 58%)',
      },
    }),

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
          padding: `${padTop}px ${isStory ? 58 : 52}px ${padBottom}px ${isStory ? 58 : 52}px`,
        },
      },

      // 1. HEADER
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
            width: isStory ? 86 : 72,
            height: isStory ? 86 : 72,
            style: { borderRadius: 43, border: '3px solid #f4d03f', marginRight: 16 },
          }),
          h(
            'div',
            { style: { display: 'flex', flexDirection: 'column' } },
            h(
              'div',
              { style: { fontSize: isStory ? 31 : 27, fontWeight: 800, color: '#f7df9d', letterSpacing: '0.5px' } },
              "UZUNKÖPRÜ'DE YAŞAM"
            ),
            h(
              'div',
              { style: { fontSize: isStory ? 21 : 19, fontWeight: 600, color: '#cbd9eb', marginTop: 2 } },
              'Günlük Nöbetçi Eczane Bilgilendirmesi'
            )
          )
        ),
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              backgroundColor: 'rgba(217, 38, 56, 0.24)',
              border: '1.5px solid #ff6b78',
              borderRadius: 999,
              padding: isStory ? '11px 24px' : '9px 20px',
              fontSize: isStory ? 21 : 19,
              fontWeight: 800,
              color: '#ffe5e8',
            },
          },
          data.dateShort
        )
      ),

      // 2 & 3. CENTERED SHIFT BANNER + PHARMACY HERO CARD(S)
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            width: '100%',
            gap: isStory ? 30 : isSingle ? 18 : 12,
          },
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              width: '100%',
              backgroundColor: 'rgba(244, 208, 63, 0.14)',
              border: '1.5px solid rgba(244, 208, 63, 0.44)',
              borderRadius: isStory ? 20 : 16,
              padding: isStory ? '16px 26px' : '11px 22px',
              fontSize: isStory ? 23 : 20,
              fontWeight: 700,
              color: '#fff2cc',
              textAlign: 'center',
            },
          },
          data.period
        ),
        ...list.map((p) => PharmacyCardBox(p, isSingle, isStory))
      ),

      // 4. REMINDER + FOLLOW FOOTER
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', width: '100%', gap: isStory ? 18 : 12 } },
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'rgba(255, 255, 255, 0.06)',
              border: '1px solid rgba(255, 255, 255, 0.14)',
              borderRadius: isStory ? 18 : 15,
              padding: isStory ? '15px 24px' : '11px 20px',
              fontSize: isStory ? 20 : 18,
              fontWeight: 600,
              color: '#dce8f6',
              textAlign: 'center',
            },
          },
          'Gitmeden önce telefonla teyit etmeniz önerilir  •  Acil Sağlık: 112'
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
            },
          },
          h(
            'div',
            { style: { display: 'flex', fontSize: isStory ? 20 : 18, fontWeight: 700, color: '#f5d787' } },
            'Her sabah güncel nöbetçi eczane ve şehir bilgileri için takip edin!'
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
                letterSpacing: '1.1px',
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

  const imageResponse = new ImageResponse(element, { width, height, fonts: assets.fonts });
  return Buffer.from(await imageResponse.arrayBuffer());
}
