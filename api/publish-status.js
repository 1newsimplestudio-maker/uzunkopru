// GET: Sunucu tarafı env var durumunu güvenli şekilde bildirir (Web Stüdyosu için)
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({
    ok: true,
    serverAiReady: Boolean(process.env.GEMINI_API_KEY),
    serverFbReady: Boolean(process.env.FB_PAGE_ID && process.env.FB_PAGE_ACCESS_TOKEN),
    pinConfigured: Boolean(process.env.ADMIN_PIN),
  });
}