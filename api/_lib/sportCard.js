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
      teamName.toLocaleUpperCase('tr-TR')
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
  const width = isStory ? 1080 : 1350;
  const height = isStory ? 1920 : 1080;

  const [assets, homeLogoUri, awayLogoUri] = await Promise.all([
    loadLocalAssets(),
    loadTeamLogoDataUri(match.home.id),
    loadTeamLogoDataUri(match.away.id),
  ]);

  const uzIsHome = match.home.name.toLocaleLowerCase('tr-TR').includes('uzunköprü');
  const uzIsAway = match.away.name.toLocaleLowerCase('tr-TR').includes('uzunköprü');

  const gold = '#f4c55e';
  const green = '#4ade80';
  const muted = '#9db2c9';
  const hairline = '1px solid rgba(255, 255, 255, 0.14)';

  const outcomeCfg =
    match.outcome === 'win'
      ? {
          headline: 'GALİBİYET!',
          pillBg: 'rgba(74, 222, 128, 0.14)',
          pillBorder: 'rgba(74, 222, 128, 0.52)',
          pillColor: green,
          glow: 'radial-gradient(circle at 50% 34%, rgba(34, 197, 94, 0.18) 0%, rgba(244, 197, 94, 0.10) 36%, rgba(9, 24, 23, 0) 70%)',
          quote: 'Tebrikler Uzunköprüspor! Sarı-yeşil sevdamız yoluna kararlılıkla devam ediyor.',
        }
      : match.outcome === 'draw'
      ? {
          headline: 'BERABERLİK',
          pillBg: 'rgba(244, 197, 94, 0.14)',
          pillBorder: 'rgba(244, 197, 94, 0.50)',
          pillColor: gold,
          glow: 'radial-gradient(circle at 50% 34%, rgba(244, 197, 94, 0.16) 0%, rgba(34, 197, 94, 0.08) 36%, rgba(9, 24, 23, 0) 70%)',
          quote: 'Mücadeleniz için teşekkürler, sarı-yeşil sevdamızın her zaman yanındayız.',
        }
      : {
          headline: 'MAÇ SONUCU',
          pillBg: 'rgba(255, 255, 255, 0.06)',
          pillBorder: 'rgba(244, 197, 94, 0.38)',
          pillColor: gold,
          glow: 'radial-gradient(circle at 50% 36%, rgba(244, 197, 94, 0.12) 0%, rgba(34, 197, 94, 0.07) 34%, rgba(9, 24, 23, 0) 68%)',
          quote: "Sahada ter döken Uzunköprüspor'umuza karşılaşmadaki mücadelesi için teşekkürler.",
        };

  const padTop = isStory ? 112 : 48;
  const padBottom = isStory ? 72 : 40;
  const padX = isStory ? 66 : 64;
  const botH = isStory ? 680 : 380;
  const logoSize = isStory ? 164 : 132;
  const crestSz = isStory ? 172 : 142;

  const stadiumText = match.stadium || '';
  const subParts = [match.competition, stadiumText].filter(Boolean);
  const subTitle = subParts.join('  •  ');
  const dateLabel = (match.dateShort || match.dateFull || '').toLocaleUpperCase('tr-TR');
  const pillText = dateLabel ? `${dateLabel}  •  MAÇ SONU` : 'MAÇ SONU';

  const showHalfTime =
    match.halfTime &&
    match.halfTime !== match.stadium &&
    /\d/.test(String(match.halfTime));

  const homeScorers = (match.homeScorers || []).slice(0, isStory ? 6 : 5);
  const awayScorers = (match.awayScorers || []).slice(0, isStory ? 6 : 5);
  const hasScorers = homeScorers.length > 0 || awayScorers.length > 0;
  const isZeroZero = match.home.score === 0 && match.away.score === 0;

  const renderCrest = (logoUri, isUz) => {
    const medBox = crestSz + 24;
    if (isUz) {
      return h(
        'div',
        {
          style: {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: medBox,
            height: medBox,
          },
        },
        logoUri
          ? h('img', {
              src: logoUri,
              width: crestSz,
              height: crestSz,
              style: { width: crestSz, height: crestSz, objectFit: 'contain' },
            })
          : ShieldFallback(crestSz)
      );
    }
    return h(
      'div',
      {
        style: {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: medBox,
          height: medBox,
          borderRadius: Math.round(medBox / 2),
          backgroundColor: 'rgba(255, 255, 255, 0.94)',
          border: '2px solid rgba(255, 255, 255, 0.32)',
        },
      },
      logoUri
        ? h('img', {
            src: logoUri,
            width: Math.round(crestSz * 0.92),
            height: Math.round(crestSz * 0.92),
            style: { width: Math.round(crestSz * 0.92), height: Math.round(crestSz * 0.92), objectFit: 'contain' },
          })
        : ShieldFallback(Math.round(crestSz * 0.72))
    );
  };

  const renderScorerSide = (scorers, alignRight, isUzSide) => {
    const minColor = isUzSide ? gold : '#a5bed2';
    return h(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          alignItems: alignRight ? 'flex-end' : 'flex-start',
          gap: isStory ? 16 : 12,
        },
      },
      ...(scorers.length > 0
        ? scorers.map((g) =>
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  flexDirection: alignRight ? 'row' : 'row-reverse',
                  alignItems: 'center',
                  gap: isStory ? 16 : 14,
                },
              },
              h(
                'div',
                {
                  style: {
                    display: 'flex',
                    fontSize: isStory ? 26 : 22,
                    fontWeight: 700,
                    color: '#ffffff',
                    textAlign: alignRight ? 'right' : 'left',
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
                        fontSize: isStory ? 22 : 18,
                        fontWeight: 700,
                        color: minColor,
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
              {
                style: {
                  display: 'flex',
                  fontSize: isStory ? 22 : 19,
                  fontWeight: 500,
                  color: '#6f859c',
                },
              },
              '—'
            ),
          ])
    );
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
        backgroundColor: '#091817',
        backgroundImage: 'linear-gradient(155deg, #071613 0%, #08171c 55%, #050d11 100%)',
        color: '#ffffff',
        fontFamily: 'PlusJakarta',
        overflow: 'hidden',
      },
    },
    // Yumuşak Sarı-Yeşil stadyum ışık geçişi
    h('div', {
      style: {
        position: 'absolute',
        top: 0,
        left: 0,
        width,
        height,
        backgroundImage: outcomeCfg.glow,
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
        style: { width, height: botH, objectFit: 'cover', opacity: 0.24 },
      }),
      h('div', {
        style: {
          position: 'absolute',
          top: 0,
          left: 0,
          width,
          height: botH,
          backgroundImage:
            'linear-gradient(180deg, #071518 0%, rgba(7, 21, 24, 0.86) 38%, rgba(5, 13, 17, 0.74) 100%)',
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
          { style: { display: 'flex', flexDirection: 'column', maxWidth: width - padX * 2 - logoSize - 24 } },
          h(
            'div',
            {
              style: {
                display: 'flex',
                fontSize: isStory ? 22 : 18,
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
                fontSize: isStory ? 62 : 52,
                fontWeight: 800,
                color: '#ffffff',
                lineHeight: 1.05,
                marginTop: isStory ? 10 : 6,
                letterSpacing: '-0.8px',
              },
            },
            outcomeCfg.headline
          ),
          h(
            'div',
            {
              style: {
                display: 'flex',
                fontSize: isStory ? 24 : 20,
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
              width: 86,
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

      // 2. MERKEZİ BLOK (Skor Tabelası + Goller)
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            width: '100%',
            gap: isStory ? 68 : 26,
          },
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              width: '100%',
              gap: isStory ? 44 : 22,
            },
          },
          h(
            'div',
            {
              style: {
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: outcomeCfg.pillBg,
                border: `1.5px solid ${outcomeCfg.pillBorder}`,
                borderRadius: 8,
                padding: isStory ? '10px 26px' : '7px 22px',
                fontSize: isStory ? 19 : 16,
                fontWeight: 800,
                letterSpacing: '1.6px',
                color: outcomeCfg.pillColor,
              },
            },
            pillText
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
                  width: isStory ? 330 : 320,
                  textAlign: 'center',
                },
              },
              renderCrest(homeLogoUri, uzIsHome),
              h(
                'div',
                {
                  style: {
                    display: 'flex',
                    fontSize: isStory ? 32 : 27,
                    fontWeight: 800,
                    color: uzIsHome ? gold : '#ffffff',
                    marginTop: isStory ? 20 : 14,
                    textAlign: 'center',
                    lineHeight: 1.15,
                  },
                },
                match.home.name
              ),
              h(
                'div',
                {
                  style: {
                    display: 'flex',
                    fontSize: isStory ? 20 : 17,
                    fontWeight: 500,
                    color: muted,
                    marginTop: isStory ? 8 : 5,
                  },
                },
                'Ev Sahibi'
              )
            ),

            // Orta Skor
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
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
                    gap: isStory ? 26 : 20,
                    paddingBottom: isStory ? 56 : 42,
                  },
                },
                h(
                  'div',
                  {
                    style: {
                      display: 'flex',
                      fontSize: isStory ? 132 : 112,
                      fontWeight: 800,
                      lineHeight: 1,
                      color: uzIsHome ? gold : '#ffffff',
                    },
                  },
                  String(match.home.score)
                ),
                h(
                  'div',
                  {
                    style: {
                      display: 'flex',
                      fontSize: isStory ? 74 : 62,
                      fontWeight: 700,
                      color: '#738c91',
                    },
                  },
                  '-'
                ),
                h(
                  'div',
                  {
                    style: {
                      display: 'flex',
                      fontSize: isStory ? 132 : 112,
                      fontWeight: 800,
                      lineHeight: 1,
                      color: uzIsAway ? gold : '#ffffff',
                    },
                  },
                  String(match.away.score)
                )
              ),
              showHalfTime
                ? h(
                    'div',
                    {
                      style: {
                        display: 'flex',
                        marginTop: -24,
                        backgroundColor: 'rgba(255, 255, 255, 0.08)',
                        borderRadius: 999,
                        padding: isStory ? '6px 18px' : '5px 15px',
                        fontSize: isStory ? 18 : 15,
                        fontWeight: 700,
                        color: '#d4e3f4',
                      },
                    },
                    match.halfTime
                  )
                : null
            ),

            // Deplasman
            h(
              'div',
              {
                style: {
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  width: isStory ? 330 : 320,
                  textAlign: 'center',
                },
              },
              renderCrest(awayLogoUri, uzIsAway),
              h(
                'div',
                {
                  style: {
                    display: 'flex',
                    fontSize: isStory ? 32 : 27,
                    fontWeight: 800,
                    color: uzIsAway ? gold : '#ffffff',
                    marginTop: isStory ? 20 : 14,
                    textAlign: 'center',
                    lineHeight: 1.15,
                  },
                },
                match.away.name
              ),
              h(
                'div',
                {
                  style: {
                    display: 'flex',
                    fontSize: isStory ? 20 : 17,
                    fontWeight: 500,
                    color: muted,
                    marginTop: isStory ? 8 : 5,
                  },
                },
                'Deplasman'
              )
            )
          )
        ),

        // GOLLER ŞERİDİ
        h(
          'div',
          {
            style: {
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              width: '100%',
              borderTop: hairline,
              borderBottom: hairline,
              paddingTop: isStory ? 28 : 16,
              paddingBottom: isStory ? 32 : 18,
              gap: isStory ? 24 : 14,
            },
          },
          h(
            'div',
            {
              style: {
                display: 'flex',
                fontSize: isStory ? 19 : 16,
                fontWeight: 800,
                color: gold,
                letterSpacing: '2.6px',
              },
            },
            'GOLLER'
          ),
          hasScorers
            ? h(
                'div',
                {
                  style: {
                    display: 'flex',
                    flexDirection: 'row',
                    alignItems: 'stretch',
                    width: '100%',
                    gap: 28,
                  },
                },
                renderScorerSide(homeScorers, true, uzIsHome),
                h('div', {
                  style: {
                    display: 'flex',
                    width: 1.5,
                    backgroundColor: 'rgba(255, 255, 255, 0.14)',
                  },
                }),
                renderScorerSide(awayScorers, false, uzIsAway)
              )
            : h(
                'div',
                {
                  style: {
                    display: 'flex',
                    fontSize: isStory ? 24 : 20,
                    fontWeight: 500,
                    color: '#c7d8ea',
                  },
                },
                isZeroZero
                  ? 'Karşılaşmada gol sesi çıkmadı.'
                  : 'Gol dakikaları TFF maç raporunda güncelleniyor.'
              )
        )
      ),

      // 3. ORTALANMIŞ KAPANIŞ & BÜLTEN İMZASI
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            width: '100%',
            gap: isStory ? 56 : 18,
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
              fontSize: isStory ? 34 : 24,
              fontWeight: 400,
              color: gold,
              lineHeight: 1.35,
              textAlign: 'center',
            },
          },
          outcomeCfg.quote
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
              color: muted,
              textAlign: 'center',
            },
          },
          "Uzunköprü'de Yaşam  •  Sarı-Yeşil Spor Bülteni"
        )
      )
    )
  );

  const imageResponse = new ImageResponse(element, { width, height, fonts: assets.fonts });
  return Buffer.from(await imageResponse.arrayBuffer());
}

export async function renderStandingsCardBuffer(standings, nextMatch, type = 'post') {
  const isStory = type === 'story';
  const width = isStory ? 1080 : 1350;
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
  const width = isStory ? 1080 : 1350;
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
