import { fetchUzunkopruWeather } from './_lib/weather.js';

export default async function handler(req, res) {
  try {
    const targetHour = req.query?.targetHour !== undefined ? Number(req.query.targetHour) : null;
    const weather = await fetchUzunkopruWeather({ targetHour });
    res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=1800');
    return res.status(200).json({
      ok: true,
      configured: Boolean(process.env.FB_PAGE_ID && process.env.FB_PAGE_ACCESS_TOKEN),
      weather,
    });
  } catch (err) {
    console.error('[api/weather] Error:', err);
    return res.status(500).json({
      ok: false,
      error: err?.message || 'Hava durumu verisi alınamadı.',
    });
  }
}
