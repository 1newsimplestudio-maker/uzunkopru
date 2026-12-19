#!/usr/bin/env python3
"""Haftalık Facebook Sayfa Performansı & Haber Bülteni Özeti E-Postası (Pazar 20:00)."""

from __future__ import annotations

import datetime as dt
import html
import json
import os
import smtplib
import ssl
import urllib.error
import urllib.parse
import urllib.request
from email.message import EmailMessage
from pathlib import Path
from typing import Any

GRAPH_VERSION = "v22.0"
REPO_ROOT = Path(__file__).resolve().parent.parent


def fetch_json(url: str, timeout: int = 20) -> tuple[int, Any]:
    req = urllib.request.Request(url, headers={"User-Agent": "Uzunkopru-WeeklyInsights/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8", errors="replace"))
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", errors="replace")
        try:
            return exc.code, json.loads(raw)
        except Exception:
            return exc.code, {"error": {"message": raw[:200]}}


def parse_fb_time(val: str) -> dt.datetime | None:
    if not val:
        return None
    norm = val.strip()
    if len(norm) >= 5 and norm[-5] in ("+", "-") and norm[-2:].isdigit() and norm[-3] != ":":
        norm = norm[:-2] + ":" + norm[-2:]
    try:
        return dt.datetime.fromisoformat(norm).astimezone(dt.timezone.utc)
    except Exception:
        return None


def main() -> int:
    page_id = (os.getenv("FB_PAGE_ID") or "").strip()
    fb_token = (os.getenv("FB_PAGE_ACCESS_TOKEN") or "").strip()
    to_email = (os.getenv("NOTIFY_EMAIL") or "").strip()
    smtp_pass = (os.getenv("SMTP_PASS") or "").strip()
    smtp_user = (os.getenv("SMTP_USER") or to_email).strip()
    smtp_host = (os.getenv("SMTP_HOST") or ("smtp.gmail.com" if smtp_user.endswith("@gmail.com") else "")).strip()
    smtp_port = int(os.getenv("SMTP_PORT") or "465")
    dry_run = os.getenv("DRY_RUN", "false").lower() == "true"

    if not page_id or not fb_token:
        raise RuntimeError("FB_PAGE_ID veya FB_PAGE_ACCESS_TOKEN eksik!")

    # 1. Sayfa profil özeti
    _, page_info = fetch_json(
        f"https://graph.facebook.com/{GRAPH_VERSION}/{urllib.parse.quote(page_id)}"
        f"?fields=name,fan_count,followers_count&access_token={urllib.parse.quote(fb_token)}"
    )
    page_name = page_info.get("name") or "Uzunköprü'de Yaşam"
    fans = page_info.get("fan_count")
    followers = page_info.get("followers_count")

    # 2. Son 7 gün gönderi etkileşimleri
    cutoff = dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=7)
    _, posts_resp = fetch_json(
        f"https://graph.facebook.com/{GRAPH_VERSION}/{urllib.parse.quote(page_id)}/posts"
        f"?fields=id,message,created_time,permalink_url,shares,reactions.summary(true),comments.summary(true)&limit=60"
        f"&access_token={urllib.parse.quote(fb_token)}"
    )
    raw_posts = posts_resp.get("data") if isinstance(posts_resp, dict) else []
    week_posts: list[dict[str, Any]] = []
    for p in raw_posts or []:
        ts = parse_fb_time(p.get("created_time", ""))
        if not ts or ts < cutoff:
            continue
        reactions = int(((p.get("reactions") or {}).get("summary") or {}).get("total_count") or 0)
        comments = int(((p.get("comments") or {}).get("summary") or {}).get("total_count") or 0)
        shares = int((p.get("shares") or {}).get("count") or 0)
        score = reactions + comments * 2 + shares * 3
        msg = " ".join(str(p.get("message") or "").split())
        week_posts.append(
            {
                "id": p.get("id", ""),
                "snippet": (msg[:115] + "…") if len(msg) > 115 else (msg or "(Görsel Paylaşım)"),
                "url": p.get("permalink_url") or f"https://www.facebook.com/{p.get('id', '')}",
                "reactions": reactions,
                "comments": comments,
                "shares": shares,
                "total_eng": reactions + comments + shares,
                "score": score,
            }
        )

    total_reactions = sum(p["reactions"] for p in week_posts)
    total_comments = sum(p["comments"] for p in week_posts)
    total_shares = sum(p["shares"] for p in week_posts)
    top_posts = sorted(week_posts, key=lambda x: x["score"], reverse=True)[:3]

    # 3. Opsiyonel Page Insights (izin varsa)
    insights_rows: list[str] = []
    st_ins, ins_resp = fetch_json(
        f"https://graph.facebook.com/{GRAPH_VERSION}/{urllib.parse.quote(page_id)}/insights"
        f"?metric=page_impressions_unique,page_post_engagements&period=week&access_token={urllib.parse.quote(fb_token)}"
    )
    if st_ins == 200 and isinstance(ins_resp, dict) and ins_resp.get("data"):
        for item in ins_resp["data"]:
            vals = item.get("values") or []
            if vals:
                latest_val = vals[-1].get("value")
                label = "Haftalık Tekil Erişim" if "impressions" in item.get("name", "") else "Haftalık Sayfa Etkileşimi"
                insights_rows.append(f"<li><strong>{label}:</strong> {latest_val}</li>")

    # 4. Depo haber hafızası (son 7 gün istatistiği)
    news_published = 0
    news_skipped = 0
    news_original_photo = 0
    hist_path = REPO_ROOT / "data" / "published-news.json"
    if hist_path.exists():
        try:
            hist = json.loads(hist_path.read_text(encoding="utf-8"))
            for row in hist.get("published", []):
                pts = parse_fb_time(row.get("publishedAt", ""))
                if not pts or pts < cutoff:
                    continue
                if row.get("cardTitle") == "SKIPPED":
                    news_skipped += 1
                else:
                    news_published += 1
                    if row.get("visualMode") == "original_photo":
                        news_original_photo += 1
        except Exception:
            pass

    tr_now = (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=3)).strftime("%d.%m.%Y %H:%M TR")
    follower_line = f"{followers:,}".replace(",", ".") if isinstance(followers, int) else "-"
    fan_line = f"{fans:,}".replace(",", ".") if isinstance(fans, int) else "-"

    top_html = "".join(
        f"""
        <li style="margin-bottom:10px;padding:10px 12px;background:#f8fafc;border-radius:8px;border:1px solid #e2e8f0;">
          <div style="font-weight:600;color:#0f172a;">{html.escape(p['snippet'])}</div>
          <div style="font-size:12px;color:#475569;margin-top:4px;">
            👍 {p['reactions']} Beğeni &nbsp;•&nbsp; 💬 {p['comments']} Yorum &nbsp;•&nbsp; 🔁 {p['shares']} Paylaşım
            &nbsp;|&nbsp; <a href="{html.escape(p['url'])}" style="color:#2563eb;text-decoration:none;">Gönderiyi Aç</a>
          </div>
        </li>
        """
        for p in top_posts
    ) or "<li>Bu hafta değerlendirilecek gönderi bulunamadı.</li>"

    html_body = f"""
    <div style="font-family:Segoe UI,Arial,sans-serif;max-width:660px;margin:0 auto;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
      <div style="background:#0b2d4b;color:#ffffff;padding:20px 24px;">
        <div style="font-size:12px;letter-spacing:1.2px;text-transform:uppercase;color:#f5c862;">{html.escape(page_name)} • Haftalık Karne</div>
        <h2 style="margin:6px 0 0;font-size:20px;">📊 Son 7 Gün Performans Özeti</h2>
        <div style="font-size:12px;color:#cbd5e1;margin-top:4px;">Rapor Zamanı: {tr_now}</div>
      </div>
      <div style="padding:22px 24px;background:#ffffff;color:#1e293b;font-size:14px;line-height:1.6;">
        <h3 style="margin:0 0 10px;font-size:16px;color:#0b2d4b;">Sayfa &amp; Etkileşim Özeti</h3>
        <ul style="margin:0 0 18px;padding-left:20px;">
          <li><strong>Takipçi / Beğeni:</strong> {follower_line} takipçi ({fan_line} beğeni)</li>
          <li><strong>Son 7 Gün Paylaşılan Gönderi:</strong> {len(week_posts)} adet</li>
          <li><strong>Toplam Etkileşim:</strong> 👍 {total_reactions} beğeni &nbsp;•&nbsp; 💬 {total_comments} yorum &nbsp;•&nbsp; 🔁 {total_shares} paylaşım</li>
          {''.join(insights_rows)}
        </ul>

        <h3 style="margin:0 0 10px;font-size:16px;color:#0b2d4b;">Haber Filtresi İstatistikleri (Son 7 Gün)</h3>
        <ul style="margin:0 0 18px;padding-left:20px;">
          <li><strong>Yayına Alınan Haber:</strong> {news_published} (Orijinal fotoğraflı: {news_original_photo})</li>
          <li><strong>Kalite / Mükerrer Filtresinden Elenen:</strong> {news_skipped}</li>
        </ul>

        <h3 style="margin:0 0 10px;font-size:16px;color:#0b2d4b;">Haftanın En Çok Etkileşim Alan 3 Gönderisi</h3>
        <ol style="margin:0;padding-left:20px;list-style:none;">
          {top_html}
        </ol>
      </div>
      <div style="background:#f8fafc;padding:12px 24px;font-size:12px;color:#64748b;">
        Uzunköprü'de Yaşam • Pazar Akşamı Otomatik Performans Raporu
      </div>
    </div>
    """

    subject = f"📊 [Haftalık Özet] {page_name} — {len(week_posts)} Gönderi, {total_reactions + total_comments + total_shares} Etkileşim"
    print(f"📊 Haftalık özet hazır: {len(week_posts)} gönderi | Takipçi={follower_line} | Reaksiyon={total_reactions} Yorum={total_comments} Paylaşım={total_shares}")

    if dry_run:
        print(f"[DRY RUN] E-posta atlandı -> Kime: {to_email or '(tanımsız)'} | Konu: {subject}")
        return 0

    if not to_email or not smtp_user or not smtp_pass or not smtp_host:
        raise RuntimeError("NOTIFY_EMAIL / SMTP_USER / SMTP_PASS eksik!")

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = f"Uzunkopru Rapor <{smtp_user}>"
    msg["To"] = to_email
    msg.set_content(f"{page_name} Son 7 Gün: {len(week_posts)} gönderi, {total_reactions} beğeni, {total_comments} yorum, {total_shares} paylaşım.")
    msg.add_alternative(html_body, subtype="html")

    ctx = ssl.create_default_context()
    if smtp_port == 465:
        with smtplib.SMTP_SSL(smtp_host, smtp_port, context=ctx, timeout=20) as srv:
            srv.login(smtp_user, smtp_pass)
            srv.send_message(msg)
    else:
        with smtplib.SMTP(smtp_host, smtp_port, timeout=20) as srv:
            srv.starttls(context=ctx)
            srv.login(smtp_user, smtp_pass)
            srv.send_message(msg)
    print(f"📧 Haftalık performans raporu gönderildi: {to_email}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
