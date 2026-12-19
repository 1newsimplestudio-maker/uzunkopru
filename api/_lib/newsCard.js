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
  red: { badge: '#d62839', bar: '#d62839' },
  navy: { badge: '#1d4ed8', bar: '#1d4ed8' },
  gold: { badge: '#b45309', bar: '#d97706' },
  green: { badge: '#15803d', bar: '#15803d' },
};

function computeTitleSize(text, isStory) {
  const len = text.length;
  if (isStory) {
    if (len <= 34) return 72;
    if (len <= 58) return 64;
    if (len <= 85) return 56;
    if (len <= 120) return 48;
    return 42;
  }
  if (len <= 34) return 58;
  if (len <= 58) return 52;
  if (len <= 85) return 46;
  if (len <= 120) return 40;
  return 35;
}

function computeSubtitleSize(text, isStory) {
  const len = text.length;
  if (isStory) {
    if (len <= 55) return 36;
    if (len <= 115) return 32;
    if (len <= 170) return 28;
    return 25;
  }
  if (len <= 55) return 28;
  if (len <= 115) return 25;
  if (len <= 170) return 22;
  return 20;
}

function buildSapphireEditorialFrame({ assets, isStory, tagText, badgeBg, subHeader, centerContent, footerQuote }) {
  const width = 1080;
  const height = isStory ? 1920 : 1080;
  const padX = 64;
  const padTop = isStory ? 84 : 44;
  const padBottom = isStory ? 64 : 40;
  const logoSize = isStory ? 176 : 140;
  const botH = isStory ? 680 : 390;
  const gold = '#f5c862';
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
        backgroundColor: '#10304f',
        backgroundImage: 'linear-gradient(180deg, #123456 0%, #0f2d4c 55%, #0d2642 100%)',
        color: '#ffffff',
        fontFamily: 'PlusJakarta',
        overflow: 'hidden',
      },
    },
    h('div', { style: { position: 'absolute', top: 0, left: 0, width, height: 8, backgroundColor: topStripe } }),
    h(
      'div',
      { style: { position: 'absolute', bottom: 0, left: 0, width, height: botH, display: 'flex', overflow: 'hidden' } },
      h('img', { src: assets.bgUri, width, height: botH, style: { width, height: botH, objectFit: 'cover', opacity: 0.72 } }),
      h('div', {
        style: {
          position: 'absolute',
          top: 0,
          left: 0,
          width,
          height: botH,
          backgroundImage: 'linear-gradient(180deg, #0f2d4c 0%, rgba(15, 45, 76, 0.82) 38%, rgba(11, 32, 56, 0.56) 100%)',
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
        { style: { display: 'flex', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', width: '100%' } },
        h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', maxWidth: width - padX * 2 - logoSize - 24 } },
          h(
            'div',
            { style: { display: 'flex', fontSize: isStory ? 21 : 18, fontWeight: 800, letterSpacing: '1.8px', color: gold, marginTop: 8 } },
            "UZUNKÖPRÜ'DE YAŞAM  •  HABER BÜLTENİ"
          ),
          h(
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
          ),
          h(
            'div',
            { style: { display: 'flex', fontSize: isStory ? 22 : 18, fontWeight: 500, color: '#c8def4', marginTop: isStory ? 14 : 11 } },
            subHeader
          )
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
              border: '3px solid #f0b848',
              backgroundColor: '#0e243d',
            },
          },
          h('img', { src: assets.logoUri, width: logoSize, height: logoSize, style: { width: logoSize, height: logoSize, objectFit: 'cover' } })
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
            borderTop: '1.5px solid rgba(245, 200, 98, 0.38)',
            paddingTop: isStory ? 28 : 18,
            gap: isStory ? 24 : 14,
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
              fontSize: isStory ? 32 : 23,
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
              fontSize: isStory ? 21 : 17,
              fontWeight: 700,
              color: '#ffffff',
              textAlign: 'center',
            },
          },
          "Uzunköprü'de Yaşam  •  Bölge Haber Bülteni"
        )
      )
    )
  );
}

export async function renderNewsCardBuffer({ title, subtitle, tag, accent = 'red', type = 'post' }) {
  const assets = await loadAssets();
  const isStory = type === 'story';
  const width = 1080;
  const height = isStory ? 1920 : 1080;

  const palette = ACCENTS[accent] || ACCENTS.red;
  const cleanTitle = (title || 'Uzunköprü Gündem').trim().slice(0, 180);
  const cleanSub = (subtitle || '').trim().slice(0, 260);
  const cleanTag = (tag || 'GÜNDEM').trim().slice(0, 32).toLocaleUpperCase('tr-TR');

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
        width: '100%',
        backgroundColor: '#fbf3e4',
        backgroundImage: 'linear-gradient(180deg, #fffbf2 0%, #f5ebd6 100%)',
        border: '2.5px solid rgba(240, 184, 72, 0.85)',
        borderRadius: 22,
        boxShadow: '4px 10px 28px rgba(6, 18, 32, 0.35)',
        padding: isStory ? '64px 54px' : '44px 48px',
      },
    },
    h('div', { style: { display: 'flex', width: isStory ? 92 : 82, height: 6, backgroundColor: palette.bar, marginBottom: isStory ? 28 : 22 } }),
    h(
      'div',
      { style: { display: 'flex', flexDirection: 'column', width: '100%', gap: 6 } },
      ...titleLines.map((line) =>
        h(
          'div',
          { style: { display: 'flex', fontSize: titleSize, fontWeight: 800, lineHeight: 1.15, letterSpacing: '-0.6px', color: '#0f2a46' } },
          line
        )
      )
    ),
    subLines.length > 0
      ? h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', width: '100%', marginTop: isStory ? 34 : 22, gap: 6 } },
          ...subLines.map((line) =>
            h('div', { style: { display: 'flex', fontSize: subSize, fontWeight: 500, lineHeight: 1.38, color: '#2d445c' } }, line)
          )
        )
      : null
  );

  const element = buildSapphireEditorialFrame({
    assets,
    isStory,
    tagText: cleanTag,
    badgeBg: palette.badge,
    subHeader: 'Edirne ve Uzunköprü Gündeminden Öne Çıkanlar',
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

  const imageResponse = new ImageResponse(element, { width: 1080, height: 1080, fonts: assets.fonts });
  return Buffer.from(await imageResponse.arrayBuffer());
}
