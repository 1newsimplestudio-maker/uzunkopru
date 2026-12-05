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

const ACCENTS = {
  red: { bar: '#c9252d', sub: '#c4282e', tagBg: 'rgba(201, 37, 45, 0.11)', tagText: '#b81f27' },
  navy: { bar: '#14385c', sub: '#1e4e7c', tagBg: 'rgba(20, 56, 92, 0.11)', tagText: '#14385c' },
  gold: { bar: '#c48a22', sub: '#9e6b12', tagBg: 'rgba(196, 138, 34, 0.14)', tagText: '#8f5f0e' },
  green: { bar: '#168a46', sub: '#12733a', tagBg: 'rgba(22, 138, 70, 0.12)', tagText: '#0f6a34' },
};

function computeTitleSize(text, isStory) {
  const len = text.length;
  const base = isStory ? 6 : 0;
  if (len <= 32) return 86 + base;
  if (len <= 52) return 76 + base;
  if (len <= 78) return 66 + base;
  if (len <= 110) return 58 + base;
  return 50 + base;
}

function computeSubtitleSize(text, isStory) {
  const len = text.length;
  const base = isStory ? 4 : 0;
  if (len <= 42) return 44 + base;
  if (len <= 85) return 37 + base;
  if (len <= 140) return 32 + base;
  return 28 + base;
}

export async function renderNewsCardBuffer({ title, subtitle, tag, accent = 'red', type = 'post' }) {
  const assets = await loadAssets();
  const isStory = type === 'story';
  const width = 1080;
  const height = isStory ? 1920 : 1350;

  const palette = ACCENTS[accent] || ACCENTS.red;
  const cleanTitle = (title || 'Uzunköprü Gündem').trim().slice(0, 180);
  const cleanSub = (subtitle || '').trim().slice(0, 260);
  const cleanTag = (tag || '').trim().slice(0, 40).toLocaleUpperCase('tr-TR');

  const titleLines = cleanTitle.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const subLines = cleanSub ? cleanSub.split(/\r?\n/).filter((l) => l.trim().length > 0) : [];

  const titleSize = computeTitleSize(cleanTitle, isStory);
  const subSize = computeSubtitleSize(cleanSub, isStory);
  const logoSize = isStory ? 390 : 356;

  const element = h(
    'div',
    {
      style: {
        position: 'relative',
        width,
        height,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundImage: 'linear-gradient(180deg, #ffffff 0%, #f7fafc 46%, #edf3f8 100%)',
        fontFamily: 'PlusJakarta',
        overflow: 'hidden',
      },
    },
    // Subtle pale misty Uzunköprü stone bridge watermark across middle-lower canvas
    h('img', {
      src: assets.wmUri,
      width: 1080,
      height: 608,
      style: {
        position: 'absolute',
        top: isStory ? 740 : 410,
        left: 0,
        width: 1080,
        height: 608,
        objectFit: 'cover',
        opacity: 0.92,
      },
    }),

    // Main centered vertical composition matching the clean reference layout
    h(
      'div',
      {
        style: {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: '100%',
          height: '100%',
          padding: isStory ? '260px 84px 230px 84px' : '155px 84px 108px 84px',
        },
      },

      // TOP + MIDDLE: Accent Bar, Optional Tag, Headline, Subtitle
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            width: '100%',
            flex: 1,
          },
        },
        // Bold rounded red/accent bar (or tag pill + bar)
        cleanTag
          ? h(
              'div',
              {
                style: {
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: palette.tagBg,
                  border: `2px solid ${palette.bar}`,
                  borderRadius: 999,
                  padding: '10px 30px',
                  fontSize: 22,
                  fontWeight: 800,
                  letterSpacing: '2.4px',
                  color: palette.tagText,
                  marginBottom: 34,
                },
              },
              cleanTag
            )
          : h('div', {
              style: {
                display: 'flex',
                width: 214,
                height: 18,
                borderRadius: 999,
                backgroundColor: palette.bar,
                marginBottom: 42,
              },
            }),

        // Bold Deep Navy Headline
        h(
          'div',
          {
            style: {
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              width: '100%',
              gap: 6,
            },
          },
          ...titleLines.map((line) =>
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  justifyContent: 'center',
                  textAlign: 'center',
                  fontSize: titleSize,
                  fontWeight: 800,
                  lineHeight: 1.14,
                  letterSpacing: '-0.8px',
                  color: '#0d1b36',
                  maxWidth: 920,
                },
              },
              line
            )
          )
        ),

        // Crimson Red (or Accent) Subtitle
        subLines.length > 0
          ? h(
              'div',
              {
                style: {
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '100%',
                  marginTop: 34,
                  gap: 6,
                },
              },
              ...subLines.map((line) =>
                h(
                  'div',
                  {
                    style: {
                      display: 'flex',
                      justifyContent: 'center',
                      textAlign: 'center',
                      fontSize: subSize,
                      fontWeight: 700,
                      lineHeight: 1.3,
                      color: palette.sub,
                      maxWidth: 880,
                    },
                  },
                  line
                )
              )
            )
          : null
      ),

      // BOTTOM: Iconic Circular Uzunköprü'de Yaşam Medallion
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
            border: '5px solid #10253f',
            boxShadow: '0 18px 42px rgba(13, 27, 54, 0.22)',
            backgroundColor: '#0e243d',
            marginTop: 36,
          },
        },
        h('img', {
          src: assets.logoUri,
          width: logoSize,
          height: logoSize,
          style: { objectFit: 'cover' },
        })
      )
    )
  );

  const imageResponse = new ImageResponse(element, { width, height, fonts: assets.fonts });
  return Buffer.from(await imageResponse.arrayBuffer());
}
