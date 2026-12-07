import { fetchUzunkopruWeather } from './_lib/weather.js';
import { renderWeatherCardBuffer } from './_lib/card.js';

export default async function handler(req, res) {
  try {
    const type = req.query?.type === 'story' ? 'story' : 'post';
    const download = req.query?.download === '1';
    const targetHour = req.query?.targetHour !== undefined ? Number(req.query.targetHour) : null;

    const weather = await fetchUzunkopruWeather({ targetHour });
    const pngBuffer = await renderWeatherCardBuffer(weather, type);

    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=3600');

    if (download) {
      const suffix = type === 'story' ? 'hikaye' : 'gonderi';
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="uzunkopru-hava-durumu-${weather.dateIso}-${suffix}.png"`
      );
    }

    return res.status(200).send(pngBuffer);
  } catch (err) {
    console.error('[api/card] Error:', err);
    return res.status(500).json({
      ok: false,
      error: err?.message || 'Kart oluşturulurken beklenmeyen bir hata oluştu.',
    });
  }
}
