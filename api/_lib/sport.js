// Uzunköprüspor canlı maç sonuçları, gol atan oyuncular, takım logoları ve puan durumu servisi (Mackolik)
const TEAM_ID = '2c90b8upxldv19s6x6x736iju';
const MATCHES_URL = `https://www.mackolik.com/takim/uzunk%C3%B6pr%C3%BCspor/ma%C3%A7lar/${TEAM_ID}`;
const STANDINGS_URL = `https://www.mackolik.com/takim/uzunk%C3%B6pr%C3%BCspor/puan-durumu/${TEAM_ID}`;

const HTTP_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Accept-Language': 'tr-TR,tr;q=0.9',
};

const TR_MONTHS = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
];
const TR_DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

function decodeHtml(str = '') {
  return str
    .replace(/&#039;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatIstanbulDate(unixSeconds) {
  const dt = new Date(unixSeconds * 1000 + 3 * 3600 * 1000); // UTC+3 (Turkey permanent TRT)
  const day = dt.getUTCDate();
  const month = TR_MONTHS[dt.getUTCMonth()];
  const year = dt.getUTCFullYear();
  const dayName = TR_DAYS[dt.getUTCDay()];
  const hh = String(dt.getUTCHours()).padStart(2, '0');
  const mm = String(dt.getUTCMinutes()).padStart(2, '0');
  return {
    full: `${day} ${month} ${year} • ${dayName}`,
    short: `${day} ${month} ${dayName}`,
    time: `${hh}:${mm}`,
  };
}

function formatTodayTr() {
  return formatIstanbulDate(Math.floor(Date.now() / 1000));
}

export function teamLogoUrl(teamId) {
  return teamId ? `https://file.mackolikfeeds.com/teams/${teamId}` : null;
}

async function fetchHtml(url) {
  const res = await fetch(url, { headers: HTTP_HEADERS });
  if (!res.ok) {
    throw new Error(`Mackolik sayfası alınamadı (HTTP ${res.status}): ${url}`);
  }
  return res.text();
}

export async function fetchUzunkopruMatches() {
  const html = await fetchHtml(MATCHES_URL);

  // League header blocks & match rows appear in order inside the table
  const matches = [];
  let currentCompetition = 'Profesyonelliğe Geçiş Ligi';

  const rowRegex = /<tr class="p0c-team-matches__row"([^>]*)>([\s\S]*?)<\/tr>/g;
  let m;
  while ((m = rowRegex.exec(html)) !== null) {
    const attrs = m[1] || '';
    const inner = m[2] || '';

    if (inner.includes('p0c-team-matches__league-link')) {
      const compMatch = inner.match(/p0c-team-matches__league-link"[^>]*>([\s\S]*?)<\/a>/);
      if (compMatch) currentCompetition = decodeHtml(compMatch[1]);
      continue;
    }

    if (!attrs.includes('data-match-type=')) continue;

    const hrefMatch = inner.match(/href="(https:\/\/www\.mackolik\.com\/mac\/[^"]+)"/);
    const tsMatch = inner.match(/data-start-timestamp="(\d+)"/);
    if (!hrefMatch || !tsMatch) continue;

    const matchUrl = hrefMatch[1];
    const matchId = matchUrl.split('/').filter(Boolean).pop();
    const timestamp = Number(tsMatch[1]);
    const dateInfo = formatIstanbulDate(timestamp);

    const homeBlock = inner.match(/p0c-team-matches__team--home"[\s\S]*?(?=<div class="p0c-team-matches__score-separator")/)?.[0] || '';
    const awayBlock = inner.match(/p0c-team-matches__team--away"[\s\S]*$/)?.[0] || '';

    const parseTeam = (block) => {
      const name = decodeHtml(block.match(/p0c-team-matches__team-full-name"[^>]*>([\s\S]*?)<\/span>/)?.[1] || '');
      const id = block.match(/\/takim\/[^/]+\/[^/]+\/([a-z0-9]+)/i)?.[1] || null;
      const scoreRaw = decodeHtml(block.match(/p0c-team-matches__score"[^>]*>([\s\S]*?)<\/span>/)?.[1] || '');
      const score = /^\d+$/.test(scoreRaw) ? Number(scoreRaw) : null;
      return { name, id, logo: teamLogoUrl(id), score };
    };

    const home = parseTeam(homeBlock);
    const away = parseTeam(awayBlock);
    const hasScores = home.score !== null && away.score !== null;

    let outcome = 'upcoming';
    if (hasScores) {
      const uzIsHome = home.id === TEAM_ID || home.name.toLowerCase().includes('uzunköprü');
      const uzScore = uzIsHome ? home.score : away.score;
      const oppScore = uzIsHome ? away.score : home.score;
      outcome = uzScore > oppScore ? 'win' : uzScore < oppScore ? 'lose' : 'draw';
    }

    matches.push({
      matchId,
      matchUrl,
      competition: currentCompetition,
      timestamp,
      dateFull: dateInfo.full,
      dateShort: dateInfo.short,
      kickoffTime: dateInfo.time,
      home,
      away,
      hasScores,
      outcome,
    });
  }

  const played = matches
    .filter((x) => x.hasScores)
    .sort((a, b) => b.timestamp - a.timestamp);

  const nowSec = Math.floor(Date.now() / 1000);
  const upcoming = matches
    .filter((x) => !x.hasScores && x.timestamp >= nowSec - 7200)
    .sort((a, b) => a.timestamp - b.timestamp);

  return {
    teamId: TEAM_ID,
    teamName: 'Uzunköprüspor',
    teamLogo: teamLogoUrl(TEAM_ID),
    played,
    upcoming,
    latestPlayed: played[0] || null,
    nextMatch: upcoming[0] || null,
  };
}

function parseTeamGoalsFromHtml(blockHtml) {
  const scorers = [];
  const rowRe = /<tr class="widget-match-stats__row"[\s\S]*?<\/tr>/g;
  let r;
  while ((r = rowRe.exec(blockHtml)) !== null) {
    const row = r[0];
    if (!row.includes('icon--goal') && !row.includes('icon--penalty-goal') && !row.includes('icon--own-goal')) {
      continue;
    }

    const name = decodeHtml(
      row.match(/widget-match-stats__person-name"[^>]*>([\s\S]*?)<\/a>/)?.[1] || ''
    );
    if (!name) continue;

    // Extract every goal icon inside this player's events container
    const eventsHtml = row.split('widget-match-stats__events-container')[1] || row;
    const iconRe = /<span class="widget-match-stats__icon widget-match-stats__icon--(goal|penalty-goal|own-goal)"[^>]*>([\s\S]*?)<\/span>(?:\s*<\/span>)?/g;
    let im;
    let count = 0;
    const notes = [];
    let isOwnGoal = false;

    while ((im = iconRe.exec(eventsHtml)) !== null) {
      const kind = im[1];
      const inner = im[2] || '';
      const timeRaw = decodeHtml(inner.match(/widget-match-stats__event-time"[^>]*>([\s\S]*?)<\/span>/)?.[1] || '');

      if (kind === 'own-goal') {
        isOwnGoal = true;
        notes.push(timeRaw ? `${timeRaw} (KK)` : '(KK)');
        count += 1;
      } else if (kind === 'penalty-goal') {
        notes.push(timeRaw ? `${timeRaw} (P)` : '(P)');
        count += 1;
      } else {
        if (/^x(\d+)$/i.test(timeRaw)) {
          const n = Number(timeRaw.slice(1));
          count += n;
          notes.push(`x${n}`);
        } else if (timeRaw) {
          count += 1;
          notes.push(timeRaw);
        } else {
          count += 1;
        }
      }
    }

    if (count > 0) {
      let detail = '';
      if (notes.length > 0) {
        detail = notes.join(', ');
      } else if (count > 1) {
        detail = `x${count}`;
      }
      scorers.push({ name, detail, count, isOwnGoal });
    }
  }
  return scorers;
}

export async function fetchMatchDetails(matchSummary) {
  const html = await fetchHtml(matchSummary.matchUrl);

  const statusText = decodeHtml(
    html.match(/data-slot="status-box"[^>]*>([\s\S]*?)<\/div>/)?.[1] || ''
  );
  const isFullTime =
    html.includes('p0c-soccer-match-details-header__match-status--fullTime') ||
    statusText.toUpperCase() === 'MS';

  const halfTime = decodeHtml(
    html.match(/p0c-soccer-match-details-header__detailed-score"[^>]*>([\s\S]*?)<\/div>/)?.[1] || ''
  ).replace(/^\(|\)$/g, '').trim();

  // Split match stats by home vs away team containers (İlk 11 + Yedekler)
  const sections = html.split(/<div class="widget-match-stats__team-container\s+/);
  const homeBlocks = [];
  const awayBlocks = [];
  for (let i = 1; i < sections.length; i++) {
    const sec = sections[i];
    if (sec.startsWith('widget-match-stats__team-container--home')) {
      homeBlocks.push(sec);
    } else if (sec.startsWith('widget-match-stats__team-container--away')) {
      awayBlocks.push(sec);
    }
  }

  const rawHomeGoals = parseTeamGoalsFromHtml(homeBlocks.join('\n'));
  const rawAwayGoals = parseTeamGoalsFromHtml(awayBlocks.join('\n'));

  // Own goals scored by home players count for away team, and vice versa
  const homeScorers = [
    ...rawHomeGoals.filter((g) => !g.isOwnGoal),
    ...rawAwayGoals.filter((g) => g.isOwnGoal),
  ];
  const awayScorers = [
    ...rawAwayGoals.filter((g) => !g.isOwnGoal),
    ...rawHomeGoals.filter((g) => g.isOwnGoal),
  ];

  // Ensure team IDs/logos also pulled from detail header if missing
  const headerHomeId = html.match(/p0c-soccer-match-details-header__team-crest--home"[^>]*href="[^"]*\/([a-z0-9]+)"/i)?.[1];
  const headerAwayId = html.match(/p0c-soccer-match-details-header__team-crest--away"[^>]*href="[^"]*\/([a-z0-9]+)"/i)?.[1];

  const home = {
    ...matchSummary.home,
    id: matchSummary.home.id || headerHomeId || null,
    logo: matchSummary.home.logo || teamLogoUrl(headerHomeId),
  };
  const away = {
    ...matchSummary.away,
    id: matchSummary.away.id || headerAwayId || null,
    logo: matchSummary.away.logo || teamLogoUrl(headerAwayId),
  };

  const fullMatch = {
    ...matchSummary,
    home,
    away,
    statusText: statusText || (isFullTime ? 'MS' : ''),
    isFullTime,
    halfTime,
    homeScorers,
    awayScorers,
    totalScorersFound: homeScorers.length + awayScorers.length,
  };

  fullMatch.caption = buildMatchCaption(fullMatch);
  return fullMatch;
}

export async function fetchUzunkopruStandings() {
  const html = await fetchHtml(STANDINGS_URL);

  const competition =
    decodeHtml(
      html.match(/class="[^"]*p0c-competition-tables__caption[^"]*"[^>]*>([\s\S]*?)<\/[a-z0-9]+>/i)?.[1] ||
        html.match(/<h[23][^>]*>([^<]*LİG[^<]*|[^<]*Lig[^<]*)<\/h[23]>/i)?.[1] ||
        ''
    ) || 'Profesyonelliğe Geçiş Ligi';

  const rows = [];
  const trRe = /<tr[^>]*class="[^"]*p0c-competition-tables__row[^"]*"[^>]*data-team-id="([^"]+)"[^>]*>([\s\S]*?)<\/tr>/g;
  let m;
  while ((m = trRe.exec(html)) !== null) {
    const teamId = m[1];
    const trOpen = m[0].slice(0, m[0].indexOf('>') + 1);
    const inner = m[2];

    const teamName = decodeHtml(
      trOpen.match(/data-team-name="([^"]+)"/)?.[1] ||
        inner.match(/p0c-competition-tables__team-name--full"[^>]*>([\s\S]*?)<\/span>/)?.[1] ||
        ''
    );

    const rank = Number(
      decodeHtml(inner.match(/p0c-competition-tables__rank"[^>]*>([\s\S]*?)<\/span>/)?.[1] || '0')
    );

    // Extract all <td> cell text values after the team cell
    const tdValues = [];
    const tdRe = /<td[^>]*>([\s\S]*?)<\/td>/g;
    let td;
    while ((td = tdRe.exec(inner)) !== null) {
      const clean = decodeHtml(td[1].replace(/<[^>]+>/g, ' '));
      tdValues.push(clean);
    }

    // Mackolik standings <td> order:
    // [0]=rank, [1]=rank-change, [2]=team, [3]=O, [4]=plus-minus(mobile), [5]=G, [6]=B, [7]=M, [8]=A, [9]=Y, [10]=AV, [11]=P
    const played = Number(tdValues[3] || 0);
    const won = Number(tdValues[5] || 0);
    const drawn = Number(tdValues[6] || 0);
    const lost = Number(tdValues[7] || 0);
    const gf = Number(tdValues[8] || 0);
    const ga = Number(tdValues[9] || 0);
    const gd = Number(tdValues[10] || 0);
    const points = Number(tdValues[11] || 0);

    if (rank > 0 && teamName) {
      rows.push({
        rank,
        teamId,
        teamName,
        logo: teamLogoUrl(teamId),
        played,
        won,
        drawn,
        lost,
        gf,
        ga,
        gd,
        points,
        isUzunkopru: teamId === TEAM_ID || teamName.toLowerCase().includes('uzunköprü'),
      });
    }
  }

  // Deduplicate by teamId (in case Mackolik renders both overall and compact tables)
  const seen = new Set();
  const uniqueRows = rows
    .filter((r) => {
      if (seen.has(r.teamId)) return false;
      seen.add(r.teamId);
      return true;
    })
    .sort((a, b) => a.rank - b.rank);

  const uzRow = uniqueRows.find((r) => r.isUzunkopru) || null;
  const today = formatTodayTr();

  const standings = {
    competition,
    dateFull: today.full,
    dateShort: today.short,
    totalTeams: uniqueRows.length,
    uzunkopru: uzRow,
    rows: uniqueRows,
  };

  standings.caption = buildStandingsCaption(standings, null);
  return standings;
}

export function buildMatchCaption(match) {
  const { home, away, outcome, competition, dateFull, halfTime, homeScorers, awayScorers } = match;
  let headline = `⚽ MAÇ SONUCU | ${home.name} ${home.score} - ${away.score} ${away.name}`;
  let closing = `Sahada ter döken Uzunköprüspor'umuza mücadeleleri için teşekkürler! 💛💚`;

  if (outcome === 'win') {
    headline = `🏆 GALİBİYET! | ${home.name} ${home.score} - ${away.score} ${away.name}`;
    closing = `Tebrikler Uzunköprüspor! Sarı-yeşil sevdamızla gurur duyuyoruz! 💛💚`;
  } else if (outcome === 'draw') {
    headline = `🤝 MAÇ SONUCU | ${home.name} ${home.score} - ${away.score} ${away.name}`;
    closing = `Zorlu mücadelede puanı hanesine yazdıran Uzunköprüspor'umuzu tebrik ederiz! 💛💚`;
  }

  const lines = [headline, `🏆 ${competition} • ${dateFull}`];
  if (halfTime) lines.push(`⏱️ ${halfTime}`);

  const fmtList = (list) =>
    list.map((g) => (g.detail ? `${g.name} (${g.detail})` : g.name)).join(', ');

  if (homeScorers.length > 0 || awayScorers.length > 0) {
    lines.push('');
    lines.push('⚽ Goller:');
    if (homeScorers.length > 0) lines.push(`• ${home.name}: ${fmtList(homeScorers)}`);
    if (awayScorers.length > 0) lines.push(`• ${away.name}: ${fmtList(awayScorers)}`);
  }

  lines.push('');
  lines.push(closing);
  lines.push("Uzunköprü'den tüm spor ve yaşam haberleri için sayfamızı takip etmeyi unutmayın!");
  lines.push('');
  lines.push('#Uzunköprüspor #Uzunköprü #UzunköprüdeYaşam #SarıYeşil #TrakyaFutbol #Edirne');

  return lines.join('\n');
}

export function buildStandingsCaption(standings, nextMatch) {
  const uz = standings.uzunkopru;
  const lines = [
    `🏆 HAFTALIK PUAN DURUMU | ${standings.competition}`,
    `📅 ${standings.dateFull}`,
    '',
  ];

  if (uz) {
    lines.push(
      `💛💚 Uzunköprüspor'umuz ${standings.totalTeams} takımlı grupta ${uz.rank}. sırada yer alıyor!`
    );
    lines.push(
      `📊 ${uz.played} Maç • ${uz.won}G • ${uz.drawn}B • ${uz.lost}M • Averaj: ${uz.gd > 0 ? `+${uz.gd}` : uz.gd} • ${uz.points} Puan`
    );
  }

  if (nextMatch) {
    lines.push('');
    lines.push(
      `⏭️ Sıradaki Maç: ${nextMatch.home.name} - ${nextMatch.away.name} (${nextMatch.dateShort} • ${nextMatch.kickoffTime})`
    );
  }

  lines.push('');
  lines.push("Sarı-yeşil sevdamız Uzunköprüspor'a başarılar dileriz! 💛💚");
  lines.push("Uzunköprü'de Yaşam sayfamızı takip ederek tüm maç sonuçlarından anında haberdar olun!");
  lines.push('');
  lines.push('#Uzunköprüspor #PuanDurumu #Uzunköprü #UzunköprüdeYaşam #SarıYeşil #Edirne');

  return lines.join('\n');
}
