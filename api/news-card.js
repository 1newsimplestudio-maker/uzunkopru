import { renderNewsCardBuffer } from './_lib/newsCard.js';
import { renderHoroscopeCardBuffer } from './_lib/horoscopeCard.js';

export default async function handler(req, res) {
  try {
    const src =
      req.method === 'POST'
        ? typeof req.body === 'string'
          ? JSON.parse(req.body || '{}')
          : req.body || {}
        : req.query || {};

    if (src.kind === 'horoscope') {
      const pngBuffer = await renderHoroscopeCardBuffer(src);
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'no-store');
      if (String(src.download || '') === '1') {
        const suffix = src.type === 'story' ? 'hikaye' : `kart-${src.page || 1}`;
        res.setHeader('Content-Disposition', `attachment; filename="uzunkopru-haftalik-burc-${suffix}.png"`);
      }
      return res.status(200).send(pngBuffer);
    }

    const title = String(src.title || 'Eskiköy Yolunda\nGöçmen Kaçakçılığı\nOperasyonu').trim();
    const subtitle = String(src.subtitle ?? '9 Düzensiz göçmen yakalandı').trim();
    const tag = String(src.tag || '').trim();
    const accent = String(src.accent || 'red').trim();
    const type = src.type === 'story' ? 'story' : 'post';
    const download = String(src.download || '') === '1';

    const pngBuffer = await renderNewsCardBuffer({ title, subtitle, tag, accent, type });

    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'no-store');
    if (download) {
      const slug = title
        .toLocaleLowerCase('tr-TR')
        .replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ç/g, 'c')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 36) || 'haber';
      const suffix = type === 'story' ? 'hikaye' : 'gonderi';
      res.setHeader('Content-Disposition', `attachment; filename="uzunkopru-${slug}-${suffix}.png"`);
    }

    return res.status(200).send(pngBuffer);
  } catch (err) {
    console.error('[api/news-card] Error:', err);
    return res.status(500).json({
      ok: false,
      error: err?.message || 'Haber kartı oluşturulamadı.',
    });
  }
}
