import { ImageResponse } from '@vercel/og';
import fs from 'node:fs/promises';
import path from 'node:path';

let cachedAssets = null;
const logoCache = new Map();

function toArrayBuffer(buf) {
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}

async function loadLocalAssets() {
  if (cachedAssets) return cachedAssets;

  const base = path.join(process.cwd(), 'assets');
  const [f500, f700, f800, fItalic, logoBuf, logoWhiteBuf, bgBuf] = await Promise.all([
    fs.readFile(path.join(base, 'fonts', 'PlusJakartaSans-500.ttf')),
    fs.readFile(path.join(base, 'fonts', 'PlusJakartaSans-700.ttf')),
    fs.readFile(path.join(base, 'fonts', 'PlusJakartaSans-800.ttf')),
    fs.readFile(path.join(base, 'fonts', 'PlayfairDisplay-Italic.woff')),
    fs.readFile(path.join(base, 'img', 'logo.jpg')),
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
    brandLogoUri: `data:image/jpeg;base64,${logoBuf.toString('base64')}`,
    logoWhiteUri: `data:image/png;base64,${logoWhiteBuf.toString('base64')}`,
    bgUri: `data:image/jpeg;base64,${bgBuf.toString('base64')}`,
  };
  return cachedAssets;
}

async function loadTeamLogoDataUri(teamId) {
  if (!teamId) return null;
  const key = String(teamId);
  if (logoCache.has(key)) return logoCache.get(key);

  try {
    const filePath = path.join(process.cwd(), 'assets', 'teams', `${key}.png`);
    const buf = await fs.readFile(filePath);
    const uri = `data:image/png;base64,${buf.toString('base64')}`;
    logoCache.set(key, uri);
    return uri;
  } catch {
    return null;
  }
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

function FootballIcon(size = 22, color = '#f4d03f') {
  const s = String(size);
  return h(
    'svg',
    { width: s, height: s, viewBox: '0 0 24 24', fill: 'none' },
    h('circle', { cx: '12', cy: '12', r: '10', stroke: color, strokeWidth: '2', fill: 'rgba(255,255,255,0.08)' }),
    h('polygon', { points: '12,7 16,10 14.5,14.8 9.5,14.8 8,10', fill: color }),
    h('line', { x1: '12', y1: '2', x2: '12', y2: '7', stroke: color, strokeWidth: '1.6' }),
    h('line', { x1: '20.5', y1: '8.5', x2: '16', y2: '10', stroke: color, strokeWidth: '1.6' }),
    h('line', { x1: '3.5', y1: '8.5', x2: '8', y2: '10', stroke: color, strokeWidth: '1.6' }),
    h('line', { x1: '17.5', y1: '19.5', x2: '14.5', y2: '14.8', stroke: color, strokeWidth: '1.6' }),
    h('line', { x1: '6.5', y1: '19.5', x2: '9.5', y2: '14.8', stroke: color, strokeWidth: '1.6' })
  );
}

function ShieldFallback(size = 80) {
  const s = String(size);
  return h(
    'svg',
    { width: s, height: s, viewBox: '0 0 64 64', fill: 'none' },
    h('path', {
      d: 'M32 6L52 14V31C52 44.5 43.2 54.6 32 58C20.8 54.6 12 44.5 12 31V14L32 6Z',
      fill: '#183a5e',
      stroke: '#f0ca75',
      strokeWidth: '3',
    })
  );
}

function FollowFooter(subtitleText, compact = false) {
  return h(
    'div',
    {
      style: {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: compact ? 4 : 6,
        paddingTop: compact ? 2 : 6,
      },
    },
    h(
      'div',
      { style: { display: 'flex', fontSize: compact ? 18 : 20, fontWeight: 700, color: '#f5d787' } },
      subtitleText
    ),
    h(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          fontSize: compact ? 15 : 17,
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
            width: compact ? 22 : 24,
            height: compact ? 22 : 24,
            borderRadius: 12,
            backgroundColor: '#1877f2',
            color: '#ffffff',
            fontSize: compact ? 14 : 16,
            fontWeight: 800,
          },
        },
        'f'
      ),
      h('div', { style: { display: 'flex' } }, "Uzunköprü'de Yaşam  •  Beğen & Takip Et")
    )
  );
}

function TeamCrestMedallion(logoUri, size = 148, highlight = false, pad = 30) {
  const box = size + pad;
  return h(
    'div',
    {
      style: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: box,
        height: box,
        borderRadius: Math.round(box / 2),
        backgroundColor: 'rgba(255, 255, 255, 0.94)',
        border: highlight ? '4px solid #f4d03f' : '3px solid rgba(255, 255, 255, 0.35)',
        boxShadow: highlight
          ? '0 10px 30px rgba(244, 208, 63, 0.35)'
          : '0 8px 24px rgba(0, 0, 0, 0.38)',
      },
    },
    logoUri
      ? h('img', {
          src: logoUri,
          width: size,
          height: size,
          style: { objectFit: 'contain' },
        })
      : ShieldFallback(Math.round(size * 0.72))
  );
}

function ScorerColumn(teamName, scorers, align = 'left', highlight = false, compact = false) {
  const isRight = align === 'right';
  const items = scorers.slice(0, compact ? 5 : 7);

  return h(
    'div',
    {
      style: {
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        alignItems: isRight ? 'flex-end' : 'flex-start',
        gap: compact ? 9 : 12,
      },
    },
    h(
      'div',
      {
        style: {
          display: 'flex',
          fontSize: compact ? 18 : 20,
          fontWeight: 800,
          color: highlight ? '#f4d03f' : '#a9c1dc',
          letterSpacing: '0.8px',
          marginBottom: 2,
        },
      },
      teamName.toUpperCase()
    ),
    ...(items.length > 0
      ? items.map((g) =>
          h(
            'div',
            {
              style: {
                display: 'flex',
                flexDirection: isRight ? 'row-reverse' : 'row',
                alignItems: 'center',
                gap: compact ? 8 : 10,
              },
            },
            FootballIcon(compact ? 20 : 22, highlight ? '#f4d03f' : '#94b8de'),
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  fontSize: compact ? 21 : 23,
                  fontWeight: 700,
                  color: '#ffffff',
                },
              },
              g.name
            ),
            g.detail
              ? h(
                  'div',
                  {
                    style: {
                      display: 'flex',
                      fontSize: compact ? 17 : 19,
                      fontWeight: 800,
                      color: '#0b1e36',
                      backgroundColor: highlight ? '#f4d03f' : '#cfe2f7',
                      borderRadius: 999,
                      padding: '2px 10px',
                    },
                  },
                  g.detail
                )
              : null
          )
        )
      : [
          h(
            'div',
            { style: { display: 'flex', fontSize: compact ? 18 : 20, fontWeight: 500, color: '#7f99b8' } },
            '—'
          ),
        ])
  );
}

export async function renderMatchCardBuffer(match, type = 'post') {
  const isStory = type === 'story';
  const width = 1080;
  const height = isStory ? 1920 : 1080;

  const [assets, homeLogoUri, awayLogoUri] = await Promise.all([
    loadLocalAssets(),
    loadTeamLogoDataUri(match.home.id),
    loadTeamLogoDataUri(match.away.id),
  ]);

  const uzIsHome = match.home.name.toLowerCase().includes('uzunköprü');
  const uzIsAway = match.away.name.toLowerCase().includes('uzunköprü');

  const outcomeCfg =
    match.outcome === 'win'
      ? {
          badge: 'GALİBİYET • 3 PUAN',
          badgeBg: 'rgba(24, 154, 78, 0.28)',
          badgeBorder: '#35d178',
          badgeColor: '#b9ffcf',
          bgGrad: 'linear-gradient(160deg, #071b24 0%, #0d2e29 48%, #16302a 100%)',
          glow: 'radial-gradient(circle at 50% 24%, rgba(244, 208, 63, 0.24) 0%, rgba(24, 154, 78, 0.16) 40%, rgba(7, 27, 36, 0) 70%)',
        }
      : match.outcome === 'draw'
      ? {
          badge: 'MAÇ SONUCU • BERABERLİK',
          badgeBg: 'rgba(240, 202, 117, 0.2)',
          badgeBorder: '#f0ca75',
          badgeColor: '#fdf2cf',
          bgGrad: 'linear-gradient(160deg, #0a1b31 0%, #132c4a 52%, #2b323b 100%)',
          glow: 'radial-gradient(circle at 50% 24%, rgba(240, 202, 117, 0.22) 0%, rgba(10, 27, 49, 0) 65%)',
        }
      : {
          badge: 'MAÇ SONUCU',
          badgeBg: 'rgba(240, 202, 117, 0.16)',
          badgeBorder: 'rgba(240, 202, 117, 0.65)',
          badgeColor: '#f7e1a0',
          bgGrad: 'linear-gradient(160deg, #09182c 0%, #112844 52%, #1d2f44 100%)',
          glow: 'radial-gradient(circle at 50% 24%, rgba(240, 202, 117, 0.18) 0%, rgba(9, 24, 44, 0) 65%)',
        };

  const padTop = isStory ? 150 : 44;
  const padBottom = isStory ? 160 : 38;
  const padX = isStory ? 58 : 52;

  const hasScorers = match.homeScorers.length > 0 || match.awayScorers.length > 0;
  const isZeroZero = match.home.score === 0 && match.away.score === 0;
  const showGoalsPanel = hasScorers || isZeroZero;

  const element = h(
    'div',
    {
      style: {
        position: 'relative',
        width,
        height,
        display: 'flex',
        flexDirection: 'column',
        backgroundImage: outcomeCfg.bgGrad,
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
        opacity: 0.28,
      },
    }),
    h('div', {
      style: {
        position: 'absolute',
        top: 0,
        left: 0,
        width,
        height,
        backgroundImage: `linear-gradient(180deg, rgba(8, 22, 38, 0.72) 0%, rgba(8, 22, 38, 0.56) 52%, rgba(8, 22, 38, 0.88) 100%), ${outcomeCfg.glow}`,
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
          padding: `${padTop}px ${padX}px ${padBottom}px ${padX}px`,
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
            src: assets.brandLogoUri,
            width: isStory ? 84 : 74,
            height: isStory ? 84 : 74,
            style: { borderRadius: 42, border: '3px solid #f4d03f', marginRight: 16 },
          }),
          h(
            'div',
            { style: { display: 'flex', flexDirection: 'column' } },
            h(
              'div',
              { style: { fontSize: isStory ? 30 : 27, fontWeight: 800, color: '#f7df9d', letterSpacing: '0.5px' } },
              "UZUNKÖPRÜ'DE YAŞAM"
            ),
            h(
              'div',
              { style: { fontSize: isStory ? 21 : 19, fontWeight: 600, color: '#c8d8ea', marginTop: 2 } },
              match.competition
            )
          )
        ),
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              backgroundColor: 'rgba(244, 208, 63, 0.14)',
              border: '1.5px solid #f4d03f',
              borderRadius: 999,
              padding: isStory ? '10px 22px' : '8px 20px',
              fontSize: isStory ? 21 : 19,
              fontWeight: 700,
              color: '#fdf3d4',
            },
          },
          match.dateShort
        )
      ),

      // 2. RESULT BADGE + MAIN SCOREBOARD
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            width: '100%',
            backgroundColor: 'rgba(9, 23, 41, 0.78)',
            border: '2px solid rgba(244, 208, 63, 0.36)',
            borderRadius: isStory ? 36 : 32,
            padding: isStory ? '52px 42px' : '28px 34px',
          },
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: outcomeCfg.badgeBg,
              border: `1.5px solid ${outcomeCfg.badgeBorder}`,
              borderRadius: 999,
              padding: isStory ? '10px 30px' : '8px 26px',
              fontSize: isStory ? 22 : 19,
              fontWeight: 800,
              letterSpacing: '2.2px',
              color: outcomeCfg.badgeColor,
              marginBottom: isStory ? 44 : 22,
            },
          },
          outcomeCfg.badge
        ),

        // Teams + Score row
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
          // Home team
          h(
            'div',
            {
              style: {
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                width: isStory ? 310 : 285,
                textAlign: 'center',
              },
            },
            TeamCrestMedallion(homeLogoUri, isStory ? 156 : 118, uzIsHome, isStory ? 30 : 24),
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  fontSize: isStory ? 30 : 27,
                  fontWeight: 800,
                  color: uzIsHome ? '#f7df87' : '#ffffff',
                  marginTop: isStory ? 22 : 16,
                  textAlign: 'center',
                  lineHeight: 1.18,
                },
              },
              match.home.name
            ),
            h(
              'div',
              { style: { display: 'flex', fontSize: isStory ? 17 : 15, fontWeight: 600, color: '#9bb3cc', marginTop: 4 } },
              'EV SAHİBİ'
            )
          ),

          // Center Score
          h(
            'div',
            {
              style: {
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                width: isStory ? 260 : 300,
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
                  gap: isStory ? 18 : 16,
                },
              },
              h(
                'div',
                {
                  style: {
                    display: 'flex',
                    fontSize: isStory ? 124 : 102,
                    fontWeight: 800,
                    lineHeight: 1,
                    color: uzIsHome ? '#f4d03f' : '#ffffff',
                  },
                },
                String(match.home.score)
              ),
              h(
                'div',
                { style: { display: 'flex', fontSize: isStory ? 72 : 62, fontWeight: 700, color: '#6b88a8' } },
                '-'
              ),
              h(
                'div',
                {
                  style: {
                    display: 'flex',
                    fontSize: isStory ? 124 : 102,
                    fontWeight: 800,
                    lineHeight: 1,
                    color: uzIsAway ? '#f4d03f' : '#ffffff',
                  },
                },
                String(match.away.score)
              )
            ),
            match.halfTime
              ? h(
                  'div',
                  {
                    style: {
                      display: 'flex',
                      marginTop: isStory ? 18 : 14,
                      backgroundColor: 'rgba(255, 255, 255, 0.08)',
                      borderRadius: 999,
                      padding: isStory ? '8px 20px' : '7px 18px',
                      fontSize: isStory ? 21 : 18,
                      fontWeight: 700,
                      color: '#d4e3f4',
                      textAlign: 'center',
                    },
                  },
                  match.halfTime
                )
              : null
          ),

          // Away team
          h(
            'div',
            {
              style: {
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                width: isStory ? 310 : 285,
                textAlign: 'center',
              },
            },
            TeamCrestMedallion(awayLogoUri, isStory ? 156 : 118, uzIsAway, isStory ? 30 : 24),
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  fontSize: isStory ? 30 : 27,
                  fontWeight: 800,
                  color: uzIsAway ? '#f7df87' : '#ffffff',
                  marginTop: isStory ? 22 : 16,
                  textAlign: 'center',
                  lineHeight: 1.18,
                },
              },
              match.away.name
            ),
            h(
              'div',
              { style: { display: 'flex', fontSize: isStory ? 17 : 15, fontWeight: 600, color: '#9bb3cc', marginTop: 4 } },
              'DEPLASMAN'
            )
          )
        )
      ),

      // 3. GOLLER PANELİ (yalnızca gol bilgisi varsa veya maç 0-0 bittiyse gösterilir)
      showGoalsPanel
        ? h(
            'div',
            {
              style: {
                display: 'flex',
                flexDirection: 'column',
                width: '100%',
                backgroundColor: 'rgba(9, 23, 41, 0.78)',
                border: '1.5px solid rgba(255, 255, 255, 0.15)',
                borderRadius: isStory ? 30 : 26,
                padding: isStory ? '36px 40px' : '22px 32px',
                minHeight: isStory ? 340 : hasScorers ? 185 : 130,
                justifyContent: hasScorers ? 'flex-start' : 'center',
              },
            },
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 10,
                  fontSize: isStory ? 21 : 19,
                  fontWeight: 800,
                  color: '#f4d03f',
                  letterSpacing: '2.4px',
                  marginBottom: hasScorers ? (isStory ? 24 : 16) : 10,
                },
              },
              FootballIcon(isStory ? 24 : 21, '#f4d03f'),
              h('div', { style: { display: 'flex' } }, 'GOLLER')
            ),
            hasScorers
              ? h(
                  'div',
                  {
                    style: {
                      display: 'flex',
                      flexDirection: 'row',
                      width: '100%',
                      gap: 24,
                    },
                  },
                  ScorerColumn(match.home.name, match.homeScorers, 'left', uzIsHome, !isStory),
                  h('div', {
                    style: {
                      width: 1.5,
                      backgroundColor: 'rgba(255, 255, 255, 0.14)',
                    },
                  }),
                  ScorerColumn(match.away.name, match.awayScorers, 'right', uzIsAway, !isStory)
                )
              : h(
                  'div',
                  {
                    style: {
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: isStory ? 25 : 22,
                      fontWeight: 600,
                      color: '#c7d8ea',
                    },
                  },
                  'Karşılaşmada gol sesi çıkmadı.'
                )
          )
        : null,

      // 4. FOOTER
      FollowFooter('Uzunköprüspor maç sonuçları ve şehir gündemi için takip edin!', !isStory)
    )
  );

  const imageResponse = new ImageResponse(element, { width, height, fonts: assets.fonts });
  return Buffer.from(await imageResponse.arrayBuffer());
}

export async function renderStandingsCardBuffer(standings, nextMatch, type = 'post') {
  const isStory = type === 'story';
  const width = 1080;
  const height = isStory ? 1920 : 1080;

  const [assets, ...logoUris] = await Promise.all([
    loadLocalAssets(),
    ...standings.rows.map((r) => loadTeamLogoDataUri(r.teamId)),
  ]);

  const logoByTeamId = new Map();
  standings.rows.forEach((r, idx) => logoByTeamId.set(r.teamId, logoUris[idx]));

  const nextHomeLogo = nextMatch ? await loadTeamLogoDataUri(nextMatch.home.id) : null;
  const nextAwayLogo = nextMatch ? await loadTeamLogoDataUri(nextMatch.away.id) : null;

  const padX = isStory ? 62 : 56;
  const padTop = isStory ? 82 : 40;
  const padBottom = isStory ? 62 : 34;

  const gold = '#f4c55e';
  const green = '#4ade80';
  const red = '#f87171';
  const muted = '#b2c6da';
  const hairline = '1px solid rgba(255, 255, 255, 0.11)';

  const botH = isStory ? 500 : 340;
  const logoSize = isStory ? 186 : 132;
  const rowCount = standings.rows.length || 11;
  const rowPy = isStory ? (rowCount <= 11 ? 15 : 10) : rowCount <= 11 ? 10 : 7;
  const crestBox = isStory ? 38 : 30;
  const crestImg = isStory ? 32 : 26;

  const uz = standings.uzunkopru;
  const uzLogoUri = uz ? logoByTeamId.get(uz.teamId) : null;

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
        backgroundColor: '#091817',
        backgroundImage:
          'linear-gradient(155deg, #081612 0%, #09181d 55%, #0a1626 100%)',
        color: '#ffffff',
        fontFamily: 'PlusJakarta',
        overflow: 'hidden',
      },
    },
    // Sağ üst yumuşak altın-yeşil radyal ışık
    h('div', {
      style: {
        position: 'absolute',
        top: 0,
        left: 0,
        width,
        height,
        backgroundImage:
          'radial-gradient(circle at 84% 10%, rgba(244, 197, 94, 0.15) 0%, rgba(34, 197, 94, 0.08) 32%, rgba(9, 24, 23, 0) 64%)',
      },
    }),

    // Alt kısımda yumuşak geçişli Uzunköprü Taş Köprü silueti
    h(
      'div',
      {
        style: {
          position: 'absolute',
          bottom: 0,
          left: 0,
          width,
          height: botH,
          overflow: 'hidden',
          display: 'flex',
        },
      },
      h('img', {
        src: assets.bgUri,
        width,
        height: botH,
        style: { width, height: botH, objectFit: 'cover', opacity: 0.28 },
      }),
      h('div', {
        style: {
          position: 'absolute',
          top: 0,
          left: 0,
          width,
          height: botH,
          backgroundImage:
            'linear-gradient(180deg, #09181d 0%, rgba(9, 24, 29, 0.86) 38%, rgba(8, 18, 24, 0.72) 100%)',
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
      // 1. ÜST BAŞLIK + BEYAZ LOGO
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
          { style: { display: 'flex', flexDirection: 'column' } },
          h(
            'div',
            {
              style: {
                display: 'flex',
                fontSize: isStory ? 22 : 17,
                fontWeight: 800,
                letterSpacing: '2px',
                color: gold,
              },
            },
            'UZUNKÖPRÜSPOR  •  HAFTALIK BÜLTEN'
          ),
          h(
            'div',
            {
              style: {
                display: 'flex',
                fontSize: isStory ? 56 : 42,
                fontWeight: 800,
                color: '#ffffff',
                lineHeight: 1.05,
                marginTop: isStory ? 8 : 4,
                letterSpacing: '-0.6px',
              },
            },
            'PUAN DURUMU'
          ),
          h(
            'div',
            {
              style: {
                display: 'flex',
                fontSize: isStory ? 24 : 19,
                fontWeight: 500,
                color: muted,
                marginTop: isStory ? 8 : 4,
              },
            },
            `${standings.competition}  •  ${standings.dateShort}`
          ),
          h('div', {
            style: {
              display: 'flex',
              width: 84,
              height: 3,
              backgroundColor: gold,
              marginTop: isStory ? 18 : 12,
            },
          })
        ),
        h('img', {
          src: assets.logoWhiteUri,
          width: logoSize,
          height: logoSize,
          style: { width: logoSize, height: logoSize, marginTop: -8 },
        })
      ),

      // STORY ÖZEL: UZUNKÖPRÜSPOR ÖZET BANDI
      isStory && uz
        ? h(
            'div',
            {
              style: {
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                width: '100%',
                backgroundColor: 'rgba(13, 34, 28, 0.72)',
                borderTop: hairline,
                borderBottom: hairline,
                borderLeft: `5px solid ${gold}`,
                padding: '22px 24px',
              },
            },
            h(
              'div',
              { style: { display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 18 } },
              uzLogoUri
                ? h('img', {
                    src: uzLogoUri,
                    width: 72,
                    height: 72,
                    style: { width: 72, height: 72, objectFit: 'contain' },
                  })
                : ShieldFallback(64),
              h(
                'div',
                { style: { display: 'flex', flexDirection: 'column', gap: 4 } },
                h(
                  'div',
                  { style: { display: 'flex', fontSize: 28, fontWeight: 800, color: gold } },
                  'Uzunköprüspor'
                ),
                h(
                  'div',
                  { style: { display: 'flex', fontSize: 20, fontWeight: 500, color: muted } },
                  `${uz.played} Maç  •  ${uz.won}G ${uz.drawn}B ${uz.lost}M  •  AV: ${uz.gd > 0 ? `+${uz.gd}` : uz.gd}`
                )
              )
            ),
            h(
              'div',
              { style: { display: 'flex', fontSize: 34, fontWeight: 800, color: '#ffffff' } },
              `${uz.rank}. Sıra  •  ${uz.points} Puan`
            )
          )
        : null,

      // 2. EDİTORYAL YAYIN TABLOSU (Dış kutu yok, ince çizgiler)
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', width: '100%' } },
        // Başlık satırı
        h(
          'div',
          {
            style: {
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              padding: isStory ? '12px 12px' : '9px 10px',
              borderTop: hairline,
              borderBottom: '1.5px solid rgba(244, 197, 94, 0.42)',
              fontSize: isStory ? 18 : 15,
              fontWeight: 800,
              color: gold,
              letterSpacing: '1px',
            },
          },
          h('div', { style: { display: 'flex', width: 46, justifyContent: 'center' } }, '#'),
          h('div', { style: { display: 'flex', flex: 1, paddingLeft: 10 } }, 'TAKIM'),
          h('div', { style: { display: 'flex', width: 54, justifyContent: 'center' } }, 'O'),
          h('div', { style: { display: 'flex', width: 54, justifyContent: 'center' } }, 'G'),
          h('div', { style: { display: 'flex', width: 54, justifyContent: 'center' } }, 'B'),
          h('div', { style: { display: 'flex', width: 54, justifyContent: 'center' } }, 'M'),
          h('div', { style: { display: 'flex', width: 64, justifyContent: 'center' } }, 'AV'),
          h('div', { style: { display: 'flex', width: 62, justifyContent: 'center' } }, 'P')
        ),

        // Takım satırları
        ...standings.rows.map((r, idx) => {
          const logoUri = logoByTeamId.get(r.teamId);
          const isUz = Boolean(r.isUzunkopru);
          const isLead = r.rank === 1;
          const rowBg = isUz
            ? 'linear-gradient(90deg, rgba(244, 197, 94, 0.28) 0%, rgba(22, 163, 74, 0.20) 100%)'
            : isLead
            ? 'rgba(34, 197, 94, 0.12)'
            : idx % 2 === 1
            ? 'rgba(255, 255, 255, 0.03)'
            : 'transparent';

          return h(
            'div',
            {
              style: {
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center',
                padding: `${rowPy}px ${isStory ? 12 : 10}px`,
                ...(isUz ? { backgroundImage: rowBg } : { backgroundColor: rowBg }),
                borderLeft: isUz ? `5px solid ${gold}` : isLead ? `4px solid ${green}` : '4px solid transparent',
                borderBottom: hairline,
                fontSize: isStory ? 23 : 19,
                fontWeight: isUz || isLead ? 800 : 500,
                color: isUz ? gold : '#ffffff',
              },
            },
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  width: 46,
                  justifyContent: 'center',
                  fontWeight: 800,
                  color: isUz ? gold : isLead ? green : muted,
                },
              },
              String(r.rank)
            ),
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: isStory ? 14 : 12,
                  paddingLeft: 10,
                },
              },
              h(
                'div',
                {
                  style: {
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: crestBox,
                    height: crestBox,
                  },
                },
                logoUri
                  ? h('img', {
                      src: logoUri,
                      width: crestImg,
                      height: crestImg,
                      style: { objectFit: 'contain' },
                    })
                  : ShieldFallback(isStory ? 26 : 20)
              ),
              h(
                'div',
                {
                  style: {
                    display: 'flex',
                    color: isUz ? gold : '#ffffff',
                    fontWeight: isUz || isLead ? 800 : 600,
                  },
                },
                r.teamName
              )
            ),
            h('div', { style: { display: 'flex', width: 54, justifyContent: 'center', color: muted } }, String(r.played)),
            h('div', { style: { display: 'flex', width: 54, justifyContent: 'center', color: muted } }, String(r.won)),
            h('div', { style: { display: 'flex', width: 54, justifyContent: 'center', color: muted } }, String(r.drawn)),
            h('div', { style: { display: 'flex', width: 54, justifyContent: 'center', color: muted } }, String(r.lost)),
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  width: 64,
                  justifyContent: 'center',
                  fontWeight: 800,
                  color: r.gd > 0 ? green : r.gd < 0 ? red : muted,
                },
              },
              r.gd > 0 ? `+${r.gd}` : String(r.gd)
            ),
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  width: 62,
                  justifyContent: 'center',
                  fontWeight: 800,
                  fontSize: isStory ? 25 : 21,
                  color: isUz ? gold : '#ffffff',
                },
              },
              String(r.points)
            )
          );
        })
      ),

      // 3. SIRADAKİ MAÇ ŞERİDİ
      nextMatch
        ? h(
            'div',
            {
              style: {
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                width: '100%',
                backgroundColor: 'rgba(9, 23, 35, 0.72)',
                borderTop: hairline,
                borderBottom: hairline,
                borderLeft: `4px solid ${green}`,
                padding: isStory ? '22px 24px' : '14px 20px',
              },
            },
            h(
              'div',
              { style: { display: 'flex', flexDirection: 'column', gap: 4 } },
              h(
                'div',
                {
                  style: {
                    display: 'flex',
                    fontSize: isStory ? 16 : 13,
                    fontWeight: 800,
                    color: gold,
                    letterSpacing: '1.6px',
                  },
                },
                'SIRADAKİ MAÇ'
              ),
              h(
                'div',
                { style: { display: 'flex', fontSize: isStory ? 25 : 20, fontWeight: 800, color: '#ffffff' } },
                `${nextMatch.home.name} – ${nextMatch.away.name}`
              )
            ),
            h(
              'div',
              { style: { display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 12 } },
              nextHomeLogo
                ? h('img', {
                    src: nextHomeLogo,
                    width: isStory ? 40 : 34,
                    height: isStory ? 40 : 34,
                    style: { objectFit: 'contain' },
                  })
                : null,
              h(
                'div',
                { style: { display: 'flex', fontSize: isStory ? 21 : 17, fontWeight: 800, color: gold } },
                `${nextMatch.dateShort} • ${nextMatch.kickoffTime}`
              ),
              nextAwayLogo
                ? h('img', {
                    src: nextAwayLogo,
                    width: isStory ? 40 : 34,
                    height: isStory ? 40 : 34,
                    style: { objectFit: 'contain' },
                  })
                : null
            )
          )
        : null,

      // 4. ALT BÜLTEN İMZASI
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
        "Uzunköprü'de Yaşam  •  Sarı-Yeşil Spor Bülteni"
      )
    )
  );

  const imageResponse = new ImageResponse(element, { width, height, fonts: assets.fonts });
  return Buffer.from(await imageResponse.arrayBuffer());
}

function MatchInfoPill(label, value, accent = '#f4d03f', compact = false) {
  return h(
    'div',
    {
      style: {
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(9, 23, 41, 0.80)',
        border: '1.5px solid rgba(244, 208, 63, 0.28)',
        borderRadius: compact ? 20 : 24,
        padding: compact ? '14px 18px' : '22px 20px',
        textAlign: 'center',
      },
    },
    h(
      'div',
      {
        style: {
          display: 'flex',
          fontSize: compact ? 15 : 18,
          fontWeight: 800,
          color: accent,
          letterSpacing: '2px',
          marginBottom: compact ? 4 : 8,
        },
      },
      label
    ),
    h(
      'div',
      {
        style: {
          display: 'flex',
          fontSize: compact ? 23 : 27,
          fontWeight: 800,
          color: '#ffffff',
          textAlign: 'center',
          lineHeight: 1.2,
        },
      },
      value
    )
  );
}

export async function renderUpcomingCardBuffer(match, type = 'post', opts = {}) {
  const isStory = type === 'story';
  const width = 1080;
  const height = isStory ? 1920 : 1080;

  const [assets, homeLogoUri, awayLogoUri] = await Promise.all([
    loadLocalAssets(),
    loadTeamLogoDataUri(match.home.id),
    loadTeamLogoDataUri(match.away.id),
  ]);

  const uzIsHome = Boolean(match.uzIsHome);
  const uzIsAway = !uzIsHome;
  const daysLeft = typeof opts.daysLeft === 'number' && Number.isFinite(opts.daysLeft) ? opts.daysLeft : null;

  let headline = 'MAÇ DUYURUSU';
  let dayBadge = uzIsHome ? 'EVİMİZDE MAÇ VAR' : 'DEPLASMAN';
  if (daysLeft === 1) {
    headline = 'YARIN MAÇ VAR';
    dayBadge = `${uzIsHome ? 'EVİMİZDE' : 'DEPLASMAN'}  •  SON 1 GÜN`;
  } else if (daysLeft === 3) {
    headline = 'MAÇA 3 GÜN KALDI';
    dayBadge = `${uzIsHome ? 'EVİMİZDE' : 'DEPLASMAN'}  •  3 GÜN KALDI`;
  } else if (daysLeft === 0) {
    headline = 'BUGÜN MAÇ VAR';
    dayBadge = `${uzIsHome ? 'EVİMİZDE' : 'DEPLASMAN'}  •  MAÇ GÜNÜ`;
  } else if (daysLeft !== null && daysLeft > 0) {
    headline = `MAÇA ${daysLeft} GÜN KALDI`;
    dayBadge = `${uzIsHome ? 'EVİMİZDE' : 'DEPLASMAN'}  •  ${daysLeft} GÜN KALDI`;
  }

  const subTitle = `${match.competition}  •  ${uzIsHome ? 'Evimizde Maç Var' : 'Deplasman Mücadelesi'}`;
  const supportText = uzIsHome
    ? "Tribünleri sarı-yeşile boyayıp Uzunköprüspor'umuza hep birlikte destek olalım."
    : "Sarı-yeşil sevdamız Uzunköprüspor'a deplasman mücadelesinde başarılar dileriz.";

  const padX = isStory ? 74 : 68;
  const padTop = isStory ? 94 : 52;
  const padBottom = isStory ? 66 : 38;
  const botH = isStory ? 600 : 390;
  const logoSize = isStory ? 196 : 148;
  const crestSz = isStory ? 236 : 168;

  const gold = '#f4c55e';
  const green = '#4ade80';
  const muted = '#b2c6da';
  const hairline = '1px solid rgba(255, 255, 255, 0.14)';

  const matchCols = [
    { lbl: 'MAÇ TARİHİ', val: match.dateShort, flex: 1.2 },
    { lbl: 'SAAT', val: match.kickoffTime, flex: 0.7 },
    { lbl: 'STADYUM', val: match.stadium, flex: 1.45 },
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
        backgroundColor: '#091817',
        backgroundImage: 'linear-gradient(155deg, #081612 0%, #09181d 55%, #0a1626 100%)',
        color: '#ffffff',
        fontFamily: 'PlusJakarta',
        overflow: 'hidden',
      },
    },
    // Yumuşak stadyum sarı-yeşil ışık geçişi
    h('div', {
      style: {
        position: 'absolute',
        top: 0,
        left: 0,
        width,
        height,
        backgroundImage:
          'radial-gradient(circle at 50% 38%, rgba(244, 197, 94, 0.13) 0%, rgba(34, 197, 94, 0.08) 34%, rgba(9, 24, 23, 0) 68%)',
      },
    }),

    // Altta yumuşak geçişli Uzunköprü Taş Köprü silueti
    h(
      'div',
      {
        style: {
          position: 'absolute',
          bottom: 0,
          left: 0,
          width,
          height: botH,
          overflow: 'hidden',
          display: 'flex',
        },
      },
      h('img', {
        src: assets.bgUri,
        width,
        height: botH,
        style: { width, height: botH, objectFit: 'cover', opacity: 0.30 },
      }),
      h('div', {
        style: {
          position: 'absolute',
          top: 0,
          left: 0,
          width,
          height: botH,
          backgroundImage:
            'linear-gradient(180deg, #09181d 0%, rgba(9, 24, 29, 0.85) 36%, rgba(8, 18, 24, 0.72) 100%)',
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
      // 1. ÜST BAŞLIK + BEYAZ LOGO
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
          { style: { display: 'flex', flexDirection: 'column' } },
          h(
            'div',
            {
              style: {
                display: 'flex',
                fontSize: isStory ? 23 : 18,
                fontWeight: 800,
                letterSpacing: '2px',
                color: gold,
              },
            },
            `UZUNKÖPRÜSPOR  •  ${match.week}. HAFTA`
          ),
          h(
            'div',
            {
              style: {
                display: 'flex',
                fontSize: isStory ? 60 : 46,
                fontWeight: 800,
                color: '#ffffff',
                lineHeight: 1.05,
                marginTop: isStory ? 10 : 6,
                letterSpacing: '-0.8px',
              },
            },
            headline
          ),
          h(
            'div',
            {
              style: {
                display: 'flex',
                fontSize: isStory ? 25 : 20,
                fontWeight: 500,
                color: muted,
                marginTop: isStory ? 10 : 6,
              },
            },
            subTitle
          ),
          h('div', {
            style: {
              display: 'flex',
              width: 88,
              height: 3,
              backgroundColor: gold,
              marginTop: isStory ? 20 : 14,
            },
          })
        ),
        h('img', {
          src: assets.logoWhiteUri,
          width: logoSize,
          height: logoSize,
          style: { width: logoSize, height: logoSize, marginTop: -8 },
        })
      ),

      // 2. MERKEZİ KARŞILAŞMA ALANI (Geri Sayım Etiketi + Armalar + VS)
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            width: '100%',
            gap: isStory ? 46 : 26,
          },
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'rgba(74, 222, 128, 0.14)',
              border: '1.5px solid rgba(74, 222, 128, 0.55)',
              padding: isStory ? '10px 26px' : '7px 22px',
              fontSize: isStory ? 21 : 16,
              fontWeight: 800,
              letterSpacing: '1.8px',
              color: green,
            },
          },
          dayBadge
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
          // Ev sahibi
          h(
            'div',
            {
              style: {
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                width: isStory ? 350 : 340,
                textAlign: 'center',
              },
            },
            homeLogoUri
              ? h('img', {
                  src: homeLogoUri,
                  width: crestSz,
                  height: crestSz,
                  style: { width: crestSz, height: crestSz, objectFit: 'contain' },
                })
              : ShieldFallback(crestSz),
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  fontSize: isStory ? 34 : 26,
                  fontWeight: 800,
                  color: uzIsHome ? gold : '#ffffff',
                  marginTop: isStory ? 24 : 16,
                  textAlign: 'center',
                  lineHeight: 1.15,
                },
              },
              match.home.name
            ),
            match.homeStanding
              ? h(
                  'div',
                  {
                    style: {
                      display: 'flex',
                      fontSize: isStory ? 22 : 18,
                      fontWeight: 500,
                      color: muted,
                      marginTop: isStory ? 8 : 5,
                    },
                  },
                  `${match.homeStanding.rank}. Sıra • ${match.homeStanding.points} Puan`
                )
              : null
          ),

          // VS
          h(
            'div',
            {
              style: {
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: 'PlayfairItalic',
                fontStyle: 'italic',
                fontSize: isStory ? 66 : 50,
                fontWeight: 400,
                color: gold,
                paddingBottom: isStory ? 60 : 42,
              },
            },
            'vs'
          ),

          // Deplasman
          h(
            'div',
            {
              style: {
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                width: isStory ? 350 : 340,
                textAlign: 'center',
              },
            },
            awayLogoUri
              ? h('img', {
                  src: awayLogoUri,
                  width: crestSz,
                  height: crestSz,
                  style: { width: crestSz, height: crestSz, objectFit: 'contain' },
                })
              : ShieldFallback(crestSz),
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  fontSize: isStory ? 34 : 26,
                  fontWeight: 800,
                  color: uzIsAway ? gold : '#ffffff',
                  marginTop: isStory ? 24 : 16,
                  textAlign: 'center',
                  lineHeight: 1.15,
                },
              },
              match.away.name
            ),
            match.awayStanding
              ? h(
                  'div',
                  {
                    style: {
                      display: 'flex',
                      fontSize: isStory ? 22 : 18,
                      fontWeight: 500,
                      color: muted,
                      marginTop: isStory ? 8 : 5,
                    },
                  },
                  `${match.awayStanding.rank}. Sıra • ${match.awayStanding.points} Puan`
                )
              : null
          )
        )
      ),

      // 3. ALT MAÇ DETAYLARI + DESTEK NOTU + İMZA
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            width: '100%',
            gap: isStory ? 36 : 20,
          },
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              flexDirection: 'row',
              width: '100%',
              borderTop: hairline,
              paddingTop: isStory ? 34 : 20,
            },
          },
          ...matchCols.map((c, i) =>
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  flexDirection: 'column',
                  flex: c.flex,
                  borderLeft: i > 0 ? hairline : 'none',
                  paddingLeft: i > 0 ? 24 : 0,
                  paddingRight: 12,
                  gap: isStory ? 8 : 4,
                },
              },
              h(
                'div',
                {
                  style: {
                    display: 'flex',
                    fontSize: isStory ? 19 : 15,
                    fontWeight: 800,
                    letterSpacing: '1.5px',
                    color: gold,
                  },
                },
                c.lbl
              ),
              h(
                'div',
                {
                  style: {
                    display: 'flex',
                    fontSize: isStory ? 31 : 23,
                    fontWeight: 800,
                    color: '#ffffff',
                    lineHeight: 1.2,
                  },
                },
                c.val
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
              paddingTop: isStory ? 30 : 18,
              gap: isStory ? 26 : 14,
            },
          },
          h(
            'div',
            {
              style: {
                display: 'flex',
                fontFamily: 'PlayfairItalic',
                fontStyle: 'italic',
                fontSize: isStory ? 32 : 23,
                fontWeight: 400,
                color: gold,
                lineHeight: 1.35,
              },
            },
            supportText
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
            "Uzunköprü'de Yaşam  •  Sarı-Yeşil Spor Bülteni"
          )
        )
      )
    )
  );

  const imageResponse = new ImageResponse(element, { width, height, fonts: assets.fonts });
  return Buffer.from(await imageResponse.arrayBuffer());
}
