import { fetchUzunkopruPharmacy } from './_lib/pharmacy.js';
import { renderPharmacyCardBuffer } from './_lib/pharmacyCard.js';

export default async function handler(req, res) {
  try {
    const type = req.query?.type === 'story' ? 'story' : 'post';
    const download = req.query?.download === '1';

    const pharmacy = await fetchUzunkopruPharmacy();
    const pngBuffer = await renderPharmacyCardBuffer(pharmacy, type);

    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=3600');
    if (download) {
      const suffix = type === 'story' ? 'hikaye' : 'gonderi';
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="uzunkopru-nobetci-eczane-${pharmacy.dateIso}-${suffix}.png"`
      );
    }
    return res.status(200).send(pngBuffer);
  } catch (err) {
    console.error('[api/pharmacy-card] Error:', err);
    return res.status(500).json({
      ok: false,
      error: err?.message || 'Nöbetçi eczane kartı oluşturulamadı.',
    });
  }
}
