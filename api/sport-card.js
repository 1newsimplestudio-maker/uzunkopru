import {
  fetchUzunkopruGroupData,
  fetchMatchDetails,
  fetchUpcomingMatchDetails,
} from './_lib/sport.js';
import {
  renderMatchCardBuffer,
  renderStandingsCardBuffer,
  renderUpcomingCardBuffer,
} from './_lib/sportCard.js';

export default async function handler(req, res) {
  try {
    const kind =
      req.query?.kind === 'standings'
        ? 'standings'
        : req.query?.kind === 'upcoming'
        ? 'upcoming'
        : 'match';
    const type = req.query?.type === 'story' ? 'story' : 'post';
    const download = req.query?.download === '1';
    const requestedMatchId = req.query?.matchId ? String(req.query.matchId).trim() : null;

    const groupData = await fetchUzunkopruGroupData();

    let pngBuffer;
    let fileBase;

    if (kind === 'standings') {
      pngBuffer = await renderStandingsCardBuffer(groupData.standings, groupData.nextMatch, type);
      fileBase = `uzunkopruspor-puan-durumu-${type === 'story' ? 'hikaye' : 'gonderi'}`;
    } else if (kind === 'upcoming') {
      const upcoming = await fetchUpcomingMatchDetails(groupData.nextMatch, groupData.standings);
      if (!upcoming) {
        return res.status(404).json({ ok: false, error: 'Yaklaşan maç bulunamadı.' });
      }
      pngBuffer = await renderUpcomingCardBuffer(upcoming, type);
      fileBase = `uzunkopruspor-siradaki-mac-${upcoming.matchId}-${type === 'story' ? 'hikaye' : 'gonderi'}`;
    } else {
      const targetSummary =
        (requestedMatchId && groupData.played.find((m) => m.matchId === requestedMatchId)) ||
        groupData.latestPlayed;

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
