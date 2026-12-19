#!/usr/bin/env python3
"""Uzunkopru Facebook & GitHub Actions Self-Healing Engine.

Runs automatically on workflow failures (or manual workflow_dispatch test).
Classifies errors into:
  1) Unrecoverable external auth/token issues (alerts clearly by email)
  2) Transient network/API/rate-limit errors (auto-retries workflow)
  3) Corrupted state JSON or git push conflicts (repairs JSON/git & reruns)
  4) Code/selector/parser failures (patches via Groq/OpenRouter/Gemini, validates with
     syntax + DRY_RUN smoke tests before committing, reruns workflow, and emails report)
"""

from __future__ import annotations

import datetime as dt
import io
import json
import os
import re
import smtplib
import ssl
import subprocess
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from email.message import EmailMessage
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
STATE_FILE = REPO_ROOT / "data" / "auto-healer-state.json"

ALLOWED_EDIT_PREFIXES = (
    "api/_lib/",
    "scripts/",
    ".github/workflows/",
)
FORBIDDEN_EDIT_PATHS = {
    "scripts/auto_healer.py",
    ".github/workflows/auto-healer.yml",
}

WORKFLOW_SMOKE_MAP: dict[str, dict[str, Any]] = {
    ".github/workflows/uzunkopru-auto-news.yml": {
        "key": "auto-news",
        "dispatch_workflow": "uzunkopru-auto-news.yml",
        "dispatch_inputs": {"dry_run": "true"},
        "smoke_cmd": ["node", "scripts/auto-news.mjs"],
        "candidate_files": ["scripts/auto-news.mjs", "api/_lib/newsFeed.js", "api/_lib/newsDedupe.js", "api/_lib/newsCard.js"],
    },
    ".github/workflows/daily-weather.yml": {
        "key": "weather",
        "dispatch_workflow": "daily-weather.yml",
        "dispatch_inputs": {"force": "false"},
        "smoke_cmd": ["node", "scripts/daily-tasks.mjs", "weather"],
        "candidate_files": ["scripts/daily-tasks.mjs", "api/_lib/weather.js", "api/_lib/card.js", "api/_lib/weatherVideo.js"],
    },
    ".github/workflows/daily-pharmacy.yml": {
        "key": "pharmacy",
        "dispatch_workflow": "daily-pharmacy.yml",
        "dispatch_inputs": {"force": "false"},
        "smoke_cmd": ["node", "scripts/daily-tasks.mjs", "pharmacy"],
        "candidate_files": ["scripts/daily-tasks.mjs", "api/_lib/pharmacy.js", "api/_lib/pharmacyCard.js", "api/_lib/weatherVideo.js"],
    },
    ".github/workflows/daily-special-day.yml": {
        "key": "special-day",
        "dispatch_workflow": "daily-special-day.yml",
        "dispatch_inputs": {"dry_run": "true"},
        "smoke_cmd": ["node", "scripts/daily-tasks.mjs", "special"],
        "candidate_files": ["scripts/daily-tasks.mjs", "api/_lib/specialDays.js"],
    },
    ".github/workflows/daily-digest.yml": {
        "key": "daily-digest",
        "dispatch_workflow": "daily-digest.yml",
        "dispatch_inputs": {"dry_run": "true"},
        "smoke_cmd": ["node", "scripts/daily-tasks.mjs", "digest"],
        "candidate_files": ["scripts/daily-tasks.mjs", "api/_lib/newsCard.js"],
    },
    ".github/workflows/uzunkopruspor-upcoming.yml": {
        "key": "upcoming",
        "dispatch_workflow": "uzunkopruspor-upcoming.yml",
        "dispatch_inputs": {"force": "false"},
        "smoke_cmd": ["node", "scripts/daily-tasks.mjs", "upcoming"],
        "candidate_files": ["scripts/daily-tasks.mjs", "api/_lib/sport.js", "api/_lib/sportCard.js"],
    },
    ".github/workflows/uzunkopruspor-standings.yml": {
        "key": "standings",
        "dispatch_workflow": "uzunkopruspor-standings.yml",
        "dispatch_inputs": {"force": "false"},
        "smoke_cmd": ["node", "scripts/daily-tasks.mjs", "standings"],
        "candidate_files": ["scripts/daily-tasks.mjs", "api/_lib/sport.js", "api/_lib/sportCard.js"],
    },
    ".github/workflows/uzunkopruspor-match.yml": {
        "key": "sport-match",
        "dispatch_workflow": "uzunkopruspor-match.yml",
        "dispatch_inputs": {"dry_run": "true"},
        "smoke_cmd": [
            "node",
            "--input-type=module",
            "-e",
            "import { fetchUzunkopruGroupData } from './api/_lib/sport.js'; await fetchUzunkopruGroupData();",
        ],
        "candidate_files": ["api/_lib/sport.js", "api/_lib/sportCard.js", ".github/workflows/uzunkopruspor-match.yml"],
    },
    ".github/workflows/deploy-pages.yml": {
        "key": "deploy-pages",
        "dispatch_workflow": "deploy-pages.yml",
        "dispatch_inputs": {},
        "smoke_cmd": ["node", "scripts/build-pages.mjs"],
        "candidate_files": ["scripts/build-pages.mjs"],
    },
    ".github/workflows/weekly-weather.yml": {
        "key": "weekly-weather",
        "dispatch_workflow": "weekly-weather.yml",
        "dispatch_inputs": {"dry_run": "true"},
        "smoke_cmd": ["node", "scripts/daily-tasks.mjs", "weekly-weather"],
        "candidate_files": ["scripts/daily-tasks.mjs", "api/_lib/weather.js", "api/_lib/card.js"],
    },
    ".github/workflows/weekly-insights.yml": {
        "key": "weekly-insights",
        "dispatch_workflow": "weekly-insights.yml",
        "dispatch_inputs": {"dry_run": "true"},
        "smoke_cmd": ["python3", "scripts/weekly_insights.py"],
        "candidate_files": ["scripts/weekly_insights.py"],
    },
}

WORKFLOW_NAME_TO_PATH = {
    "Uzunkopru Birlesik Haber & Kurum Takibi": ".github/workflows/uzunkopru-auto-news.yml",
    "Uzunkopru Gunluk Hava Durumu": ".github/workflows/daily-weather.yml",
    "Uzunkopru Gunluk Nobetci Eczane (09:00)": ".github/workflows/daily-pharmacy.yml",
    "Uzunkopru Ozel Gun & Bayramlar (08:30)": ".github/workflows/daily-special-day.yml",
    "Uzunkopru Aksam Gunun Ozeti (21:30)": ".github/workflows/daily-digest.yml",
    "Uzunkopruspor Mac Duyurusu (T-3 ve T-1 Gun • 11:30)": ".github/workflows/uzunkopruspor-upcoming.yml",
    "Uzunkopruspor Haftalik Puan Durumu (Pazartesi 10:00)": ".github/workflows/uzunkopruspor-standings.yml",
    "Uzunkopruspor Mac Sonucu Otomasyonu": ".github/workflows/uzunkopruspor-match.yml",
    "Uzunkopru Arayuz (GitHub Pages)": ".github/workflows/deploy-pages.yml",
    "Uzunkopru Haftalik 5 Gunluk Hava & Tarim (Pazar 19:00)": ".github/workflows/weekly-weather.yml",
    "Uzunkopru Haftalik Performans E-Postasi (Pazar 20:00)": ".github/workflows/weekly-insights.yml",
    "Ozel Yuksek Cozunurluklu Fotograf Paylasimi": ".github/workflows/custom-photo-publish.yml",
}


class SafeRedirectHandler(urllib.request.HTTPRedirectHandler):
    """Strip Authorization header when GitHub redirects log downloads to Azure Blob SAS URLs."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        new_req = super().redirect_request(req, fp, code, msg, headers, newurl)
        if new_req is not None:
            parsed = urllib.parse.urlparse(newurl)
            if parsed.netloc and parsed.netloc != "api.github.com":
                new_req.headers.pop("Authorization", None)
                new_req.unredirected_hdrs.pop("Authorization", None)
        return new_req


REDIRECT_OPENER = urllib.request.build_opener(SafeRedirectHandler)


def utc_now_iso() -> str:
    return dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()


def tr_now_str() -> str:
    tr = dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=3)
    return tr.strftime("%d.%m.%Y %H:%M TR")


def http_request(
    url: str,
    *,
    method: str = "GET",
    headers: dict[str, str] | None = None,
    payload: dict[str, Any] | None = None,
    timeout: int = 25,
) -> tuple[int, bytes]:
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    for k, v in (headers or {}).items():
        req.add_header(k, v)
    try:
        with REDIRECT_OPENER.open(req, timeout=timeout) as resp:
            return resp.status, resp.read()
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read()


class GitHubClient:
    def __init__(self, repo: str, token: str):
        self.repo = repo
        self.token = token.strip()

    def _headers(self) -> dict[str, str]:
        hdr = {
            "Accept": "application/vnd.github+json",
            "User-Agent": "Uzunkopru-AutoHealer/1.0",
            "Content-Type": "application/json",
        }
        if self.token:
            hdr["Authorization"] = f"Bearer {self.token}"
        return hdr

    def api_json(self, endpoint: str, *, method: str = "GET", payload: dict[str, Any] | None = None) -> tuple[int, Any]:
        url = f"https://api.github.com/repos/{self.repo}{endpoint}"
        status, raw = http_request(url, method=method, headers=self._headers(), payload=payload)
        if not raw:
            return status, None
        try:
            return status, json.loads(raw.decode("utf-8", errors="replace"))
        except json.JSONDecodeError:
            return status, raw.decode("utf-8", errors="replace")

    def download_run_log_excerpt(self, run_id: str) -> str:
        if not run_id:
            return ""
        status, jobs_data = self.api_json(f"/actions/runs/{run_id}/jobs")
        failed_job_ids: list[tuple[str, str]] = []
        if status == 200 and isinstance(jobs_data, dict):
            for job in jobs_data.get("jobs", []):
                if job.get("conclusion") == "failure":
                    failed_job_ids.append((str(job["id"]), str(job.get("name", "job"))))

        chunks: list[str] = []
        for job_id, job_name in failed_job_ids[:2]:
            st, raw = http_request(
                f"https://api.github.com/repos/{self.repo}/actions/jobs/{job_id}/logs",
                headers=self._headers(),
                timeout=30,
            )
            if st == 200 and raw:
                text = raw.decode("utf-8", errors="replace")
                chunks.append(f"--- JOB: {job_name} ---\n" + extract_error_lines(text))

        if not chunks:
            st, raw = http_request(
                f"https://api.github.com/repos/{self.repo}/actions/runs/{run_id}/logs",
                headers=self._headers(),
                timeout=35,
            )
            if st == 200 and raw:
                try:
                    with zipfile.ZipFile(io.BytesIO(raw)) as zf:
                        for name in zf.namelist():
                            content = zf.read(name).decode("utf-8", errors="replace")
                            if any(tok in content for tok in ("##[error]", "❌", "Error:", "TypeError:", "SyntaxError:")):
                                chunks.append(f"--- ZIP: {name} ---\n" + extract_error_lines(content))
                                if len(chunks) >= 2:
                                    break
                except zipfile.BadZipFile:
                    chunks.append(extract_error_lines(raw.decode("utf-8", errors="replace")))

        return "\n\n".join(chunks)[:12000]

    def rerun_or_dispatch(self, run_id: str, wf_path: str, dry_run: bool) -> tuple[bool, str]:
        if dry_run:
            return True, "[DRY RUN] İş akışı yeniden tetikleme simüle edildi."
        if run_id:
            st, data = self.api_json(f"/actions/runs/{run_id}/rerun-failed-jobs", method="POST")
            if st in (201, 204):
                return True, f"Başarısız iş akışı yeniden başlatıldı (Run #{run_id})."
        wf_file = Path(wf_path).name if wf_path else ""
        if wf_file:
            meta = WORKFLOW_SMOKE_MAP.get(wf_path, {})
            inputs = {k: v for k, v in (meta.get("dispatch_inputs") or {}).items() if k != "dry_run"}
            st2, _ = self.api_json(
                f"/actions/workflows/{urllib.parse.quote(wf_file)}/dispatches",
                method="POST",
                payload={"ref": "main", **({"inputs": inputs} if inputs else {})},
            )
            if st2 in (201, 204):
                return True, f"Workflow sıfırdan tetiklendi ({wf_file})."
        return False, "Workflow otomatik yeniden tetiklenemedi."

    def update_open_alert_issue(self, workflow_key: str, comment: str, close_issue: bool = False) -> None:
        if not self.token:
            return
        st, issues = self.api_json("/issues?state=open&labels=otomasyon-uyari&per_page=30")
        if st != 200 or not isinstance(issues, list):
            return
        marker = f"[otomatik-anahtar:{workflow_key}]"
        for iss in issues:
            body = iss.get("body") or ""
            if marker in body or workflow_key in (iss.get("title") or "").lower():
                num = iss["number"]
                self.api_json(f"/issues/{num}/comments", method="POST", payload={"body": comment})
                if close_issue:
                    self.api_json(f"/issues/{num}", method="PATCH", payload={"state": "closed"})


def extract_error_lines(log_text: str) -> str:
    lines = log_text.splitlines()
    hit_indices = [
        idx
        for idx, line in enumerate(lines)
        if any(
            k in line
            for k in (
                "##[error]",
                "❌",
                "Error:",
                "TypeError:",
                "ReferenceError:",
                "SyntaxError:",
                "ETIMEDOUT",
                "ECONNRESET",
                "fetch failed",
                "HTTP 4",
                "HTTP 5",
                "Process completed with exit code",
            )
        )
    ]
    if not hit_indices:
        return "\n".join(lines[-80:])
    selected: set[int] = set()
    for idx in hit_indices[-12:]:
        for j in range(max(0, idx - 4), min(len(lines), idx + 8)):
            selected.add(j)
    return "\n".join(lines[i] for i in sorted(selected))


def load_state() -> dict[str, Any]:
    if STATE_FILE.exists():
        try:
            data = json.loads(STATE_FILE.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                data.setdefault("attempts", {})
                data.setdefault("history", [])
                return data
        except Exception:
            pass
    return {"attempts": {}, "history": []}


def save_state(state: dict[str, Any]) -> None:
    STATE_FILE.parent.mkdir(parents=True, exist_ok=True)
    state["history"] = (state.get("history") or [])[-50:]
    STATE_FILE.write_text(json.dumps(state, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def check_and_record_cooldown(state: dict[str, Any], key: str, max_in_6h: int = 2) -> bool:
    cutoff = dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=6)
    kept: list[str] = []
    for ts in state.get("attempts", {}).get(key, []):
        try:
            parsed = dt.datetime.fromisoformat(ts)
            if parsed.tzinfo is None:
                parsed = parsed.replace(tzinfo=dt.timezone.utc)
            if parsed > cutoff:
                kept.append(ts)
        except Exception:
            continue
    state.setdefault("attempts", {})[key] = kept
    if len(kept) >= max_in_6h:
        return False
    kept.append(utc_now_iso())
    return True


def classify_error(log_excerpt: str) -> str:
    low = log_excerpt.lower()
    auth_markers = (
        "error validating access token",
        "session has expired",
        "oauthexception",
        "fb_page_access_token doğrulanamadı",
        "invalid oauth access token",
        "invalid api key",
        "incorrect api key provided",
    )
    if any(m in low for m in auth_markers):
        return "UNRECOVERABLE_SECRET"

    state_markers = (
        "unexpected end of json",
        "json.parse",
        "data/published-news.json",
        "data/last-published-match.json",
        "failed to push some refs",
        "non-fast-forward",
        "could not apply",
        "merge_head",
    )
    if any(m in low for m in state_markers) or ("unexpected token" in low and "json" in low):
        return "STATE_OR_GIT_REPAIR"

    transient_markers = (
        "etimedout",
        "econnreset",
        "econnrefused",
        "eai_again",
        "enotfound",
        "socket hang up",
        "aborterror",
        "the operation was aborted",
        "too many requests",
        "429",
        "502 bad gateway",
        "503 service unavailable",
        "504 gateway timeout",
        "runner.provisioner",
        "navigation timeout",
        "fetch failed",
    )
    if any(m in low for m in transient_markers):
        return "TRANSIENT_RETRY"

    return "AI_CODE_HEAL"


def repair_json_and_git(dry_run: bool) -> tuple[bool, list[str]]:
    repaired: list[str] = []
    defaults: dict[str, Any] = {
        "data/published-news.json": {"published": [], "usedImageHashes": [], "usedImageUrls": []},
        "data/last-published-match.json": {"publishedMatchIds": [], "lastUpdated": None},
    }
    for rel, fallback in defaults.items():
        path = REPO_ROOT / rel
        if not path.exists():
            continue
        raw = path.read_text(encoding="utf-8-sig", errors="replace")
        cleaned = re.sub(r"<<<<<<<[\s\S]*?=======\s*", "", raw)
        cleaned = re.sub(r">>>>>>>[^\n]*\n?", "", cleaned)
        try:
            obj = json.loads(cleaned)
            if cleaned != raw or raw.startswith("\ufeff"):
                if not dry_run:
                    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
                repaired.append(f"{rel} (çakışma/BOM temizlendi)")
        except json.JSONDecodeError:
            if not dry_run:
                path.write_text(json.dumps(fallback, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            repaired.append(f"{rel} (bozuk JSON güvenli varsayılana onarıldı)")
    return len(repaired) > 0, repaired


def run_cmd(cmd: list[str], extra_env: dict[str, str] | None = None, timeout: int = 90) -> tuple[int, str]:
    env = os.environ.copy()
    if extra_env:
        env.update(extra_env)
    proc = subprocess.run(
        cmd,
        cwd=str(REPO_ROOT),
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout,
    )
    output = (proc.stdout or "") + ("\n" + proc.stderr if proc.stderr else "")
    return proc.returncode, output.strip()


def is_safe_repo_path(rel_path: str) -> bool:
    norm = rel_path.replace("\\", "/").lstrip("./")
    if norm in FORBIDDEN_EDIT_PATHS or ".." in norm:
        return False
    return any(norm.startswith(p) for p in ALLOWED_EDIT_PREFIXES) and (REPO_ROOT / norm).is_file()


def gather_code_context(wf_path: str, log_excerpt: str) -> dict[str, str]:
    files: list[str] = []
    for match in re.findall(r"((?:api/_lib|scripts|\.github/workflows)/[A-Za-z0-9_.\-/]+)", log_excerpt):
        if match not in files and is_safe_repo_path(match):
            files.append(match)
    for cand in (WORKFLOW_SMOKE_MAP.get(wf_path, {}).get("candidate_files") or []):
        if cand not in files and is_safe_repo_path(cand):
            files.append(cand)
        if len(files) >= 3:
            break

    context: dict[str, str] = {}
    for rel in files[:2]:
        txt = (REPO_ROOT / rel).read_text(encoding="utf-8", errors="replace")
        context[rel] = txt if len(txt) <= 4800 else f"{txt[:2200]}\n/* ... orta kısım kısaltıldı ... */\n{txt[-2500:]}"
    return context


def _parse_json_response(raw_text: str) -> dict[str, Any]:
    cleaned = raw_text.strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned).strip()
    if not cleaned.startswith("{"):
        m = re.search(r"\{[\s\S]*\}", cleaned)
        if m:
            cleaned = m.group(0)
    return json.loads(cleaned)


def call_ai_patch(wf_name: str, wf_path: str, log_excerpt: str, code_ctx: dict[str, str]) -> tuple[dict[str, Any] | None, str]:
    files_blob = "\n\n".join(f"=== FILE: {k} ===\n{v}" for k, v in code_ctx.items())
    prompt = f"""Sen kıdemli bir otomasyon ve Node.js/GitHub Actions bakım mühendisisin.
Görev: Aşağıdaki başarısız otomasyon logunu incele ve mümkünse tek bir küçük, güvenli kod düzeltmesi üret.

İş Akışı: {wf_name} ({wf_path})
Hata Logu:
{log_excerpt[:3500]}

İlgili Dosyalar:
{files_blob[:9500]}

SADECE geçerli bir JSON nesnesi döndür (markdown veya açıklama ekleme):
{{
  "can_fix": true,
  "root_cause_tr": "Sorunun 1-2 cümlelik net Türkçe özeti",
  "fix_summary_tr": "Yapılan düzeltmenin 1-2 cümlelik net Türkçe özeti",
  "edits": [
    {{
      "file": "api/_lib/ornek.js",
      "search": "dosyada birebir geçen tam kod parçası",
      "replace": "yerine yazılacak düzeltilmiş kod parçası"
    }}
  ]
}}
Kurallar:
- Yalnızca yukarıda verilen mevcut dosyalara dokun.
- Emin değilsen veya sorun dış API/token kaynaklıysa "can_fix": false döndür ve "edits": [] bırak.
- "search" alanı dosyadaki mevcut metinle birebir aynı olmalı.
"""

    groq_key = (os.getenv("GROQ_API_KEY") or "").strip()
    openrouter_key = (os.getenv("OPENROUTER_API_KEY") or "").strip()
    gemini_keys = [
        k.strip()
        for k in ((os.getenv("GEMINI_API_KEY") or "").split(",") + (os.getenv("GEMINI_FB_API_KEY") or "").split(","))
        if k.strip()
    ]

    providers: list[tuple[str, str, str, str, bool]] = []
    if groq_key:
        for m in ("openai/gpt-oss-120b", "qwen/qwen3.8-27b", "llama-3.3-70b-versatile"):
            providers.append((f"Groq:{m}", "https://api.groq.com/openai/v1/chat/completions", groq_key, m, True))
    if openrouter_key:
        for m in ("google/gemma-4-31b-it:free", "google/gemma-4-26b-a4b-it:free", "openrouter/free"):
            providers.append((f"OpenRouter:{m}", "https://openrouter.ai/api/v1/chat/completions", openrouter_key, m, False))

    for name, url, key, model, use_json_mode in providers:
        body: dict[str, Any] = {
            "model": model,
            "temperature": 0.1,
            "messages": [{"role": "user", "content": prompt}],
        }
        if use_json_mode:
            body["response_format"] = {"type": "json_object"}
        st, raw = http_request(
            url,
            method="POST",
            headers={
                "Authorization": f"Bearer {key}",
                "Content-Type": "application/json",
                "User-Agent": "Uzunkopru-AutoHealer/1.0",
            },
            payload=body,
            timeout=45,
        )
        if st == 200:
            try:
                content = json.loads(raw.decode("utf-8"))["choices"][0]["message"]["content"]
                return _parse_json_response(content), name
            except Exception as exc:
                print(f"⚠️ {name} JSON ayrıştırma uyarısı: {exc}")
                continue
        err_snip = raw.decode("utf-8", errors="replace")[:160].replace("\n", " ")
        print(f"⚠️ {name} HTTP {st}: {err_snip}")

    for gkey in dict.fromkeys(gemini_keys):
        for gmodel in ("gemini-2.5-flash", "gemini-3.5-flash-lite", "gemini-2.0-flash"):
            st, raw = http_request(
                f"https://generativelanguage.googleapis.com/v1beta/models/{gmodel}:generateContent?key={urllib.parse.quote(gkey)}",
                method="POST",
                headers={
                    "Content-Type": "application/json",
                    "User-Agent": "Uzunkopru-AutoHealer/1.0",
                },
                payload={
                    "contents": [{"role": "user", "parts": [{"text": prompt}]}],
                    "generationConfig": {"temperature": 0.1, "responseMimeType": "application/json"},
                },
                timeout=45,
            )
            if st == 200:
                try:
                    txt = json.loads(raw.decode("utf-8"))["candidates"][0]["content"]["parts"][0]["text"]
                    return _parse_json_response(txt), f"Gemini:{gmodel}"
                except Exception as exc:
                    print(f"⚠️ Gemini:{gmodel} JSON ayrıştırma uyarısı: {exc}")
                    continue
            err_snip = raw.decode("utf-8", errors="replace")[:160].replace("\n", " ")
            print(f"⚠️ Gemini:{gmodel} HTTP {st}: {err_snip}")

    return None, "none"


def apply_and_verify_patch(wf_path: str, edits: list[dict[str, Any]], dry_run: bool) -> tuple[bool, list[str], str]:
    if not edits:
        return False, [], "Düzenleme listesi boş."

    backups: dict[Path, str] = {}
    edited_rel: list[str] = []
    try:
        for edit in edits:
            rel = str(edit.get("file", "")).replace("\\", "/").lstrip("./")
            search = str(edit.get("search", ""))
            replace = str(edit.get("replace", ""))
            if not is_safe_repo_path(rel) or not search:
                raise ValueError(f"Güvenli olmayan veya geçersiz hedef dosya: {rel}")
            target = REPO_ROOT / rel
            original = target.read_text(encoding="utf-8")
            if search not in original:
                raise ValueError(f"Aranan kod bloğu {rel} içinde bulunamadı.")
            backups.setdefault(target, original)
            target.write_text(original.replace(search, replace, 1), encoding="utf-8")
            if rel not in edited_rel:
                edited_rel.append(rel)

        for rel in edited_rel:
            if rel.endswith((".js", ".mjs")):
                rc, out = run_cmd(["node", "--check", rel], timeout=20)
                if rc != 0:
                    raise RuntimeError(f"Sözdizimi hatası ({rel}): {out[:400]}")

        smoke = WORKFLOW_SMOKE_MAP.get(wf_path, {}).get("smoke_cmd")
        if smoke:
            rc, out = run_cmd(smoke, extra_env={"DRY_RUN": "true"}, timeout=90)
            if rc != 0:
                raise RuntimeError(f"DRY_RUN testi başarısız: {out[-500:]}")

        if dry_run:
            for p, orig in backups.items():
                p.write_text(orig, encoding="utf-8")
        return True, edited_rel, "Sözdizimi ve DRY_RUN doğrulaması başarıyla geçti."
    except Exception as exc:
        for p, orig in backups.items():
            p.write_text(orig, encoding="utf-8")
        return False, [], str(exc)


def git_commit_and_push(paths: list[str], message: str, dry_run: bool) -> bool:
    if dry_run or not paths:
        return True
    run_cmd(["git", "config", "user.name", "uzunkopru-auto-healer[bot]"])
    run_cmd(["git", "config", "user.email", "actions@users.noreply.github.com"])
    rc_add, _ = run_cmd(["git", "add", *paths])
    if rc_add != 0:
        return False
    rc_diff, _ = run_cmd(["git", "diff", "--cached", "--quiet"])
    if rc_diff == 0:
        return True
    rc_cm, out_cm = run_cmd(["git", "commit", "-m", message])
    if rc_cm != 0:
        print(f"Git commit hatası: {out_cm}")
        return False
    run_cmd(["git", "pull", "--rebase", "origin", "main"])
    rc_push, out_push = run_cmd(["git", "push", "origin", "main"])
    if rc_push != 0:
        print(f"Git push hatası: {out_push}")
        return False
    return True


def send_report_email(
    *,
    subject: str,
    status_badge: str,
    workflow_name: str,
    run_url: str,
    root_cause_tr: str,
    action_taken_tr: str,
    verification_tr: str,
    dry_run: bool,
) -> bool:
    to_email = (os.getenv("NOTIFY_EMAIL") or "").strip()
    smtp_pass = (os.getenv("SMTP_PASS") or "").strip()
    smtp_user = (os.getenv("SMTP_USER") or to_email).strip()
    smtp_host = (os.getenv("SMTP_HOST") or ("smtp.gmail.com" if smtp_user.endswith("@gmail.com") else "")).strip()
    smtp_port = int(os.getenv("SMTP_PORT") or "465")

    if not to_email or not smtp_user or not smtp_pass or not smtp_host:
        print("ℹ️ E-posta gizli anahtarları (NOTIFY_EMAIL / SMTP_USER / SMTP_PASS) henüz tanımlı değil; e-posta adımı atlandı.")
        return False

    html_body = f"""
    <div style="font-family:Segoe UI,Arial,sans-serif;max-width:640px;margin:0 auto;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <div style="background:#0f172a;color:#ffffff;padding:18px 22px;">
        <div style="font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#93c5fd;">Uzunköprü'de Yaşam • Otomatik Bakım Raporu</div>
        <h2 style="margin:6px 0 0;font-size:19px;">{status_badge} — {workflow_name}</h2>
      </div>
      <div style="padding:20px 22px;background:#ffffff;color:#1e293b;line-height:1.55;font-size:14px;">
        <p><strong>Zaman:</strong> {tr_now_str()}</p>
        <p><strong>Tespit Edilen Sorun:</strong><br>{root_cause_tr}</p>
        <p><strong>Yapılan Otomatik İşlem:</strong><br>{action_taken_tr}</p>
        <p><strong>Doğrulama &amp; Sonuç:</strong><br>{verification_tr}</p>
        <p style="margin-top:18px;"><a href="{run_url}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:600;">GitHub Çalışma Kaydını Gör</a></p>
      </div>
      <div style="background:#f8fafc;padding:12px 22px;font-size:12px;color:#64748b;">
        Bu e-posta yalnızca sistemde bir hata tespit edildiğinde otomatik olarak gönderilir.
      </div>
    </div>
    """

    if dry_run:
        print(f"[DRY RUN] E-posta hazırlandı -> Kime: {to_email} | Konu: {subject}")
        return True

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = f"Uzunkopru Otomasyon <{smtp_user}>"
    msg["To"] = to_email
    msg.set_content(f"{status_badge} - {workflow_name}\n\nSorun: {root_cause_tr}\nIslem: {action_taken_tr}\nSonuc: {verification_tr}\nKayit: {run_url}")
    msg.add_alternative(html_body, subtype="html")

    context = ssl.create_default_context()
    if smtp_port == 465:
        with smtplib.SMTP_SSL(smtp_host, smtp_port, context=context, timeout=20) as server:
            server.login(smtp_user, smtp_pass)
            server.send_message(msg)
    else:
        with smtplib.SMTP(smtp_host, smtp_port, timeout=20) as server:
            server.starttls(context=context)
            server.login(smtp_user, smtp_pass)
            server.send_message(msg)
    print(f"📧 Bilgilendirme e-postası gönderildi: {to_email}")
    return True


def main() -> int:
    repo = (os.getenv("GITHUB_REPOSITORY") or "1newsimplestudio-maker/uzunkopru").strip()
    token = (os.getenv("GITHUB_TOKEN") or "").strip()
    run_id = (os.getenv("FAILED_RUN_ID") or "").strip()
    wf_name = (os.getenv("FAILED_WORKFLOW_NAME") or "Bilinmeyen İş Akışı").strip()
    wf_path = (os.getenv("FAILED_WORKFLOW_PATH") or WORKFLOW_NAME_TO_PATH.get(wf_name, "")).strip()
    sim_error = (os.getenv("SIMULATE_ERROR") or "").strip()
    dry_run = os.getenv("DRY_RUN", "false").lower() == "true"
    test_email_only = os.getenv("TEST_EMAIL_ONLY", "false").lower() == "true"

    if test_email_only:
        sent = send_report_email(
            subject="✅ [Aktif] Uzunköprü'de Yaşam — Otomatik Onarım E-Posta Sistemi Hazır",
            status_badge="✅ E-Posta Bildirimi Doğrulandı",
            workflow_name="Python Otomatik Onarım (Self-Healer)",
            run_url=f"https://github.com/{repo}/actions",
            root_cause_tr="Kurulum doğrulama testi çalıştırıldı (herhangi bir sistem hatası yoktur).",
            action_taken_tr="Gmail SMTP bağlantısı doğrulandı ve otomatik hata/onarım bildirim hattı devreye alındı.",
            verification_tr="Bundan sonra yalnızca bir iş akışı hata verdiğinde otomatik onarım sonucu e-posta ile iletilecektir.",
            dry_run=dry_run,
        )
        return 0 if sent else 1

    gh = GitHubClient(repo, token)
    if run_id:
        st, run_info = gh.api_json(f"/actions/runs/{run_id}")
        if st == 200 and isinstance(run_info, dict):
            wf_name = run_info.get("name") or wf_name
            wf_path = run_info.get("path") or WORKFLOW_NAME_TO_PATH.get(wf_name, wf_path)

    meta = WORKFLOW_SMOKE_MAP.get(wf_path, {})
    wf_key = meta.get("key") or re.sub(r"[^a-z0-9-]+", "-", wf_name.lower()).strip("-") or "general"
    run_url = f"https://github.com/{repo}/actions/runs/{run_id}" if run_id else f"https://github.com/{repo}/actions"

    state = load_state()
    if not dry_run and not check_and_record_cooldown(state, wf_key):
        print(f"⏳ Cooldown aktif ({wf_key}): Son 6 saatte azami otomatik onarım sınırına ulaşıldı.")
        send_report_email(
            subject=f"⚠️ [Beklemede] {wf_name} sık hata veriyor",
            status_badge="⏸️ Cooldown Devrede",
            workflow_name=wf_name,
            run_url=run_url,
            root_cause_tr="Son 6 saat içinde aynı iş akışı için 2 kez otomatik onarım denendi ancak hata devam etti.",
            action_taken_tr="Sonsuz döngü ve kota tüketimini önlemek amacıyla otomatik yeniden deneme geçici olarak durduruldu.",
            verification_tr="GitHub çalışma kaydını kontrol etmeniz önerilir.",
            dry_run=False,
        )
        return 0

    log_excerpt = sim_error if sim_error else gh.download_run_log_excerpt(run_id)
    if not log_excerpt:
        log_excerpt = f"Run #{run_id} için ayrıntılı hata satırı okunamadı; iş akışı failure ile sonuçlandı."

    category = classify_error(log_excerpt)
    print(f"🩺 Teşhis -> İş akışı: {wf_name} ({wf_key}) | Kategori: {category}")

    root_cause_tr = ""
    action_taken_tr = ""
    verification_tr = ""
    status_badge = ""
    subject = ""
    changed_files: list[str] = []

    if category == "UNRECOVERABLE_SECRET":
        status_badge = "🔑 Jeton / Yetki Yenileme Gerekli"
        subject = f"🚨 [Acil] {wf_name} — Token/Anahtar Yenilenmeli"
        root_cause_tr = "Facebook Sayfa Jetonu (FB_PAGE_ACCESS_TOKEN) veya harici API anahtarı geçersiz/süresi dolmuş."
        action_taken_tr = "Güvenlik nedeniyle koda müdahale edilmedi; ilgili GitHub Issue kaydına bilgilendirme notu düşüldü."
        verification_tr = "GitHub Repo Settings → Secrets bölümünden geçerli token girildiğinde sistem otomatik normale dönecektir."
        if not dry_run:
            gh.update_open_alert_issue(wf_key, f"🔑 **Auto-Healer Teşhisi:** {root_cause_tr}")

    elif category == "TRANSIENT_RETRY":
        if not dry_run:
            time.sleep(15)
        ok_rerun, rerun_msg = gh.rerun_or_dispatch(run_id, wf_path, dry_run)
        status_badge = "✅ Otomatik Onarıldı (Yeniden Çalıştırıldı)" if ok_rerun else "⚠️ Yeniden Deneme Başarısız"
        subject = f"{'✅' if ok_rerun else '⚠️'} [Otomatik Bakım] {wf_name}"
        root_cause_tr = "Dış sunucuda veya ağ bağlantısında geçici zaman aşımı / hız limiti (ETIMEDOUT / 429 / 5xx) tespit edildi."
        action_taken_tr = rerun_msg
        verification_tr = "Geçici bağlantı hatası olduğu için kod değişikliğine gerek kalmadan görev tekrar sıraya alındı."

    elif category == "STATE_OR_GIT_REPAIR":
        fixed_json, repaired_list = repair_json_and_git(dry_run)
        if fixed_json:
            changed_files.extend(["data/published-news.json", "data/last-published-match.json"])
            pushed = git_commit_and_push(
                [p for p in ("data/published-news.json", "data/last-published-match.json") if (REPO_ROOT / p).exists()],
                f"fix(auto-healer): repair state JSON for {wf_key} [skip ci]",
                dry_run,
            )
            ok_rerun, rerun_msg = gh.rerun_or_dispatch(run_id, wf_path, dry_run) if pushed else (False, "Git push başarısız.")
            status_badge = "✅ State Dosyası Onarıldı" if ok_rerun else "⚠️ Kısmi Onarım"
            subject = f"✅ [Otomatik Onarım] {wf_name} veri dosyası düzeltildi"
            root_cause_tr = "Depodaki JSON durum dosyasında bozulma veya Git çakışması tespit edildi."
            action_taken_tr = f"Onarılan dosyalar: {', '.join(repaired_list)}. {rerun_msg}"
            verification_tr = "JSON bütünlüğü doğrulandı ve iş akışı yeniden tetiklendi."
        else:
            ok_rerun, rerun_msg = gh.rerun_or_dispatch(run_id, wf_path, dry_run)
            status_badge = "✅ Git Senkronizasyonu Yenilendi"
            subject = f"✅ [Otomatik Bakım] {wf_name}"
            root_cause_tr = "Eşzamanlı Git push çakışması tespit edildi."
            action_taken_tr = rerun_msg
            verification_tr = "İş akışı temiz state ile yeniden başlatıldı."

    else:
        code_ctx = gather_code_context(wf_path, log_excerpt)
        ai_plan, ai_provider = call_ai_patch(wf_name, wf_path, log_excerpt, code_ctx)
        print(f"🤖 AI Sağlayıcı: {ai_provider} | can_fix={bool((ai_plan or {}).get('can_fix'))}")
        if ai_plan and ai_plan.get("can_fix") and ai_plan.get("edits"):
            ok_patch, edited, verify_msg = apply_and_verify_patch(wf_path, ai_plan["edits"], dry_run)
            if ok_patch:
                changed_files.extend(edited)
                root_cause_tr = str(ai_plan.get("root_cause_tr") or "Kod/veri çekme katmanında çalışma hatası oluştu.")
                fix_summary = str(ai_plan.get("fix_summary_tr") or f"Düzenlenen dosyalar: {', '.join(edited)}")
                pushed = git_commit_and_push(edited, f"fix(auto-healer): {wf_key} ({ai_provider})", dry_run)
                ok_rerun, rerun_msg = gh.rerun_or_dispatch(run_id, wf_path, dry_run) if pushed else (False, "Git push başarısız.")
                status_badge = f"✅ AI ile Otomatik Onarıldı ({ai_provider})"
                subject = f"✅ [Otomatik Onarım] {wf_name} düzeltildi"
                action_taken_tr = f"{fix_summary}<br><strong>Değişen dosyalar:</strong> {', '.join(edited)}<br>{rerun_msg}"
                verification_tr = verify_msg
                if not dry_run:
                    gh.update_open_alert_issue(
                        wf_key,
                        f"🤖 **Auto-Healer ({ai_provider}) Onarımı Uygulandı:**\n- Sorun: {root_cause_tr}\n- Çözüm: {fix_summary}\n- Doğrulama: {verify_msg}\n- {rerun_msg}",
                    )
            else:
                status_badge = "⚠️ Otomatik Yama Testten Geçemedi"
                subject = f"⚠️ [İnceleme Gerekli] {wf_name} otomatik onarılamadı"
                root_cause_tr = str(ai_plan.get("root_cause_tr") or extract_error_lines(log_excerpt)[-400:])
                action_taken_tr = f"{ai_provider} yama önerdi ancak güvenlik/test aşamasından geçemediği için geri alındı."
                verification_tr = f"Test çıktısı: {verify_msg}"
        else:
            status_badge = "ℹ️ Teşhis Raporu (Otomatik Kod Yaması Yok)"
            subject = f"⚠️ [Otomatik Teşhis] {wf_name} hata verdi"
            root_cause_tr = str((ai_plan or {}).get("root_cause_tr") or f"Log özeti: {log_excerpt[-500:]}")
            action_taken_tr = "Sistem güvenli olmayan bir kod değişikliği riskine karşı dosyaları değiştirmedi."
            verification_tr = "Tekil geçici hata olabilir; sorun sürerse çalışma kaydı incelenmelidir."

    state["history"].append(
        {
            "at": utc_now_iso(),
            "workflow": wf_name,
            "runId": run_id,
            "category": category,
            "status": status_badge,
            "changedFiles": changed_files,
            "dryRun": dry_run,
        }
    )
    if not dry_run:
        save_state(state)
        git_commit_and_push(["data/auto-healer-state.json"], f"chore(auto-healer): update history for {wf_key} [skip ci]", dry_run=False)

    send_report_email(
        subject=subject,
        status_badge=status_badge,
        workflow_name=wf_name,
        run_url=run_url,
        root_cause_tr=root_cause_tr,
        action_taken_tr=action_taken_tr,
        verification_tr=verification_tr,
        dry_run=dry_run,
    )
    print(f"🏁 Auto-Healer tamamlandı: {status_badge}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
