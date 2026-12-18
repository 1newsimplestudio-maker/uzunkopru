// Uzunköprüspor resmi TFF.org canlı maç sonuçları, gol atan oyuncular (dakikalı!), ve lig puan durumu servisi
import { VERIFIED_MATCH_FALLBACKS } from './matchFallbacks.js';

const TFF_GROUP_ID = '3942'; // 2026-2027 Profesyonelliğe Geçiş Ligi 5. Grup
const TFF_TEAM_ID = '46';    // UZUNKÖPRÜSPOR

const GROUP_BASE_URL = `https://www.tff.org/Default.aspx?pageID=1596&grupID=${TFF_GROUP_ID}`;
const MATCH_DETAIL_URL = (macId) => `https://www.tff.org/Default.aspx?pageId=29&macId=${macId}`;
const MACKOLIK_TEAM_ID = '2c90b8upxldv19s6x6x736iju';
const MACKOLIK_MATCHES_URL = `https://www.mackolik.com/takim/uzunk%C3%B6pr%C3%BCspor/ma%C3%A7lar/${MACKOLIK_TEAM_ID}`;

const TR_MONTHS = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
];
const TR_DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

// TFF'nin tümü büyük harf kulüp adlarını kartlarda şık görünecek temiz adlara eşler
const CLEAN_TEAM_NAMES = {
  '46': 'Uzunköprüspor',
  '8186': 'Küçükçekmece İ.Y.',
  '11183': 'Keşan Spor',
  '9546': 'Küçükçekmecespor',
  '38': 'Edirnespor',
  '4385': 'Vizespor',
  '7426': 'Göktürk Saray',
  '7714': 'Levent FSK',
  '45': 'Tekirdağspor',
  '5034': 'Marmaraereğlisi Bld.',
  '5050': 'Ergene Velimeşe',
};

function decodeHtml(str = '') {
  return str
    .replace(/&nbsp;/g, ' ')
    .replace(/&#039;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function toTurkishTitleCase(str = '') {
  return str
    .trim()
    .split(/\s+/)
    .map((word) => {
      if (!word) return '';
      const lower = word.toLocaleLowerCase('tr-TR');
      return lower.charAt(0).toLocaleUpperCase('tr-TR') + lower.slice(1);
    })
    .join(' ');
}

function cleanTeamName(kulupId, rawName) {
  if (kulupId && CLEAN_TEAM_NAMES[String(kulupId)]) {
    return CLEAN_TEAM_NAMES[String(kulupId)];
  }
  const clean = decodeHtml(rawName).replace(/^\d+\./, '').trim();
  return toTurkishTitleCase(clean);
}

function parseTrDate(dateStr, timeStr = '14:00') {
  // dateStr: "29.11.2026", timeStr: "14:00"
  const parts = dateStr.trim().split('.').map(Number);
  if (parts.length !== 3) {
    return { timestamp: 0, full: dateStr, short: dateStr, time: timeStr };
  }
  const [d, m, y] = parts;
  const [hh, mm] = (timeStr || '14:00').split(':').map((x) => Number(x) || 0);
  // Turkey is UTC+3 permanently
  const utcMs = Date.UTC(y, m - 1, d, hh - 3, mm, 0);
  const trDate = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const dayName = TR_DAYS[trDate.getUTCDay()];
  const monthName = TR_MONTHS[m - 1] || '';
  return {
    timestamp: Math.floor(utcMs / 1000),
    full: `${d} ${monthName} ${y} • ${dayName}`,
    short: `${d} ${monthName} ${dayName}`,
    time: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
  };
}

function formatTodayTr() {
  const tr = new Date(Date.now() + 3 * 3600 * 1000);
  const d = tr.getUTCDate();
  const m = TR_MONTHS[tr.getUTCMonth()];
  const y = tr.getUTCFullYear();
  const dayName = TR_DAYS[tr.getUTCDay()];
  return {
    full: `${d} ${m} ${y} • ${dayName}`,
    short: `${d} ${m} ${dayName}`,
  };
}

async function fetchTffHtml(url) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; UzunkoprudeYasam/1.0)',
      'Accept-Language': 'tr-TR,tr;q=0.9',
    },
  });
  if (!res.ok) {
    throw new Error(`TFF sayfası alınamadı (HTTP ${res.status}): ${url}`);
  }
  const buf = await res.arrayBuffer();
  return new TextDecoder('windows-1254').decode(buf);
}

function parseWeekMatchesFromHtml(html, weekNumber, competition) {
  const matches = [];
  const blockRe =
    /kupaMaclari_ctl(\d+)_lblTarih">([^<]+)<\/span>(?:&nbsp;|\s)*<span[^>]*lbSaat">([^<]*)<\/span>[\s\S]*?lblTakim1"[^>]*kulupID=(\d+)">([^<]+)<\/a>[\s\S]*?lblSkor"[^>]*macId=(\d+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?lblTakim2"[^>]*kulupID=(\d+)">([^<]+)<\/a>/g;

  let m;
  while ((m = blockRe.exec(html)) !== null) {
    const dateStr = decodeHtml(m[2]);
    const timeStr = decodeHtml(m[3]) || '14:00';
    const homeId = m[4];
    const homeRaw = m[5];
    const macId = m[6];
    const scoreRaw = decodeHtml(m[7].replace(/<[^>]+>/g, ''));
    const awayId = m[8];
    const awayRaw = m[9];

    if (homeId !== TFF_TEAM_ID && awayId !== TFF_TEAM_ID) continue;

    const scoreParts = scoreRaw.match(/^(\d+)\s*-\s*(\d+)$/);
    const hasScores = Boolean(scoreParts);
    const homeScore = hasScores ? Number(scoreParts[1]) : null;
    const awayScore = hasScores ? Number(scoreParts[2]) : null;

    let outcome = 'upcoming';
    if (hasScores) {
      const uzScore = homeId === TFF_TEAM_ID ? homeScore : awayScore;
      const oppScore = homeId === TFF_TEAM_ID ? awayScore : homeScore;
      outcome = uzScore > oppScore ? 'win' : uzScore < oppScore ? 'lose' : 'draw';
    }

    const dInfo = parseTrDate(dateStr, timeStr);
    matches.push({
      matchId: macId,
      matchUrl: MATCH_DETAIL_URL(macId),
      week: weekNumber,
      competition,
      timestamp: dInfo.timestamp,
      dateFull: dInfo.full,
      dateShort: dInfo.short,
      kickoffTime: dInfo.time,
      home: {
        id: homeId,
        name: cleanTeamName(homeId, homeRaw),
        score: homeScore,
      },
      away: {
        id: awayId,
        name: cleanTeamName(awayId, awayRaw),
        score: awayScore,
      },
      hasScores,
      outcome,
    });
  }
  return matches;
}

function parseStandingsFromHtml(html) {
  const compMatch = html.match(/class="moduleTitle">([^<]*Lig[^<]*|[^<]*LİG[^<]*)</i);
  const competition = compMatch
    ? decodeHtml(compMatch[1]).replace(/\s*20\d\d-20\d\d\s*Sezonu\s*Fikstürü/i, '').trim()
    : 'Profesyonelliğe Geçiş Ligi';

  const tableHtml = html.match(/<table[^>]*class="s-table"[\s\S]*?<\/table>/)?.[0] || '';
  const rows = [];

  const rowRe = /<tr[^>]*>([\s\S]*?)<\/tr>/g;
  let rm;
  while ((rm = rowRe.exec(tableHtml)) !== null) {
    const tr = rm[1];
    if (!tr.includes('lnkTakim')) continue;

    const teamMatch = tr.match(/kulupID=(\d+)">([^<]+)<\/a>/);
    if (!teamMatch) continue;

    const teamId = teamMatch[1];
    const rawLabel = decodeHtml(teamMatch[2]);
    const rankMatch = rawLabel.match(/^(\d+)\./);
    const rank = rankMatch ? Number(rankMatch[1]) : rows.length + 1;

    const nums = [];
    const spanRe = /<span[^>]*>([^<]+)<\/span>/g;
    let sm;
    while ((sm = spanRe.exec(tr)) !== null) {
      const val = decodeHtml(sm[1]);
      if (/^-?\d+$/.test(val)) nums.push(Number(val));
    }

    // Order in TFF s-table: O, G, B, M, A, Y, AV, P
    if (nums.length >= 8) {
      rows.push({
        rank,
        teamId,
        teamName: cleanTeamName(teamId, rawLabel),
        played: nums[0],
        won: nums[1],
        drawn: nums[2],
        lost: nums[3],
        gf: nums[4],
        ga: nums[5],
        gd: nums[6],
        points: nums[7],
        isUzunkopru: teamId === TFF_TEAM_ID,
      });
    }
  }

  rows.sort((a, b) => a.rank - b.rank);
  const today = formatTodayTr();
  return {
    competition,
    dateFull: today.full,
    dateShort: today.short,
    totalTeams: rows.length,
    uzunkopru: rows.find((r) => r.isUzunkopru) || null,
    rows,
  };
}

function detectCurrentWeek(html) {
  // TFF marks current week link with #grp (whereas other weeks use #mac)
  const m = html.match(/grupID=3942&(?:amp;)?hafta=(\d+)#grpctl00_MPane_m_1596_12584/i);
  if (m) return Number(m[1]);
  // Fallback: max played games in standings
  return 7;
}

export async function fetchUzunkopruGroupData() {
  const defaultHtml = await fetchTffHtml(GROUP_BASE_URL);
  const standings = parseStandingsFromHtml(defaultHtml);
  const currentWeek = detectCurrentWeek(defaultHtml);
  const maxWeekToCheck = Math.min(22, currentWeek + 2);

  // Fetch all weeks 1..maxWeekToCheck in parallel (fast: ~500ms total!)
  const weekNumbers = [];
  for (let w = 1; w <= maxWeekToCheck; w++) {
    weekNumbers.push(w);
  }

  const weekHtmls = await Promise.all(
    weekNumbers.map((w) =>
      w === currentWeek
        ? Promise.resolve(defaultHtml)
        : fetchTffHtml(`${GROUP_BASE_URL}&hafta=${w}`).catch(() => '')
    )
  );

  const allMatches = [];
  const seenIds = new Set();
  weekNumbers.forEach((w, idx) => {
    const found = parseWeekMatchesFromHtml(weekHtmls[idx], w, standings.competition);
    for (const item of found) {
      if (!seenIds.has(item.matchId)) {
        seenIds.add(item.matchId);
        allMatches.push(item);
      }
    }
  });

  const nowSec = Math.floor(Date.now() / 1000);

  // TFF amatör lig skorlarını geç girdiğinde, bitmiş maçların skorunu canlı Mackolik sayfasından tamamla
  const pendingFinished = allMatches.filter((m) => !m.hasScores && m.timestamp <= nowSec - 5400);
  if (pendingFinished.length > 0) {
    try {
      await enrichPendingMatchesFromMackolik(pendingFinished);
    } catch (err) {
      console.warn('[sport] Mackolik canlı skor yedek kontrolü uyarısı:', err.message);
    }
  }

  const played = allMatches
    .filter((m) => m.hasScores)
    .sort((a, b) => b.timestamp - a.timestamp);

  const upcoming = allMatches
    .filter((m) => !m.hasScores && m.timestamp >= nowSec - 6600)
    .sort((a, b) => a.timestamp - b.timestamp);

  const nextMatch = upcoming[0] || null;
  standings.caption = buildStandingsCaption(standings, nextMatch);

  return {
    teamId: TFF_TEAM_ID,
    teamName: 'Uzunköprüspor',
    currentWeek,
    played,
    upcoming,
    latestPlayed: played[0] || null,
    nextMatch,
    standings,
  };
}

function parseTffGoalList(html, gridPrefix) {
  const goals = [];
  const re = new RegExp(`${gridPrefix}_rptGoller_ctl\\d+_lblGol"[^>]*>([^<]+)<`, 'g');
  let m;
  while ((m = re.exec(html)) !== null) {
    // Example: "ALP MUSTAFA YAZICI,57.dk (F)" or "ERKAN BÜKÜLMEZ,42.dk (K)" or "AHMET YILMAZ,80.dk (P)"
    const raw = decodeHtml(m[1]);
    const parts = raw.split(',');
    const playerName = toTurkishTitleCase(parts[0] || '');
    const rest = (parts[1] || '').trim();
    const minMatch = rest.match(/(\d+(?:\+\d+)?)\s*\.?\s*dk/i);
    const typeMatch = rest.match(/\(([A-Z])\)/i);

    const minute = minMatch ? `${minMatch[1]}'` : '';
    const goalType = typeMatch ? typeMatch[1].toUpperCase() : 'F';
    const isOwnGoal = goalType === 'K';
    const isPenalty = goalType === 'P';

    let tag = minute;
    if (isPenalty) tag = minute ? `${minute} (P)` : '(P)';
    if (isOwnGoal) tag = minute ? `${minute} (KK)` : '(KK)';

    goals.push({ name: playerName, detail: tag, isOwnGoal, minuteNum: minMatch ? Number(minMatch[1].split('+')[0]) : 99 });
  }
  return goals;
}

function groupPlayerGoals(goalEntries) {
  // Combine multiple goals by the same player (e.g., "Yasin Kasal 56', 77'")
  const map = new Map();
  for (const g of goalEntries) {
    const key = `${g.name}|${g.isOwnGoal ? 'og' : 'reg'}`;
    if (!map.has(key)) {
      map.set(key, { name: g.name, details: g.detail ? [g.detail] : [], firstMin: g.minuteNum, count: 1 });
    } else {
      const existing = map.get(key);
      if (g.detail) existing.details.push(g.detail);
      existing.count += 1;
      existing.firstMin = Math.min(existing.firstMin, g.minuteNum);
    }
  }
  return Array.from(map.values())
    .sort((a, b) => a.firstMin - b.firstMin)
    .map((x) => ({
      name: x.name,
      detail: x.details.join(', '),
      count: x.count,
    }));
}

function parseMackolikDetailHtml(detHtml) {
  const isFullTime =
    detHtml.includes('p0c-soccer-match-details-header__match-status--fullTime') ||
    />\s*MS\s*</.test(detHtml);

  const halfTime = decodeHtml(
    detHtml.match(/p0c-soccer-match-details-header__detailed-score"[^>]*>([\s\S]*?)<\//)?.[1] || ''
  )
    .replace(/^\(|\)$/g, '')
    .trim();

  const stadium = decodeHtml(detHtml.match(/Stat:\s*([^<|]+)/i)?.[1] || '').trim();

  const homeGoals = [];
  const awayGoals = [];

  const keMatch =
    detHtml.match(/data-module="key-events"[^>]*data-settings="([^"]+)"/) ||
    detHtml.match(/data-settings="([^"]*keyEvents[^"]*)"/);

  if (keMatch) {
    try {
      const jsonStr = keMatch[1]
        .replace(/&quot;/g, '"')
        .replace(/&#039;/g, "'")
        .replace(/&apos;/g, "'")
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>');
      const parsed = JSON.parse(jsonStr);
      const events = Array.isArray(parsed?.keyEvents) ? parsed.keyEvents : [];

      for (const ev of events) {
        const sub = String(ev?.subType || '').toLowerCase();
        if (ev?.type !== 'goal') continue;
        if (['pm', 'ps', 'missedpenalty', 'savedpenalty'].includes(sub)) continue;

        const rawName = String(ev?.playerName || '').trim();
        if (!rawName) continue;
        const playerName =
          rawName === rawName.toLocaleUpperCase('tr-TR') ? toTurkishTitleCase(rawName) : rawName;

        const minBase = String(ev?.timeMin || '').trim();
        const minPlus = ev?.timePlus ? `+${ev.timePlus}` : '';
        const minute = minBase ? `${minBase}${minPlus}'` : '';
        const isOwnGoal = sub === 'og' || sub === 'own' || sub === 'owngoal';
        const isPenalty = sub === 'pen' || sub === 'penalty' || sub === 'pg';

        let detail = minute;
        if (isPenalty) detail = minute ? `${minute} (P)` : '(P)';
        if (isOwnGoal) detail = minute ? `${minute} (KK)` : '(KK)';

        const entry = {
          name: playerName,
          detail,
          isOwnGoal,
          minuteNum: minBase ? Number(minBase.split('+')[0]) || 99 : 99,
        };

        if (ev?.position === 'home') homeGoals.push(entry);
        else if (ev?.position === 'away') awayGoals.push(entry);
      }
    } catch (err) {
      console.warn('[sport] Mackolik keyEvents ayrıştırma uyarısı:', err.message);
    }
  }

  return {
    isFullTime,
    halfTime,
    stadium,
    homeScorers: groupPlayerGoals(homeGoals),
    awayScorers: groupPlayerGoals(awayGoals),
  };
}

async function fetchMackolikMatchesIndex() {
  const res = await fetch(MACKOLIK_MATCHES_URL, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0',
      'Accept-Language': 'tr-TR,tr;q=0.9',
    },
    signal: AbortSignal.timeout(3500),
  });
  if (!res.ok) return [];
  const html = await res.text();

  const mkMatches = [];
  const rowRe = /<tr class="p0c-team-matches__row"([^>]*)>([\s\S]*?)<\/tr>/g;
  let m;
  while ((m = rowRe.exec(html)) !== null) {
    const attrs = m[1] || '';
    const inner = m[2] || '';
    if (!attrs.includes('data-match-type=')) continue;
    const href = inner.match(/href="(https:\/\/www\.mackolik\.com\/mac\/[^"]+)"/)?.[1];
    const ts = Number(inner.match(/data-start-timestamp="(\d+)"/)?.[1] || 0);
    if (!href || !ts) continue;

    const homeBlock = inner.match(/p0c-team-matches__team--home"[\s\S]*?(?=<div class="p0c-team-matches__score-separator")/)?.[0] || '';
    const awayBlock = inner.match(/p0c-team-matches__team--away"[\s\S]*$/)?.[0] || '';
    const hScoreRaw = decodeHtml(homeBlock.match(/p0c-team-matches__score"[^>]*>([\s\S]*?)<\/span>/)?.[1] || '');
    const aScoreRaw = decodeHtml(awayBlock.match(/p0c-team-matches__score"[^>]*>([\s\S]*?)<\/span>/)?.[1] || '');
    if (!/^\d+$/.test(hScoreRaw) || !/^\d+$/.test(aScoreRaw)) continue;

    mkMatches.push({
      href,
      timestamp: ts,
      homeScore: Number(hScoreRaw),
      awayScore: Number(aScoreRaw),
    });
  }
  return mkMatches;
}

async function enrichPendingMatchesFromMackolik(pendingMatches) {
  const mkMatches = await fetchMackolikMatchesIndex();
  if (mkMatches.length === 0) return;

  for (const tffMatch of pendingMatches) {
    const hit = mkMatches.find((mk) => Math.abs(mk.timestamp - tffMatch.timestamp) <= 36 * 3600);
    tffMatch.mackolikChecked = true;
    if (!hit) continue;

    const detRes = await fetch(hit.href, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0',
        'Accept-Language': 'tr-TR,tr;q=0.9',
      },
      signal: AbortSignal.timeout(3500),
    });
    if (!detRes.ok) continue;
    const detHtml = await detRes.text();
    const mkDetail = parseMackolikDetailHtml(detHtml);
    if (!mkDetail.isFullTime) continue;

    if (!tffMatch.hasScores) {
      tffMatch.home.score = hit.homeScore;
      tffMatch.away.score = hit.awayScore;
      tffMatch.hasScores = true;
      const uzScore = tffMatch.home.id === TFF_TEAM_ID ? hit.homeScore : hit.awayScore;
      const oppScore = tffMatch.home.id === TFF_TEAM_ID ? hit.awayScore : hit.homeScore;
      tffMatch.outcome = uzScore > oppScore ? 'win' : uzScore < oppScore ? 'lose' : 'draw';
    }

    tffMatch.mackolikHalfTime = mkDetail.halfTime;
    tffMatch.mackolikStadium = mkDetail.stadium;
    tffMatch.mackolikHomeScorers = mkDetail.homeScorers;
    tffMatch.mackolikAwayScorers = mkDetail.awayScorers;
  }
}

export async function fetchMatchDetails(matchSummary) {
  const html = await fetchTffHtml(matchSummary.matchUrl);

  const score1Raw = decodeHtml(html.match(/dtMacBilgisi_lblTakim1Skor"[^>]*>([^<]*)</)?.[1] || '');
  const score2Raw = decodeHtml(html.match(/dtMacBilgisi_Label12"[^>]*>([^<]*)</)?.[1] || '');
  const stadiumRaw = decodeHtml(html.match(/dtMacBilgisi_lnkStad"[^>]*>([^<]*)</)?.[1] || '');

  const fallback = VERIFIED_MATCH_FALLBACKS[String(matchSummary.matchId)] || null;
  const homeScore = /^\d+$/.test(score1Raw)
    ? Number(score1Raw)
    : matchSummary.home.score ?? fallback?.homeScore ?? null;
  const awayScore = /^\d+$/.test(score2Raw)
    ? Number(score2Raw)
    : matchSummary.away.score ?? fallback?.awayScore ?? null;
  const isFullTime = homeScore !== null && awayScore !== null;

  const rawHomeGoals = parseTffGoalList(html, 'grdTakim1');
  const rawAwayGoals = parseTffGoalList(html, 'grdTakim2');

  // Own goals (K) listed under Team 1 count for Team 2, and vice versa
  let homeScorers = groupPlayerGoals([
    ...rawHomeGoals.filter((g) => !g.isOwnGoal),
    ...rawAwayGoals.filter((g) => g.isOwnGoal),
  ]);
  let awayScorers = groupPlayerGoals([
    ...rawAwayGoals.filter((g) => !g.isOwnGoal),
    ...rawHomeGoals.filter((g) => g.isOwnGoal),
  ]);

  // TFF gol atan oyuncuları geç girdiğinde önce doğrulanmış yedeği, yoksa canlı Mackolik detayını kullan
  const totalScore = (homeScore || 0) + (awayScore || 0);
  if (isFullTime && totalScore > 0 && homeScorers.length === 0 && awayScorers.length === 0) {
    if (fallback && (fallback.homeScorers?.length || fallback.awayScorers?.length)) {
      homeScorers = fallback.homeScorers || [];
      awayScorers = fallback.awayScorers || [];
    } else {
      if (!matchSummary.mackolikChecked) {
        try {
          await enrichPendingMatchesFromMackolik([matchSummary]);
        } catch (err) {
          console.warn('[sport] Mackolik golcü yedek kontrolü uyarısı:', err.message);
        }
      }
      if ((matchSummary.mackolikHomeScorers?.length || 0) + (matchSummary.mackolikAwayScorers?.length || 0) > 0) {
        homeScorers = matchSummary.mackolikHomeScorers || [];
        awayScorers = matchSummary.mackolikAwayScorers || [];
      }
    }
  }

  let outcome = matchSummary.outcome;
  if (isFullTime) {
    const uzScore = matchSummary.home.id === TFF_TEAM_ID ? homeScore : awayScore;
    const oppScore = matchSummary.home.id === TFF_TEAM_ID ? awayScore : homeScore;
    outcome = uzScore > oppScore ? 'win' : uzScore < oppScore ? 'lose' : 'draw';
  }

  const defaultStadium = matchSummary.home.id === TFF_TEAM_ID ? 'Ergene Stadı' : '';
  const stadium = stadiumRaw
    ? toTurkishTitleCase(stadiumRaw.split(' - ')[0])
    : matchSummary.mackolikStadium || fallback?.stadium || defaultStadium;
  const resolvedHalfTime = matchSummary.mackolikHalfTime || fallback?.halfTime || '';
  const htExtra = resolvedHalfTime ? ` • ${resolvedHalfTime}` : '';

  const fullMatch = {
    ...matchSummary,
    home: { ...matchSummary.home, score: homeScore },
    away: { ...matchSummary.away, score: awayScore },
    outcome,
    isFullTime,
    statusText: isFullTime ? 'MS' : '',
    halfTime: (stadium || `${matchSummary.week}. Hafta`) + htExtra,
    stadium,
    homeScorers,
    awayScorers,
    totalScorersFound: homeScorers.length + awayScorers.length,
  };

  fullMatch.caption = buildMatchCaption(fullMatch);
  return fullMatch;
}

export function buildMatchCaption(match) {
  const { home, away, outcome, competition, dateFull, stadium, homeScorers, awayScorers, week } = match;
  let headline = `⚽ MAÇ SONUCU | ${home.name} ${home.score} - ${away.score} ${away.name}`;
  let closing = `Sahada ter döken Uzunköprüspor'umuza mücadeleleri için teşekkürler! 💛💚`;

  if (outcome === 'win') {
    headline = `🏆 GALİBİYET! | ${home.name} ${home.score} - ${away.score} ${away.name}`;
    closing = `Tebrikler Uzunköprüspor! Sarı-yeşil sevdamızla gurur duyuyoruz! 💛💚`;
  } else if (outcome === 'draw') {
    headline = `🤝 MAÇ SONUCU | ${home.name} ${home.score} - ${away.score} ${away.name}`;
    closing = `Zorlu mücadelede puanı hanesine yazdıran Uzunköprüspor'umuzu tebrik ederiz! 💛💚`;
  }

  const lines = [headline, `🏆 ${competition} (${week}. Hafta) • ${dateFull}`];
  if (stadium) lines.push(`🏟️ ${stadium}`);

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
  lines.push("Uzunköprü'den tüm spor ve yaşam paylaşımları için sayfamızı takip etmeyi unutmayın!");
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

export async function fetchUpcomingMatchDetails(nextMatchSummary, standings) {
  if (!nextMatchSummary) return null;

  let stadium = '';
  try {
    const html = await fetchTffHtml(nextMatchSummary.matchUrl);
    const stadiumRaw = decodeHtml(html.match(/dtMacBilgisi_lnkStad"[^>]*>([^<]*)</)?.[1] || '');
    if (stadiumRaw) stadium = toTurkishTitleCase(stadiumRaw.split(' - ')[0]);
  } catch {
    stadium = '';
  }

  const findStanding = (id) => standings?.rows?.find((r) => r.teamId === String(id)) || null;
  const homeSt = findStanding(nextMatchSummary.home.id);
  const awaySt = findStanding(nextMatchSummary.away.id);
  const uzIsHome = nextMatchSummary.home.id === TFF_TEAM_ID;

  const upcoming = {
    ...nextMatchSummary,
    uzIsHome,
    stadium: stadium || (uzIsHome ? 'Ergene Şehir Stadı' : 'Deplasman'),
    homeStanding: homeSt ? { rank: homeSt.rank, points: homeSt.points } : null,
    awayStanding: awaySt ? { rank: awaySt.rank, points: awaySt.points } : null,
  };

  upcoming.caption = buildUpcomingCaption(upcoming);
  return upcoming;
}

export function buildUpcomingCaption(match, daysLeft = null) {
  const { home, away, uzIsHome, competition, week, dateFull, kickoffTime, stadium } = match;
  const dayTag = daysLeft === 1 ? 'YARIN MAÇ VAR' : daysLeft === 3 ? 'MAÇA 3 GÜN KALDI' : 'MAÇ HAFTASI';
  const header = uzIsHome
    ? `🏟️ ${dayTag} | EVİMİZDE MAÇ VAR!`
    : `🚌 ${dayTag} | DEPLASMAN MÜCADELESİ!`;

  const support = uzIsHome
    ? `Tribünleri sarı-yeşile boyayıp Uzunköprüspor'umuza hep birlikte destek olalım! 💛💚`
    : `Sarı-yeşil sevdamız Uzunköprüspor'a deplasmanda başarılar dileriz! 💛💚`;

  const lines = [
    header,
    '',
    `⚽ ${home.name} 🆚 ${away.name}`,
    `🏆 ${competition} (${week}. Hafta)`,
    `📅 Tarih: ${dateFull}`,
    `⏰ Saat: ${kickoffTime}`,
    `🏟️ Stat: ${stadium}`,
    '',
    support,
    "Maç sonucu ve tüm Uzunköprü paylaşımları için sayfamızı takip etmeyi unutmayın!",
    '',
    '#Uzunköprüspor #MaçHaftası #Uzunköprü #UzunköprüdeYaşam #SarıYeşil #Edirne',
  ];

  return lines.join('\n');
}
