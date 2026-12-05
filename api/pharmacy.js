import { fetchUzunkopruPharmacy } from './_lib/pharmacy.js';

export default async function handler(req, res) {
  try {
    const pharmacy = await fetchUzunkopruPharmacy();
    res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=3600');
    return res.status(200).json({ ok: true, pharmacy });
  } catch (err) {
    console.error('[api/pharmacy] Error:', err);
    return res.status(500).json({
      ok: false,
      error: err?.message || 'Nöbetçi eczane verisi alınamadı.',
    });
  }
}
