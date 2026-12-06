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

function PharmacyESign(size = 86) {
  const s = String(size);
  return h(
    'div',
    {
      style: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.25),
        backgroundImage: 'linear-gradient(145deg, #ef233c 0%, #c81d32 100%)',
        boxShadow: '0 10px 24px rgba(225, 29, 72, 0.26)',
        border: '3px solid #ffffff',
      },
    },
    h(
      'svg',
      { width: s, height: s, viewBox: '0 0 80 80', fill: 'none' },
      h('rect', {
        x: '7',
        y: '7',
        width: '66',
        height: '66',
        rx: '15',
        stroke: 'rgba(255,255,255,0.45)',
        strokeWidth: '2.5',
      }),
      h('path', {
        d: 'M25 20H56V30H36V35.5H52.5V45H36V50.5H56V60.5H25V20Z',
        fill: '#ffffff',
      })
    )
  );
}

function PinIcon(size = 28) {
  const s = String(size);
  return h(
    'svg',
    { width: s, height: s, viewBox: '0 0 24 24', fill: 'none' },
    h('path', {
      d: 'M12 2C8.13 2 5 5.13 5 9C5 14.25 12 22 12 22C12 22 19 14.25 19 9C19 5.13 15.87 2 12 2Z',
      stroke: '#e11d48',
      strokeWidth: '2.2',
      fill: 'rgba(225, 29, 72, 0.12)',
    }),
    h('circle', { cx: '12', cy: '9', r: '2.6', fill: '#e11d48' })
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
        backgroundColor: 'rgba(255, 255, 255, 0.96)',
        border: '2px solid #dde8f3',
        borderRadius: isStory ? 34 : 28,
        padding: isSingle ? (isStory ? '50px 46px' : '30px 38px') : isStory ? '28px 34px' : '18px 26px',
        gap: isSingle ? (isStory ? 32 : 20) : isStory ? 16 : 10,
        boxShadow: '0 22px 50px rgba(15, 41, 74, 0.09)',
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
              fontSize: isSingle ? (isStory ? 20 : 17) : isStory ? 17 : 15,
              fontWeight: 800,
              color: '#e11d48',
              letterSpacing: '2.2px',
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
              color: '#0b1f38',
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
        backgroundImage: 'linear-gradient(90deg, #e11d48 0%, #fb7185 38%, #e2ecf5 100%)',
      },
    }),

    // Address box
    h(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          gap: isStory ? 18 : 16,
          backgroundColor: '#f4f8fc',
          border: '1.5px solid #dce7f3',
          borderRadius: isStory ? 22 : 18,
          padding: isSingle ? (isStory ? '24px 28px' : '18px 24px') : isStory ? '18px 22px' : '12px 18px',
        },
      },
      h(
        'div',
        {
          style: {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: isSingle ? (isStory ? 54 : 46) : 38,
            height: isSingle ? (isStory ? 54 : 46) : 38,
            borderRadius: 999,
            backgroundColor: '#ffe4e8',
          },
        },
        PinIcon(isSingle ? (isStory ? 30 : 26) : 22)
      ),
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', flex: 1, gap: isStory ? 5 : 3 } },
        h(
          'div',
          {
            style: {
              display: 'flex',
              fontSize: isSingle ? (isStory ? 17 : 15) : 14,
              fontWeight: 800,
              color: '#647d99',
              letterSpacing: '2px',
            },
          },
          'ADRES BİLGİSİ'
        ),
        h(
          'div',
          {
            style: {
              display: 'flex',
              fontSize: isSingle ? (isStory ? 32 : 25) : isStory ? 23 : 19,
              fontWeight: 700,
              color: '#122844',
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
          backgroundImage: 'linear-gradient(135deg, #e11d48 0%, #be123c 100%)',
          borderRadius: isStory ? 22 : 18,
          padding: isSingle ? (isStory ? '24px 30px' : '18px 26px') : isStory ? '16px 24px' : '12px 20px',
          boxShadow: '0 12px 28px rgba(225, 29, 72, 0.25)',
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
  const padTop = isStory ? 145 : 42;
  const padBottom = isStory ? 150 : 32;

  const element = h(
    'div',
    {
      style: {
        position: 'relative',
        width,
        height,
        display: 'flex',
        flexDirection: 'column',
        backgroundImage: 'linear-gradient(180deg, #ffffff 0%, #f6f9fd 52%, #eaf2fa 100%)',
        color: '#0d213a',
        fontFamily: 'PlusJakarta',
        overflow: 'hidden',
      },
    },
    // Subtle Uzunköprü stone bridge watermark across lower canvas
    h('img', {
      src: assets.wmUri,
      width: 1080,
      height: 608,
      style: {
        position: 'absolute',
        bottom: isStory ? 70 : 0,
        left: 0,
        width: 1080,
        height: 608,
        objectFit: 'cover',
        opacity: 0.78,
      },
    }),
    // Soft ambient light tint overlay
    h('div', {
      style: {
        position: 'absolute',
        top: 0,
        left: 0,
        width,
        height,
        backgroundImage:
          'radial-gradient(circle at 86% 10%, rgba(225, 29, 72, 0.08) 0%, rgba(14, 165, 233, 0.05) 42%, rgba(255, 255, 255, 0) 70%)',
      },
    }),
    // Crisp top medical-red & Uzunköprü-navy accent strip
    h('div', {
      style: {
        position: 'absolute',
        top: 0,
        left: 0,
        width: 1080,
        height: isStory ? 10 : 8,
        backgroundImage: 'linear-gradient(90deg, #e11d48 0%, #f43f5e 48%, #0f294a 100%)',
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
            width: isStory ? 86 : 74,
            height: isStory ? 86 : 74,
            style: {
              borderRadius: 43,
              border: '3px solid #0f294a',
              marginRight: 16,
              boxShadow: '0 8px 20px rgba(15, 41, 74, 0.16)',
            },
          }),
          h(
            'div',
            { style: { display: 'flex', flexDirection: 'column' } },
            h(
              'div',
              { style: { fontSize: isStory ? 31 : 27, fontWeight: 800, color: '#0d213a', letterSpacing: '0.4px' } },
              "UZUNKÖPRÜ'DE YAŞAM"
            ),
            h(
              'div',
              { style: { fontSize: isStory ? 21 : 19, fontWeight: 600, color: '#4c6684', marginTop: 2 } },
              'Günlük Nöbetçi Eczane Bilgilendirmesi'
            )
          )
        ),
        h(
          'div',
          {
            style: {
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              backgroundColor: '#fff1f3',
              border: '1.5px solid #fecdd3',
              borderRadius: 999,
              padding: isStory ? '11px 24px' : '9px 20px',
              fontSize: isStory ? 21 : 19,
              fontWeight: 800,
              color: '#be123c',
            },
          },
          h('div', {
            style: {
              width: 10,
              height: 10,
              borderRadius: 5,
              backgroundColor: '#e11d48',
            },
          }),
          h('div', { style: { display: 'flex' } }, data.dateShort)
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
            gap: isStory ? 28 : isSingle ? 18 : 12,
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
              gap: 10,
              width: '100%',
              backgroundColor: 'rgba(255, 255, 255, 0.92)',
              border: '1.5px solid #d7e4f2',
              borderRadius: isStory ? 20 : 16,
              padding: isStory ? '16px 26px' : '11px 22px',
              fontSize: isStory ? 22 : 19,
              fontWeight: 700,
              color: '#1b3656',
              textAlign: 'center',
              boxShadow: '0 6px 18px rgba(15, 41, 74, 0.04)',
            },
          },
          h('div', {
            style: {
              width: 10,
              height: 10,
              borderRadius: 5,
              backgroundColor: '#0ea5e9',
            },
          }),
          h('div', { style: { display: 'flex' } }, data.period)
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
              backgroundColor: 'rgba(255, 255, 255, 0.90)',
              border: '1.5px solid #d8e5f2',
              borderRadius: isStory ? 18 : 15,
              padding: isStory ? '15px 24px' : '11px 20px',
              fontSize: isStory ? 20 : 18,
              fontWeight: 700,
              color: '#2c4666',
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
            { style: { display: 'flex', fontSize: isStory ? 20 : 18, fontWeight: 800, color: '#0f294a' } },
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
        )
      )
    )
  );

  const imageResponse = new ImageResponse(element, { width, height, fonts: assets.fonts });
  return Buffer.from(await imageResponse.arrayBuffer());
}
