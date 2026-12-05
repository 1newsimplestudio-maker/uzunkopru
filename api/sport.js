import {
  fetchUzunkopruGroupData,
  fetchMatchDetails,
  fetchUpcomingMatchDetails,
} from './_lib/sport.js';

export default async function handler(req, res) {
  try {
    const requestedMatchId = req.query?.matchId ? String(req.query.matchId).trim() : null;
    const groupData = await fetchUzunkopruGroupData();

    let targetSummary = groupData.latestPlayed;
    if (requestedMatchId) {
      targetSummary =
        groupData.played.find((m) => m.matchId === requestedMatchId) || targetSummary;
    }

    const [latestMatch, upcomingMatch] = await Promise.all([
      targetSummary ? fetchMatchDetails(targetSummary) : Promise.resolve(null),
      fetchUpcomingMatchDetails(groupData.nextMatch, groupData.standings),
    ]);

    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=900');
    return res.status(200).json({
      ok: true,
      team: {
        id: groupData.teamId,
        name: groupData.teamName,
      },
      latestMatch,
      nextMatch: upcomingMatch,
      playedMatches: groupData.played.map((m) => ({
        matchId: m.matchId,
        week: m.week,
        dateShort: m.dateShort,
        label: `${m.week}. Hafta: ${m.home.name} ${m.home.score}-${m.away.score} ${m.away.name}`,
        outcome: m.outcome,
      })),
      standings: groupData.standings,
    });
  } catch (err) {
    console.error('[api/sport] Error:', err);
    return res.status(500).json({
      ok: false,
      error: err?.message || 'Uzunköprüspor verileri alınamadı.',
    });
  }
}
