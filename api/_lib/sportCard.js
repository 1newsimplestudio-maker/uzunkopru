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
    brandLogoUri: `data:image/jpeg;base64,${logoBuf.toString('base64')}`,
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

function FollowFooter(subtitleText) {
  return h(
    'div',
    {
      style: {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingTop: 6,
      },
    },
    h(
      'div',
      { style: { display: 'flex', fontSize: 20, fontWeight: 700, color: '#f5d787' } },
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
          fontSize: 17,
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
            width: 24,
            height: 24,
            borderRadius: 12,
            backgroundColor: '#1877f2',
            color: '#ffffff',
            fontSize: 16,
            fontWeight: 800,
          },
        },
        'f'
      ),
      h('div', { style: { display: 'flex' } }, "Uzunköprü'de Yaşam  •  Beğen & Takip Et")
    )
  );
}

function TeamCrestMedallion(logoUri, size = 148, highlight = false) {
  const box = size + 30;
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

function ScorerColumn(teamName, scorers, align = 'left', highlight = false) {
  const isRight = align === 'right';
  const items = scorers.slice(0, 7);

  return h(
    'div',
    {
      style: {
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        alignItems: isRight ? 'flex-end' : 'flex-start',
        gap: 12,
      },
    },
    h(
      'div',
      {
        style: {
          display: 'flex',
          fontSize: 20,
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
                gap: 10,
              },
            },
            FootballIcon(22, highlight ? '#f4d03f' : '#94b8de'),
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  fontSize: 23,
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
                      fontSize: 19,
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
            { style: { display: 'flex', fontSize: 20, fontWeight: 500, color: '#7f99b8' } },
            '—'
          ),
        ])
  );
}

export async function renderMatchCardBuffer(match, type = 'post') {
  const isStory = type === 'story';
  const width = 1080;
  const height = isStory ? 1920 : 1350;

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

  const padTop = isStory ? 150 : 52;
  const padBottom = isStory ? 160 : 44;

  const hasScorers = match.homeScorers.length > 0 || match.awayScorers.length > 0;
  const isZeroZero = match.home.score === 0 && match.away.score === 0;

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
      height: isStory ? 720 : 540,
      style: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        width,
        height: isStory ? 720 : 540,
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
          padding: `${padTop}px 58px ${padBottom}px 58px`,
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
            width: 84,
            height: 84,
            style: { borderRadius: 42, border: '3px solid #f4d03f', marginRight: 18 },
          }),
          h(
            'div',
            { style: { display: 'flex', flexDirection: 'column' } },
            h(
              'div',
              { style: { fontSize: 30, fontWeight: 800, color: '#f7df9d', letterSpacing: '0.5px' } },
              "UZUNKÖPRÜ'DE YAŞAM"
            ),
            h(
              'div',
              { style: { fontSize: 21, fontWeight: 600, color: '#c8d8ea', marginTop: 3 } },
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
              padding: '10px 22px',
              fontSize: 21,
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
            borderRadius: 36,
            padding: isStory ? '52px 42px' : '38px 38px',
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
              padding: '10px 30px',
              fontSize: 22,
              fontWeight: 800,
              letterSpacing: '2.2px',
              color: outcomeCfg.badgeColor,
              marginBottom: isStory ? 44 : 32,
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
                width: 310,
                textAlign: 'center',
              },
            },
            TeamCrestMedallion(homeLogoUri, isStory ? 156 : 138, uzIsHome),
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  fontSize: 30,
                  fontWeight: 800,
                  color: uzIsHome ? '#f7df87' : '#ffffff',
                  marginTop: 22,
                  textAlign: 'center',
                  lineHeight: 1.18,
                },
              },
              match.home.name
            ),
            h(
              'div',
              { style: { display: 'flex', fontSize: 17, fontWeight: 600, color: '#9bb3cc', marginTop: 6 } },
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
                width: 260,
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
                  gap: 18,
                },
              },
              h(
                'div',
                {
                  style: {
                    display: 'flex',
                    fontSize: isStory ? 124 : 112,
                    fontWeight: 800,
                    lineHeight: 1,
                    color: uzIsHome ? '#f4d03f' : '#ffffff',
                  },
                },
                String(match.home.score)
              ),
              h(
                'div',
                { style: { display: 'flex', fontSize: 72, fontWeight: 700, color: '#6b88a8' } },
                '-'
              ),
              h(
                'div',
                {
                  style: {
                    display: 'flex',
                    fontSize: isStory ? 124 : 112,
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
                      marginTop: 18,
                      backgroundColor: 'rgba(255, 255, 255, 0.08)',
                      borderRadius: 999,
                      padding: '8px 20px',
                      fontSize: 21,
                      fontWeight: 700,
                      color: '#d4e3f4',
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
                width: 310,
                textAlign: 'center',
              },
            },
            TeamCrestMedallion(awayLogoUri, isStory ? 156 : 138, uzIsAway),
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  fontSize: 30,
                  fontWeight: 800,
                  color: uzIsAway ? '#f7df87' : '#ffffff',
                  marginTop: 22,
                  textAlign: 'center',
                  lineHeight: 1.18,
                },
              },
              match.away.name
            ),
            h(
              'div',
              { style: { display: 'flex', fontSize: 17, fontWeight: 600, color: '#9bb3cc', marginTop: 6 } },
              'DEPLASMAN'
            )
          )
        )
      ),

      // 3. GOLLER PANELİ
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            width: '100%',
            backgroundColor: 'rgba(9, 23, 41, 0.78)',
            border: '1.5px solid rgba(255, 255, 255, 0.15)',
            borderRadius: 30,
            padding: isStory ? '36px 40px' : '28px 36px',
            minHeight: isStory ? 340 : 250,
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
              fontSize: 21,
              fontWeight: 800,
              color: '#f4d03f',
              letterSpacing: '2.4px',
              marginBottom: hasScorers ? 24 : 12,
            },
          },
          FootballIcon(24, '#f4d03f'),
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
                  gap: 28,
                },
              },
              ScorerColumn(match.home.name, match.homeScorers, 'left', uzIsHome),
              h('div', {
                style: {
                  width: 1.5,
                  backgroundColor: 'rgba(255, 255, 255, 0.14)',
                },
              }),
              ScorerColumn(match.away.name, match.awayScorers, 'right', uzIsAway)
            )
          : h(
              'div',
              {
                style: {
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 25,
                  fontWeight: 600,
                  color: '#c7d8ea',
                },
              },
              isZeroZero
                ? 'Karşılaşmada gol sesi çıkmadı.'
                : 'Gol atan oyuncu bilgisi henüz sisteme işlenmedi.'
            )
      ),

      // 4. FOOTER
      FollowFooter('Uzunköprüspor maç sonuçları ve şehir gündemi için takip edin!')
    )
  );

  const imageResponse = new ImageResponse(element, { width, height, fonts: assets.fonts });
  return Buffer.from(await imageResponse.arrayBuffer());
}

export async function renderStandingsCardBuffer(standings, nextMatch, type = 'post') {
  const isStory = type === 'story';
  const width = 1080;
  const height = isStory ? 1920 : 1350;

  const [assets, ...logoUris] = await Promise.all([
    loadLocalAssets(),
    ...standings.rows.map((r) => loadTeamLogoDataUri(r.teamId)),
  ]);

  const logoByTeamId = new Map();
  standings.rows.forEach((r, idx) => logoByTeamId.set(r.teamId, logoUris[idx]));

  const nextHomeLogo = nextMatch ? await loadTeamLogoDataUri(nextMatch.home.id) : null;
  const nextAwayLogo = nextMatch ? await loadTeamLogoDataUri(nextMatch.away.id) : null;

  const padTop = isStory ? 135 : 44;
  const padBottom = isStory ? 145 : 38;
  const rowPy = isStory ? 15 : 10;

  const element = h(
    'div',
    {
      style: {
        position: 'relative',
        width,
        height,
        display: 'flex',
        flexDirection: 'column',
        backgroundImage: 'linear-gradient(160deg, #08182b 0%, #102a47 50%, #163332 100%)',
        color: '#ffffff',
        fontFamily: 'PlusJakarta',
        overflow: 'hidden',
      },
    },
    h('img', {
      src: assets.bgUri,
      width,
      height: isStory ? 720 : 520,
      style: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        width,
        height: isStory ? 720 : 520,
        objectFit: 'cover',
        opacity: 0.25,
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
          'linear-gradient(180deg, rgba(8, 22, 38, 0.74) 0%, rgba(8, 22, 38, 0.62) 55%, rgba(8, 22, 38, 0.9) 100%), radial-gradient(circle at 80% 10%, rgba(244, 208, 63, 0.2) 0%, rgba(8, 22, 38, 0) 55%)',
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
          padding: `${padTop}px 52px ${padBottom}px 52px`,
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
            width: 80,
            height: 80,
            style: { borderRadius: 40, border: '3px solid #f4d03f', marginRight: 18 },
          }),
          h(
            'div',
            { style: { display: 'flex', flexDirection: 'column' } },
            h(
              'div',
              { style: { fontSize: 31, fontWeight: 800, color: '#f7df9d', letterSpacing: '0.4px' } },
              'HAFTALIK PUAN DURUMU'
            ),
            h(
              'div',
              { style: { fontSize: 21, fontWeight: 600, color: '#c6d8ec', marginTop: 3 } },
              `${standings.competition} • Uzunköprüspor`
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
              padding: '10px 22px',
              fontSize: 20,
              fontWeight: 700,
              color: '#fdf3d4',
            },
          },
          standings.dateShort
        )
      ),

      // 2. STANDINGS TABLE
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            width: '100%',
            backgroundColor: 'rgba(9, 23, 41, 0.80)',
            border: '1.5px solid rgba(244, 208, 63, 0.30)',
            borderRadius: 28,
            padding: isStory ? '26px 26px' : '18px 24px',
            gap: isStory ? 9 : 6,
          },
        },
        // Table Header Row
        h(
          'div',
          {
            style: {
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              padding: '6px 14px 12px 14px',
              borderBottom: '1px solid rgba(255, 255, 255, 0.14)',
              fontSize: 18,
              fontWeight: 800,
              color: '#f4d03f',
              letterSpacing: '1px',
            },
          },
          h('div', { style: { display: 'flex', width: 52, justifyContent: 'center' } }, '#'),
          h('div', { style: { display: 'flex', flex: 1, paddingLeft: 8 } }, 'TAKIM'),
          h('div', { style: { display: 'flex', width: 58, justifyContent: 'center' } }, 'O'),
          h('div', { style: { display: 'flex', width: 58, justifyContent: 'center' } }, 'G'),
          h('div', { style: { display: 'flex', width: 58, justifyContent: 'center' } }, 'B'),
          h('div', { style: { display: 'flex', width: 58, justifyContent: 'center' } }, 'M'),
          h('div', { style: { display: 'flex', width: 68, justifyContent: 'center' } }, 'AV'),
          h('div', { style: { display: 'flex', width: 68, justifyContent: 'center' } }, 'P')
        ),

        // Team Rows
        ...standings.rows.map((r) => {
          const logoUri = logoByTeamId.get(r.teamId);
          const isUz = r.isUzunkopru;
          return h(
            'div',
            {
              style: {
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center',
                padding: `${rowPy}px 14px`,
                borderRadius: 16,
                backgroundColor: isUz
                  ? 'rgba(244, 208, 63, 0.22)'
                  : r.rank === 1
                  ? 'rgba(46, 204, 113, 0.12)'
                  : 'rgba(255, 255, 255, 0.035)',
                border: isUz
                  ? '2px solid #f4d03f'
                  : '1px solid rgba(255, 255, 255, 0.05)',
                fontSize: isStory ? 23 : 21,
                fontWeight: isUz ? 800 : 600,
                color: isUz ? '#fff9dc' : '#edf4fc',
              },
            },
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  width: 52,
                  justifyContent: 'center',
                  fontWeight: 800,
                  color: isUz ? '#f4d03f' : r.rank === 1 ? '#5ce196' : '#a7bfd9',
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
                  gap: 14,
                  paddingLeft: 8,
                },
              },
              h(
                'div',
                {
                  style: {
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: isStory ? 44 : 38,
                    height: isStory ? 44 : 38,
                    borderRadius: 22,
                    backgroundColor: 'rgba(255, 255, 255, 0.94)',
                  },
                },
                logoUri
                  ? h('img', {
                      src: logoUri,
                      width: isStory ? 34 : 30,
                      height: isStory ? 34 : 30,
                      style: { objectFit: 'contain' },
                    })
                  : ShieldFallback(26)
              ),
              h(
                'div',
                {
                  style: {
                    display: 'flex',
                    color: isUz ? '#f7df87' : '#ffffff',
                    fontWeight: isUz ? 800 : 700,
                  },
                },
                r.teamName
              )
            ),
            h('div', { style: { display: 'flex', width: 58, justifyContent: 'center', color: '#cfe0f3' } }, String(r.played)),
            h('div', { style: { display: 'flex', width: 58, justifyContent: 'center', color: '#cfe0f3' } }, String(r.won)),
            h('div', { style: { display: 'flex', width: 58, justifyContent: 'center', color: '#cfe0f3' } }, String(r.drawn)),
            h('div', { style: { display: 'flex', width: 58, justifyContent: 'center', color: '#cfe0f3' } }, String(r.lost)),
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  width: 68,
                  justifyContent: 'center',
                  color: r.gd > 0 ? '#7de8ab' : r.gd < 0 ? '#ff9d9d' : '#cfe0f3',
                },
              },
              r.gd > 0 ? `+${r.gd}` : String(r.gd)
            ),
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  width: 68,
                  justifyContent: 'center',
                  fontWeight: 800,
                  fontSize: isStory ? 26 : 24,
                  color: isUz ? '#f4d03f' : '#ffffff',
                },
              },
              String(r.points)
            )
          );
        })
      ),

      // 3. NEXT MATCH BANNER (if available)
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
                backgroundColor: 'rgba(244, 208, 63, 0.14)',
                border: '1.5px solid rgba(244, 208, 63, 0.45)',
                borderRadius: 22,
                padding: isStory ? '22px 28px' : '15px 24px',
              },
            },
            h(
              'div',
              { style: { display: 'flex', flexDirection: 'column' } },
              h(
                'div',
                { style: { display: 'flex', fontSize: 16, fontWeight: 800, color: '#f4d03f', letterSpacing: '1.8px' } },
                'SIRADAKİ MAÇ'
              ),
              h(
                'div',
                { style: { display: 'flex', fontSize: 22, fontWeight: 800, color: '#ffffff', marginTop: 3 } },
                `${nextMatch.home.name}  -  ${nextMatch.away.name}`
              )
            ),
            h(
              'div',
              { style: { display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 12 } },
              nextHomeLogo
                ? h(
                    'div',
                    {
                      style: {
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: 44,
                        height: 44,
                        borderRadius: 22,
                        backgroundColor: 'rgba(255,255,255,0.94)',
                      },
                    },
                    h('img', { src: nextHomeLogo, width: 34, height: 34, style: { objectFit: 'contain' } })
                  )
                : null,
              h(
                'div',
                { style: { display: 'flex', fontSize: 19, fontWeight: 700, color: '#fdf2cf' } },
                `${nextMatch.dateShort} • ${nextMatch.kickoffTime}`
              ),
              nextAwayLogo
                ? h(
                    'div',
                    {
                      style: {
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: 44,
                        height: 44,
                        borderRadius: 22,
                        backgroundColor: 'rgba(255,255,255,0.94)',
                      },
                    },
                    h('img', { src: nextAwayLogo, width: 34, height: 34, style: { objectFit: 'contain' } })
                  )
                : null
            )
          )
        : null,

      // 4. FOOTER
      FollowFooter('Uzunköprüspor haberleri ve haftalık puan durumu için takip edin!')
    )
  );

  const imageResponse = new ImageResponse(element, { width, height, fonts: assets.fonts });
  return Buffer.from(await imageResponse.arrayBuffer());
}

function MatchInfoPill(label, value, accent = '#f4d03f') {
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
        borderRadius: 24,
        padding: '22px 20px',
        textAlign: 'center',
      },
    },
    h(
      'div',
      { style: { display: 'flex', fontSize: 18, fontWeight: 800, color: accent, letterSpacing: '2px', marginBottom: 8 } },
      label
    ),
    h(
      'div',
      { style: { display: 'flex', fontSize: 27, fontWeight: 800, color: '#ffffff', textAlign: 'center', lineHeight: 1.2 } },
      value
    )
  );
}

export async function renderUpcomingCardBuffer(match, type = 'post') {
  const isStory = type === 'story';
  const width = 1080;
  const height = isStory ? 1920 : 1350;

  const [assets, homeLogoUri, awayLogoUri] = await Promise.all([
    loadLocalAssets(),
    loadTeamLogoDataUri(match.home.id),
    loadTeamLogoDataUri(match.away.id),
  ]);

  const uzIsHome = match.uzIsHome;
  const uzIsAway = !uzIsHome;
  const padTop = isStory ? 150 : 52;
  const padBottom = isStory ? 160 : 44;

  const badgeText = uzIsHome ? 'MAÇ HAFTASI • EVİMİZDE MAÇ VAR' : 'MAÇ HAFTASI • DEPLASMAN';
  const supportText = uzIsHome
    ? "Tribünleri sarı-yeşile boyayıp Uzunköprüspor'umuza hep birlikte destek olalım!"
    : "Sarı-yeşil sevdamız Uzunköprüspor'a deplasman mücadelesinde başarılar dileriz!";

  const element = h(
    'div',
    {
      style: {
        position: 'relative',
        width,
        height,
        display: 'flex',
        flexDirection: 'column',
        backgroundImage: 'linear-gradient(160deg, #071925 0%, #0d2c28 48%, #1d3528 100%)',
        color: '#ffffff',
        fontFamily: 'PlusJakarta',
        overflow: 'hidden',
      },
    },
    h('img', {
      src: assets.bgUri,
      width,
      height: isStory ? 720 : 540,
      style: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        width,
        height: isStory ? 720 : 540,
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
          'linear-gradient(180deg, rgba(7, 22, 36, 0.72) 0%, rgba(7, 22, 36, 0.54) 50%, rgba(7, 22, 36, 0.90) 100%), radial-gradient(circle at 50% 28%, rgba(244, 208, 63, 0.25) 0%, rgba(24, 154, 78, 0.16) 42%, rgba(7, 25, 37, 0) 70%)',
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
          padding: `${padTop}px 58px ${padBottom}px 58px`,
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
            width: 84,
            height: 84,
            style: { borderRadius: 42, border: '3px solid #f4d03f', marginRight: 18 },
          }),
          h(
            'div',
            { style: { display: 'flex', flexDirection: 'column' } },
            h(
              'div',
              { style: { fontSize: 30, fontWeight: 800, color: '#f7df9d', letterSpacing: '0.5px' } },
              "UZUNKÖPRÜ'DE YAŞAM"
            ),
            h(
              'div',
              { style: { fontSize: 21, fontWeight: 600, color: '#c8d8ea', marginTop: 3 } },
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
              backgroundColor: 'rgba(244, 208, 63, 0.16)',
              border: '1.5px solid #f4d03f',
              borderRadius: 999,
              padding: '10px 24px',
              fontSize: 21,
              fontWeight: 800,
              color: '#fdf3d4',
            },
          },
          `${match.week}. Hafta`
        )
      ),

      // 2. HERO MATCHUP CARD
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            width: '100%',
            backgroundColor: 'rgba(9, 23, 41, 0.80)',
            border: '2px solid rgba(244, 208, 63, 0.42)',
            borderRadius: 36,
            padding: isStory ? '54px 40px' : '40px 38px',
          },
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'rgba(24, 154, 78, 0.28)',
              border: '1.5px solid #35d178',
              borderRadius: 999,
              padding: '10px 30px',
              fontSize: 21,
              fontWeight: 800,
              letterSpacing: '2px',
              color: '#c2ffd6',
              marginBottom: isStory ? 46 : 34,
            },
          },
          badgeText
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
          // Home team
          h(
            'div',
            {
              style: {
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                width: 330,
                textAlign: 'center',
              },
            },
            TeamCrestMedallion(homeLogoUri, isStory ? 164 : 148, uzIsHome),
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  fontSize: 31,
                  fontWeight: 800,
                  color: uzIsHome ? '#f7df87' : '#ffffff',
                  marginTop: 22,
                  textAlign: 'center',
                  lineHeight: 1.18,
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
                      marginTop: 10,
                      backgroundColor: 'rgba(255,255,255,0.08)',
                      borderRadius: 999,
                      padding: '6px 16px',
                      fontSize: 18,
                      fontWeight: 700,
                      color: '#cde0f5',
                    },
                  },
                  `${match.homeStanding.rank}. Sıra • ${match.homeStanding.points} Puan`
                )
              : null
          ),

          // Center VS medallion
          h(
            'div',
            {
              style: {
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                width: 170,
              },
            },
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 112,
                  height: 112,
                  borderRadius: 56,
                  backgroundImage: 'linear-gradient(135deg, #f8e192 0%, #d9ad45 100%)',
                  color: '#081a2c',
                  fontSize: 44,
                  fontWeight: 800,
                  letterSpacing: '1px',
                  boxShadow: '0 10px 28px rgba(244, 208, 63, 0.35)',
                },
              },
              'VS'
            )
          ),

          // Away team
          h(
            'div',
            {
              style: {
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                width: 330,
                textAlign: 'center',
              },
            },
            TeamCrestMedallion(awayLogoUri, isStory ? 164 : 148, uzIsAway),
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  fontSize: 31,
                  fontWeight: 800,
                  color: uzIsAway ? '#f7df87' : '#ffffff',
                  marginTop: 22,
                  textAlign: 'center',
                  lineHeight: 1.18,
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
                      marginTop: 10,
                      backgroundColor: 'rgba(255,255,255,0.08)',
                      borderRadius: 999,
                      padding: '6px 16px',
                      fontSize: 18,
                      fontWeight: 700,
                      color: '#cde0f5',
                    },
                  },
                  `${match.awayStanding.rank}. Sıra • ${match.awayStanding.points} Puan`
                )
              : null
          )
        )
      ),

      // 3. MATCH INFO CARDS (TARİH, SAAT, STADYUM)
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            width: '100%',
            gap: 18,
          },
        },
        h(
          'div',
          { style: { display: 'flex', flexDirection: 'row', width: '100%', gap: 18 } },
          MatchInfoPill('MAÇ TARİHİ', match.dateShort),
          MatchInfoPill('BAŞLAMA SAATİ', match.kickoffTime)
        ),
        h(
          'div',
          { style: { display: 'flex', flexDirection: 'row', width: '100%' } },
          MatchInfoPill('STADYUM', match.stadium)
        )
      ),

      // 4. SUPPORT BANNER + FOOTER
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', width: '100%', gap: 18 } },
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'rgba(244, 208, 63, 0.15)',
              border: '1.5px solid rgba(244, 208, 63, 0.45)',
              borderRadius: 22,
              padding: '20px 28px',
              fontSize: 22,
              fontWeight: 700,
              color: '#fff4cf',
              textAlign: 'center',
            },
          },
          supportText
        ),
        FollowFooter('Uzunköprüspor maç duyuruları ve sonuçları için sayfamızı takip edin!')
      )
    )
  );

  const imageResponse = new ImageResponse(element, { width, height, fonts: assets.fonts });
  return Buffer.from(await imageResponse.arrayBuffer());
}
