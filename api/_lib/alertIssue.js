// Otomasyon Sağlık İzleme & GitHub Issue Acil Uyarı Yardımcısı
const ALERT_LABEL = 'otomasyon-uyari';

function getRepoConfig() {
  const repo = process.env.GITHUB_REPOSITORY || '1newsimplestudio-maker/uzunkopru';
  const token = String(process.env.GITHUB_TOKEN || '').trim();
  return { repo, token };
}

async function ghFetch(repo, token, endpoint, opts = {}) {
  const res = await fetch(`https://api.github.com/repos/${repo}${endpoint}`, {
    ...opts,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'UzunkoprudeYasam-Watchdog/1.0',
      'Content-Type': 'application/json',
      ...(opts.headers || {}),
    },
    signal: AbortSignal.timeout(10000),
  });
  const text = await res.text().catch(() => '');
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {}
  return { ok: res.ok, status: res.status, data: json };
}

async function ensureAlertLabel(repo, token) {
  await ghFetch(repo, token, '/labels', {
    method: 'POST',
    body: JSON.stringify({
      name: ALERT_LABEL,
      color: 'd93f0b',
      description: 'Otomatik Facebook / GitHub Actions hata bildirimi',
    }),
  }).catch(() => {});
}

export async function reportAutomationIssue({ workflowKey, title, errorMessage, runId = '' }) {
  const { repo, token } = getRepoConfig();
  if (!token || process.env.DRY_RUN === 'true') return { reported: false, reason: 'no_token_or_dry_run' };

  try {
    await ensureAlertLabel(repo, token);
    const listRes = await ghFetch(repo, token, `/issues?state=open&labels=${encodeURIComponent(ALERT_LABEL)}&per_page=30`);
    const openIssues = Array.isArray(listRes.data) ? listRes.data : [];
    const marker = `[otomatik-anahtar:${workflowKey}]`;
    const existing = openIssues.find((iss) => (iss.body || '').includes(marker));

    const runUrl = runId ? `https://github.com/${repo}/actions/runs/${runId}` : `https://github.com/${repo}/actions`;
    if (existing) {
      return { reported: true, deduplicated: true, issueNumber: existing.number };
    }

    const nowTr = new Date(Date.now() + 3 * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 16) + ' TR';
    const body = [
      `## Otomasyon Acil Uyarı Bildirimi`,
      '',
      `- **İş Akışı:** \`${workflowKey}\``,
      `- **Tespit Zamanı:** ${nowTr}`,
      `- **Çalışma Kaydı:** ${runUrl}`,
      `- **Hata Detayı:**`,
      '```',
      String(errorMessage || 'Bilinmeyen hata').slice(0, 1500),
      '```',
      '',
      '> Sorun giderilip bu iş akışı bir sonraki turda hatasız tamamlandığında bu uyarı otomatik olarak kapatılacaktır.',
      '',
      `<!-- ${marker} -->`,
    ].join('\n');

    const created = await ghFetch(repo, token, '/issues', {
      method: 'POST',
      body: JSON.stringify({
        title: `🚨 [Otomasyon Uyarı] ${title}`,
        body,
        labels: [ALERT_LABEL],
      }),
    });
    if (created.ok && created.data?.number) {
      console.log(`🚨 Acil uyarı GitHub Issue açıldı: #${created.data.number}`);
      return { reported: true, issueNumber: created.data.number };
    }
  } catch (err) {
    console.warn(`⚠️ Issue uyarısı gönderilemedi: ${err.message}`);
  }
  return { reported: false };
}

export async function resolveAutomationIssue({ workflowKey }) {
  const { repo, token } = getRepoConfig();
  if (!token || process.env.DRY_RUN === 'true') return { resolved: false };

  try {
    const listRes = await ghFetch(repo, token, `/issues?state=open&labels=${encodeURIComponent(ALERT_LABEL)}&per_page=30`);
    const openIssues = Array.isArray(listRes.data) ? listRes.data : [];
    const marker = `[otomatik-anahtar:${workflowKey}]`;
    const matching = openIssues.filter((iss) => (iss.body || '').includes(marker));
    for (const iss of matching) {
      await ghFetch(repo, token, `/issues/${iss.number}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body: '✅ İş akışı hatasız şekilde yeniden çalıştı; uyarı otomatik kapatılıyor.' }),
      });
      await ghFetch(repo, token, `/issues/${iss.number}`, {
        method: 'PATCH',
        body: JSON.stringify({ state: 'closed' }),
      });
      console.log(`✅ Açık uyarı Issue #${iss.number} otomatik kapatıldı.`);
    }
    return { resolved: matching.length > 0 };
  } catch {
    return { resolved: false };
  }
}

export async function verifyFacebookTokenHealth({ pageId, token, workflowKey = 'token-health', runId = '' }) {
  if (!pageId || !token || process.env.DRY_RUN === 'true') return true;
  try {
    const res = await fetch(
      `https://graph.facebook.com/v22.0/${encodeURIComponent(pageId)}?fields=id,name&access_token=${encodeURIComponent(token)}`,
      { signal: AbortSignal.timeout(8000) }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error || !data.id) {
      const msg = data?.error?.message || `HTTP ${res.status}`;
      await reportAutomationIssue({
        workflowKey,
        title: 'Facebook Sayfa Jetonu Geçersiz veya Süresi Dolmuş',
        errorMessage: `FB_PAGE_ACCESS_TOKEN doğrulanamadı: ${msg}`,
        runId,
      });
      return false;
    }
    await resolveAutomationIssue({ workflowKey });
    return true;
  } catch (err) {
    console.warn(`⚠️ Token sağlık kontrolü geçici hata: ${err.message}`);
    return true;
  }
}
