import {
  fetchUzunkopruMatches,
  fetchMatchDetails,
  fetchUzunkopruStandings,
} from './_lib/sport.js';
import {
  renderMatchCardBuffer,
  renderStandingsCardBuffer,
} from './_lib/sportCard.js';

export default async function handler(req, res) {
  try {
    const kind = req.query?.kind === 'standings' ? 'standings' : 'match';
    const type = req.query?.type === 'story' ? 'story' : 'post';
    const download = req.query?.download === '1';
    const requestedMatchId = req.query?.matchId ? String(req.query.matchId).trim() : null;

    let pngBuffer;
    let fileBase;

    if (kind === 'standings') {
      const [matchesData, standings] = await Promise.all([
        fetchUzunkopruMatches(),
        fetchUzunkopruStandings(),
      ]);
      pngBuffer = await renderStandingsCardBuffer(standings, matchesData.nextMatch, type);
      fileBase = `uzunkopruspor-puan-durumu-${type === 'story' ? 'hikaye' : 'gonderi'}`;
    } else {
      const matchesData = await fetchUzunkopruMatches();
      const targetSummary =
        (requestedMatchId && matchesData.played.find((m) => m.matchId === requestedMatchId)) ||
        matchesData.latestPlayed;

      if (!targetSummary) {
        return res.status(404).json({ ok: false, error: 'Tamamlanmış maç bulunamadı.' });
      }

      const match = await fetchMatchDetails(targetSummary);
      pngBuffer = await renderMatchCardBuffer(match, type);
      fileBase = `uzunkopruspor-mac-sonucu-${match.matchId}-${type === 'story' ? 'hikaye' : 'gonderi'}`;
    }

    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=900');
    if (download) {
      res.setHeader('Content-Disposition', `attachment; filename="${fileBase}.png"`);
    }
    return res.status(200).send(pngBuffer);
  } catch (err) {
    console.error('[api/sport-card] Error:', err);
    return res.status(500).json({
      ok: false,
      error: err?.message || 'Spor kartı oluşturulamadı.',
    });
  }
}
