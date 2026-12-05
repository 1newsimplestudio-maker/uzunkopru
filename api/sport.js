import {
  fetchUzunkopruMatches,
  fetchMatchDetails,
  fetchUzunkopruStandings,
  buildStandingsCaption,
} from './_lib/sport.js';

export default async function handler(req, res) {
  try {
    const requestedMatchId = req.query?.matchId ? String(req.query.matchId).trim() : null;

    const [matchesData, standings] = await Promise.all([
      fetchUzunkopruMatches(),
      fetchUzunkopruStandings(),
    ]);

    standings.caption = buildStandingsCaption(standings, matchesData.nextMatch);

    let targetSummary = matchesData.latestPlayed;
    if (requestedMatchId) {
      targetSummary =
        matchesData.played.find((m) => m.matchId === requestedMatchId) || targetSummary;
    }

    const latestMatch = targetSummary ? await fetchMatchDetails(targetSummary) : null;

    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=900');
    return res.status(200).json({
      ok: true,
      team: {
        id: matchesData.teamId,
        name: matchesData.teamName,
        logo: matchesData.teamLogo,
      },
      latestMatch,
      nextMatch: matchesData.nextMatch,
      playedMatches: matchesData.played.map((m) => ({
        matchId: m.matchId,
        dateShort: m.dateShort,
        label: `${m.home.name} ${m.home.score}-${m.away.score} ${m.away.name} (${m.dateShort})`,
        outcome: m.outcome,
      })),
      standings,
    });
  } catch (err) {
    console.error('[api/sport] Error:', err);
    return res.status(500).json({
      ok: false,
      error: err?.message || 'Uzunköprüspor verileri alınamadı.',
    });
  }
}
