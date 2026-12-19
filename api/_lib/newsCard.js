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
  const [f500, f700, f800, fPlay, logoBuf, bgBuf] = await Promise.all([
    fs.readFile(path.join(base, 'fonts', 'PlusJakartaSans-500.ttf')),
    fs.readFile(path.join(base, 'fonts', 'PlusJakartaSans-700.ttf')),
    fs.readFile(path.join(base, 'fonts', 'PlusJakartaSans-800.ttf')),
    fs.readFile(path.join(base, 'fonts', 'PlayfairDisplay-Italic.woff')),
    fs.readFile(path.join(base, 'img', 'logo-hd.jpg')),
    fs.readFile(path.join(base, 'img', 'bridge-bg.jpg')),
  ]);

  cachedAssets = {
    fonts: [
      { name: 'PlusJakarta', data: toArrayBuffer(f500), weight: 500, style: 'normal' },
      { name: 'PlusJakarta', data: toArrayBuffer(f700), weight: 700, style: 'normal' },
      { name: 'PlusJakarta', data: toArrayBuffer(f800), weight: 800, style: 'normal' },
      { name: 'PlayfairItalic', data: toArrayBuffer(fPlay), weight: 400, style: 'italic' },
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

const ACCENTS = {
  red: { badge: '#d62839', bar: '#f87171' },
  navy: { badge: '#1d4ed8', bar: '#60a5fa' },
  gold: { badge: '#b45309', bar: '#f5c862' },
  green: { badge: '#15803d', bar: '#4ade80' },
};

function computeTitleSize(text, isStory) {
  const len = text.length;
  if (isStory) {
    if (len <= 34) return 76;
    if (len <= 56) return 68;
    if (len <= 85) return 58;
    if (len <= 120) return 50;
    return 44;
  }
  if (len <= 34) return 62;
  if (len <= 56) return 55;
  if (len <= 85) return 48;
  if (len <= 120) return 42;
  return 38;
}

function computeSubtitleSize(text, isStory) {
  const len = text.length;
  if (isStory) {
    if (len <= 80) return 42;
    if (len <= 160) return 38;
    if (len <= 240) return 34;
    return 30;
  }
  if (len <= 80) return 36;
  if (len <= 160) return 33;
  if (len <= 240) return 30;
  return 27;
}

function buildSapphireEditorialFrame({ assets, isStory, tagText = '', badgeBg = '#b45309', subHeader = '', centerContent, footerQuote }) {
  const width = isStory ? 1080 : 1350;
  const height = isStory ? 1920 : 1080;
  const padX = 64;
  const padTop = isStory ? 76 : 42;
  const padBottom = isStory ? 60 : 38;
  const logoSize = isStory ? 240 : 210;
  const botH = isStory ? 700 : 420;
  const gold = '#f8d478';
  const topStripe = '#f0b848';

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
        backgroundColor: '#0b2d4b',
        backgroundImage: 'linear-gradient(180deg, #0b2d4b 0%, #09253f 56%, #071d32 100%)',
        color: '#ffffff',
        fontFamily: 'PlusJakarta',
        overflow: 'hidden',
      },
    },
    h('div', { style: { position: 'absolute', top: 0, left: 0, width, height: 8, backgroundColor: topStripe } }),
    h(
      'div',
      { style: { position: 'absolute', bottom: 0, left: 0, width, height: botH, display: 'flex', overflow: 'hidden' } },
      h('img', { src: assets.bgUri, width, height: botH, style: { width, height: botH, objectFit: 'cover', opacity: 0.65 } }),
      h('div', {
        style: {
          position: 'absolute',
          top: 0,
          left: 0,
          width,
          height: botH,
          backgroundImage: 'linear-gradient(180deg, #09253f 0%, rgba(9, 37, 63, 0.86) 35%, rgba(6, 20, 36, 0.72) 72%, rgba(5, 15, 28, 0.92) 100%)',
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
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: '100%' } },
        h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', maxWidth: width - padX * 2 - logoSize - 24 } },
          h(
            'div',
            { style: { display: 'flex', fontSize: isStory ? 38 : 34, fontWeight: 800, letterSpacing: '1.8px', color: gold } },
            "UZUNKÖPRÜ'DE YAŞAM"
          ),
          h(
            'div',
            { style: { display: 'flex', fontSize: isStory ? 25 : 22, fontWeight: 700, letterSpacing: '3.2px', color: '#d7e6f6', marginTop: 4 } },
            'HABER BÜLTENİ'
          ),
          h('div', { style: { display: 'flex', width: 112, height: 5, backgroundColor: topStripe, borderRadius: 3, marginTop: isStory ? 16 : 13 } }),
          tagText
            ? h(
                'div',
                {
                  style: {
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: badgeBg,
                    borderRadius: 8,
                    padding: isStory ? '9px 24px' : '7px 20px',
                    fontSize: isStory ? 20 : 17,
                    fontWeight: 800,
                    letterSpacing: '1.6px',
                    color: '#ffffff',
                    marginTop: isStory ? 18 : 14,
                  },
                },
                tagText
              )
            : null,
          subHeader
            ? h(
                'div',
                { style: { display: 'flex', fontSize: isStory ? 22 : 18, fontWeight: 500, color: '#c8def4', marginTop: isStory ? 14 : 11 } },
                subHeader
              )
            : null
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
              backgroundColor: '#0b2d4b',
            },
          },
          h('img', { src: assets.logoUri, width: logoSize, height: logoSize, style: { width: logoSize, height: logoSize, objectFit: 'contain' } })
        )
      ),
      centerContent,
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            width: '100%',
            borderTop: '2px solid rgba(248, 212, 120, 0.52)',
            paddingTop: isStory ? 28 : 20,
            gap: isStory ? 18 : 11,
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
              fontWeight: 400,
              color: gold,
              lineHeight: 1.35,
              textAlign: 'center',
            },
          },
          footerQuote
        ),
        h(
          'div',
          {
            style: {
              display: 'flex',
              justifyContent: 'center',
              width: '100%',
              fontSize: isStory ? 28 : 23,
              fontWeight: 800,
              letterSpacing: '0.6px',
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

export async function renderNewsCardBuffer({ title, subtitle, accent = 'gold', type = 'post' }) {
  const assets = await loadAssets();
  const isStory = type === 'story';
  const width = isStory ? 1080 : 1350;
  const height = isStory ? 1920 : 1080;

  const palette = ACCENTS[accent] || ACCENTS.gold;
  const cleanTitle = (title || 'Uzunköprü Gündem').trim().slice(0, 140);
  const cleanSub = (subtitle || '').trim().slice(0, 360);

  const titleLines = cleanTitle.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const subLines = cleanSub ? cleanSub.split(/\r?\n/).filter((l) => l.trim().length > 0) : [];

  const titleSize = computeTitleSize(cleanTitle, isStory);
  const subSize = computeSubtitleSize(cleanSub, isStory);

  const centerContent = h(
    'div',
    {
      style: {
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        width: '100%',
        padding: isStory ? '18px 0' : '8px 0',
      },
    },
    h('div', { style: { display: 'flex', width: isStory ? 104 : 90, height: 6, backgroundColor: palette.bar, borderRadius: 3, marginBottom: isStory ? 28 : 22 } }),
    h(
      'div',
      { style: { display: 'flex', flexDirection: 'column', width: '100%', gap: 8 } },
      ...titleLines.map((line) =>
        h(
          'div',
          { style: { display: 'flex', fontSize: titleSize, fontWeight: 800, lineHeight: 1.15, letterSpacing: '-0.5px', color: '#ffffff' } },
          line
        )
      )
    ),
    subLines.length > 0
      ? h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', width: '100%', marginTop: isStory ? 36 : 26, gap: 10 } },
          ...subLines.map((line) =>
            h('div', { style: { display: 'flex', fontSize: subSize, fontWeight: 500, lineHeight: 1.46, color: '#dce9f7' } }, line)
          )
        )
      : null
  );

  const element = buildSapphireEditorialFrame({
    assets,
    isStory,
    tagText: '',
    subHeader: '',
    centerContent,
    footerQuote: 'Uzunköprü ve bölgemizden güvenilir, doğrulanmış gelişmeler.',
  });

  const imageResponse = new ImageResponse(element, { width, height, fonts: assets.fonts });
  return Buffer.from(await imageResponse.arrayBuffer());
}

export async function renderDailyDigestCardBuffer({ dateText, items = [] }) {
  const assets = await loadAssets();
  const list = items.slice(0, 5);
  const titleFontSize = list.length >= 5 ? 25 : list.length === 4 ? 27 : 30;
  const sourceFontSize = list.length >= 5 ? 17 : 19;
  const rowGap = list.length >= 5 ? 16 : 22;

  const centerContent = h(
    'div',
    {
      style: {
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        backgroundColor: '#fbf3e4',
        backgroundImage: 'linear-gradient(180deg, #fffbf2 0%, #f5ebd6 100%)',
        border: '2.5px solid rgba(240, 184, 72, 0.85)',
        borderRadius: 22,
        boxShadow: '4px 10px 28px rgba(6, 18, 32, 0.35)',
        padding: '34px 44px',
        gap: rowGap,
      },
    },
    ...list.map((entry, idx) =>
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'flex-start',
            gap: 18,
            paddingTop: idx > 0 ? rowGap - 4 : 0,
            borderTop: idx > 0 ? '1px solid rgba(15, 42, 70, 0.14)' : 'none',
          },
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              minWidth: 38,
              height: 38,
              borderRadius: 10,
              backgroundColor: '#123456',
              color: '#f5c862',
              fontSize: 20,
              fontWeight: 800,
              marginTop: 2,
            },
          },
          String(idx + 1)
        ),
        h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', flex: 1, gap: 3 } },
          h(
            'div',
            { style: { display: 'flex', fontSize: titleFontSize, fontWeight: 800, color: '#0f2a46', lineHeight: 1.2 } },
            String(entry.cardTitle || entry.title || '').replace(/\n/g, ' ').slice(0, 105)
          ),
          h(
            'div',
            { style: { display: 'flex', fontSize: sourceFontSize, fontWeight: 500, color: '#52677d' } },
            entry.source || 'Bölge Gündemi'
          )
        )
      )
    )
  );

  const element = buildSapphireEditorialFrame({
    assets,
    isStory: false,
    tagText: 'GÜNÜN ÖZETİ',
    badgeBg: '#b45309',
    subHeader: `${dateText} • Günün Öne Çıkan Başlıkları`,
    centerContent,
    footerQuote: "Uzunköprü ve Edirne'de günün tüm önemli gelişmeleri tek özette.",
  });

  const imageResponse = new ImageResponse(element, { width: 1350, height: 1080, fonts: assets.fonts });
  return Buffer.from(await imageResponse.arrayBuffer());
}
