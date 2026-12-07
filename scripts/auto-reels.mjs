// Otomatik 1080x1920 (9:16, 30fps, 15 sn) Facebook Reels Üretim ve Paylaşım Motoru
// %100 gerçek Uzunköprü DSLR fotoğrafları + canlı sayfa kartları + telifsiz akustik yayın müziği kullanır.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const GRAPH_VERSION = 'v22.0';
const WIDTH = 1080;
const HEIGHT = 1920;
const FPS = 30;
const DURATION_SEC = 15;
const TOTAL_FRAMES = FPS * DURATION_SEC; // 450 kare (tam 15.00 sn)

const appUrl = (process.env.APP_URL || 'https://uzunkoprudeyasam.vercel.app').replace(/\/$/, '');
const pageId = process.env.FB_PAGE_ID;
const fbToken = process.env.FB_PAGE_ACCESS_TOKEN;
const reelType = process.env.REEL_TYPE || 'intro'; // 'intro' | 'daily_digest'
const dryRun = process.env.DRY_RUN === 'true';
const outDir = path.resolve(process.env.OUT_DIR || 'out-reels');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findChromeBinary() {
  const candidates = [
    process.env.CHROME_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium-browser',
    '/usr/bin/chromium',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) || null;
}

// 120 BPM (her 3.0 sn sahne geçişi tam 6 vuruşluk ölçü başına oturur) telifsiz, sıcak akustik marimba + pad fon müziği
function generateWarmAcousticWav(filePath, durationSec = DURATION_SEC, style = 'intro') {
  const sampleRate = 44100;
  const totalSamples = Math.floor(sampleRate * durationSec);
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  // 'villages_poll' için Trakya kırsalına yakışan neşeli, aydınlık Sol Majör (G Major / D Major) akustik yürüyüş
  const scenes =
    style === 'villages_poll'
      ? [
          { start: 0, end: 3, bass: 196.0, pad: [392.0, 493.88, 587.33, 739.99], arp: [392.0, 493.88, 587.33, 783.99, 659.25, 587.33] },
          { start: 3, end: 6, bass: 146.83, pad: [293.66, 369.99, 440.0, 659.25], arp: [293.66, 440.0, 587.33, 659.25, 587.33, 440.0] },
          { start: 6, end: 9, bass: 164.81, pad: [329.63, 392.0, 493.88, 587.33], arp: [329.63, 392.0, 493.88, 659.25, 587.33, 493.88] },
          { start: 9, end: 12, bass: 130.81, pad: [261.63, 392.0, 493.88, 587.33], arp: [261.63, 392.0, 523.25, 659.25, 587.33, 493.88] },
          { start: 12, end: 15, bass: 196.0, pad: [392.0, 493.88, 587.33, 880.0], arp: [392.0, 587.33, 783.99, 880.0, 783.99, 987.77] },
        ]
      : [
          { start: 0, end: 3, bass: 174.61, pad: [349.23, 440.0, 523.25, 659.25], arp: [349.23, 440.0, 523.25, 659.25, 523.25, 440.0] },
          { start: 3, end: 6, bass: 130.81, pad: [261.63, 329.63, 392.0, 587.33], arp: [261.63, 392.0, 440.0, 587.33, 523.25, 392.0] },
          { start: 6, end: 9, bass: 146.83, pad: [293.66, 349.23, 440.0, 523.25], arp: [293.66, 440.0, 523.25, 659.25, 523.25, 440.0] },
          { start: 9, end: 12, bass: 116.54, pad: [233.08, 349.23, 440.0, 587.33], arp: [349.23, 440.0, 587.33, 698.46, 587.33, 523.25] },
          { start: 12, end: 15, bass: 174.61, pad: [349.23, 440.0, 523.25, 783.99], arp: [349.23, 523.25, 659.25, 783.99, 659.25, 880.0] },
        ];

  // 1) Sıcak stereo pad + sahne başı yumuşak bas
  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const scIdx = Math.min(scenes.length - 1, Math.floor(t / 3));
    const sc = scenes[scIdx];
    const localT = t - sc.start;

    // Sahne içi yumuşak pad zarfı
    const padAttack = Math.min(1, localT / 0.35);
    const padRelease = localT > 2.65 ? Math.max(0.35, 1 - (localT - 2.65) / 0.55) : 1;
    const padEnv = padAttack * padRelease * 0.048;

    let padL = 0;
    let padR = 0;
    for (let n = 0; n < sc.pad.length; n++) {
      const f = sc.pad[n];
      const detune = n % 2 === 0 ? 1.0018 : 0.9982;
      padL += Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(2 * Math.PI * f * 2 * t);
      padR += Math.sin(2 * Math.PI * f * detune * t + 0.35) + 0.25 * Math.sin(2 * Math.PI * f * 2 * detune * t);
    }
    left[i] += padL * padEnv;
    right[i] += padR * padEnv;

    // Her 1.0 sn'de (2 vuruşta bir) sıcak akustik bas darbesi
    const beatPos = localT % 1.0;
    const bassEnv = Math.min(1, beatPos / 0.015) * Math.exp(-beatPos * 3.2) * 0.16;
    const bassSig = Math.sin(2 * Math.PI * sc.bass * t) + 0.32 * Math.sin(2 * Math.PI * sc.bass * 2 * t);
    left[i] += bassSig * bassEnv;
    right[i] += bassSig * bassEnv;
  }

  // 2) Akustik marimba/gitar arpej notaları (her 0.25 sn = 8'lik nota, 120 BPM)
  const stepSec = 0.25;
  const totalSteps = Math.floor((durationSec - 0.35) / stepSec);
  for (let step = 0; step < totalSteps; step++) {
    const noteStart = step * stepSec;
    const scIdx = Math.min(scenes.length - 1, Math.floor(noteStart / 3));
    const sc = scenes[scIdx];
    const freq = sc.arp[step % sc.arp.length];
    const pan = 0.5 + 0.26 * Math.sin(step * 1.15); // nazik stereo genişlik
    const accent = step % 4 === 0 ? 1.0 : step % 2 === 0 ? 0.76 : 0.62;
    const noteDur = 0.85;
    const startIdx = Math.floor(noteStart * sampleRate);
    const endIdx = Math.min(totalSamples, startIdx + Math.floor(noteDur * sampleRate));

    for (let i = startIdx; i < endIdx; i++) {
      const nt = (i - startIdx) / sampleRate;
      const att = Math.min(1, nt / 0.006);
      const body = Math.sin(2 * Math.PI * freq * nt) * Math.exp(-nt * 4.4);
      const harm2 = 0.38 * Math.sin(2 * Math.PI * freq * 2 * nt) * Math.exp(-nt * 10.5);
      const harm3 = 0.14 * Math.sin(2 * Math.PI * freq * 3 * nt) * Math.exp(-nt * 18.0);
      const sample = att * (body + harm2 + harm3) * 0.165 * accent;
      left[i] += sample * (1 - pan * 0.45);
      right[i] += sample * (0.55 + pan * 0.45);
    }
  }

  // 3) Sahne geçişlerinde (0s, 3s, 6s, 9s, 12s) zarif kristal geçiş tınısı
  const chimeFreqs = [1046.5, 1318.5, 1567.98];
  for (const cutSec of [0.02, 3.0, 6.0, 9.0, 12.0]) {
    chimeFreqs.forEach((cf, idx) => {
      const s0 = Math.floor((cutSec + idx * 0.045) * sampleRate);
      const s1 = Math.min(totalSamples, s0 + Math.floor(0.9 * sampleRate));
      for (let i = s0; i < s1; i++) {
        const ct = (i - s0) / sampleRate;
        const env = Math.min(1, ct / 0.008) * Math.exp(-ct * 5.2) * 0.045;
        const sig = Math.sin(2 * Math.PI * cf * ct);
        left[i] += sig * env * (idx % 2 === 0 ? 1.0 : 0.7);
        right[i] += sig * env * (idx % 2 === 1 ? 1.0 : 0.7);
      }
    });
  }

  // 4) Yumuşak stereo yankı (0.375 sn dotted-8th delay) + giriş/çıkış fade ve soft-limiter
  const delaySamples = Math.floor(0.375 * sampleRate);
  for (let i = delaySamples; i < totalSamples; i++) {
    left[i] += right[i - delaySamples] * 0.18;
    right[i] += left[i - delaySamples] * 0.18;
  }

  const dataSize = totalSamples * 4; // 2 kanal * 2 byte
  const wav = Buffer.alloc(44 + dataSize);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + dataSize, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(2, 22); // Stereo
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 4, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const fadeIn = Math.min(1, t / 0.25);
    const fadeOut = t > durationSec - 1.1 ? Math.max(0, (durationSec - t) / 1.1) : 1;
    const gain = fadeIn * fadeOut;
    const l = Math.tanh(left[i] * gain * 1.15) * 0.9;
    const r = Math.tanh(right[i] * gain * 1.15) * 0.9;
    wav.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(l * 32767))), offset);
    wav.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(r * 32767))), offset + 2);
    offset += 4;
  }

  fs.writeFileSync(filePath, wav);
}

function readLocalAssetDataUri(relPath, mime = 'image/jpeg') {
  const full = path.resolve(relPath);
  const buf = fs.readFileSync(full);
  return `data:${mime};base64,${buf.toString('base64')}`;
}

async function fetchLiveCardDataUri(url, fallbackRelPath, fallbackMime = 'image/png') {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (res.ok) {
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > 15000) {
        const ct = (res.headers.get('content-type') || 'image/png').split(';')[0].trim();
        console.log(`Canlı kart alındı (${url.replace(appUrl, '')}): ${buf.length} bytes`);
        return `data:${ct};base64,${buf.toString('base64')}`;
      }
    }
  } catch (err) {
    console.warn(`Canlı kart yedeğe geçti (${url}): ${err.message}`);
  }
  return readLocalAssetDataUri(fallbackRelPath, fallbackMime);
}

async function fetchJsonSafe(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function buildReelRendererHtml(assets, meta) {
  return `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="UTF-8">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet">
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; background: #091525; }
  canvas { display: block; width: ${WIDTH}px; height: ${HEIGHT}px; }
</style>
</head>
<body>
<canvas id="cv" width="${WIDTH}" height="${HEIGHT}"></canvas>
<script>
const ASSETS_SRC = ${JSON.stringify(assets)};
const META = ${JSON.stringify(meta)};
const W = ${WIDTH};
const H = ${HEIGHT};
const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
const IMGS = {};

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function easeOutCubic(x) { const t = clamp(x, 0, 1); return 1 - Math.pow(1 - t, 3); }
function easeOutBack(x) {
  const t = clamp(x, 0, 1);
  const c1 = 1.45;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}
function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

window.initAssets = async () => {
  await document.fonts.ready;
  const entries = Object.entries(ASSETS_SRC);
  for (const [key, src] of entries) {
    const im = new Image();
    im.src = src;
    await new Promise((res, rej) => {
      im.onload = res;
      im.onerror = () => rej(new Error('Image load failed: ' + key));
    });
    if (im.decode) { try { await im.decode(); } catch {} }
    IMGS[key] = im;
  }
  return true;
};

function roundRectPath(x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawCoverPhoto(img, zoom, panX, panY, alpha = 1) {
  if (!img) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const baseScale = Math.max(W / img.naturalWidth, H / img.naturalHeight);
  const scale = baseScale * zoom;
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  const dx = (W - dw) * (0.5 + panX);
  const dy = (H - dh) * (0.5 + panY);
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();
}

function drawCinematicScrim(topStrength = 0.72, midStrength = 0.24, botStrength = 0.88) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0.0, 'rgba(8, 19, 34, ' + topStrength + ')');
  g.addColorStop(0.28, 'rgba(8, 19, 34, ' + midStrength + ')');
  g.addColorStop(0.58, 'rgba(8, 19, 34, ' + (midStrength + 0.14) + ')');
  g.addColorStop(1.0, 'rgba(7, 17, 31, ' + botStrength + ')');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function drawCircularLogo(cx, cy, radius, ringWidth = 5) {
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, radius + ringWidth, 0, Math.PI * 2);
  const rg = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
  rg.addColorStop(0, '#FCE09B');
  rg.addColorStop(0.5, '#DDA73A');
  rg.addColorStop(1, '#F8D47C');
  ctx.fillStyle = rg;
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  const lg = IMGS.logo;
  // Logodaki dairesel amblemi tam ortalayarak yakınlaştır
  const cropPad = lg.naturalWidth * 0.11;
  ctx.drawImage(
    lg,
    cropPad,
    cropPad,
    lg.naturalWidth - cropPad * 2,
    lg.naturalHeight - cropPad * 2,
    cx - radius,
    cy - radius,
    radius * 2,
    radius * 2
  );
  ctx.restore();
}

function drawTopBroadcastBar(t, sceneIdx) {
  ctx.save();
  // Üst 5 parçalı hikaye/reels ilerleme çubuğu (y=116)
  const barY = 116;
  const totalW = W - 136;
  const gap = 12;
  const segW = (totalW - gap * 4) / 5;
  for (let i = 0; i < 5; i++) {
    const sx = 68 + i * (segW + gap);
    roundRectPath(sx, barY, segW, 7, 4);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.fill();

    const fillRatio = clamp((t - i * 3) / 3, 0, 1);
    if (fillRatio > 0) {
      roundRectPath(sx, barY, segW * fillRatio, 7, 4);
      ctx.fillStyle = '#F6C85F';
      ctx.fill();
    }
  }

  // Kurumsal üst kimlik satırı (Sahne 1 ve 5'te büyük logo ortada olduğu için sade rozet, ara sahnelerde tam başlık)
  if (sceneIdx >= 1 && sceneIdx <= 3) {
    const hy = 178;
    roundRectPath(68, hy - 36, 470, 74, 37);
    ctx.fillStyle = 'rgba(11, 25, 44, 0.72)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(246, 200, 95, 0.45)';
    ctx.stroke();

    drawCircularLogo(110, hy + 1, 27, 2.5);
    ctx.font = '800 26px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText("Uzunköprü'de Yaşam", 152, hy - 5);

    ctx.font = '600 17px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#F6C85F';
    ctx.fillText('● Yerel Topluluk & Haber', 153, hy + 20);
  }
  ctx.restore();
}

function drawPillTag(cx, cy, text, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = '800 23px "Plus Jakarta Sans", sans-serif';
  const tw = ctx.measureText(text).width;
  const pw = tw + 56;
  const ph = 52;
  roundRectPath(cx - pw / 2, cy - ph / 2, pw, ph, 26);
  ctx.fillStyle = 'rgba(15, 34, 58, 0.82)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(246, 200, 95, 0.78)';
  ctx.stroke();

  ctx.fillStyle = '#FCE29F';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy + 1);
  ctx.restore();
}

function drawFramedCard(img, cx, cy, size, angleDeg, alpha, badgeText) {
  if (!img || alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  ctx.rotate((angleDeg * Math.PI) / 180);

  // Dış gölge + beyaz çerçeve
  ctx.save();
  ctx.shadowColor = 'rgba(4, 12, 24, 0.58)';
  ctx.shadowBlur = 38;
  ctx.shadowOffsetY = 18;
  roundRectPath(-size / 2 - 8, -size / 2 - 8, size + 16, size + 16, 30);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRectPath(-size / 2, -size / 2, size, size, 22);
  ctx.clip();
  ctx.drawImage(img, -size / 2, -size / 2, size, size);
  ctx.restore();

  if (badgeText) {
    ctx.font = '800 21px "Plus Jakarta Sans", sans-serif';
    const bw = ctx.measureText(badgeText).width + 38;
    const bh = 44;
    roundRectPath(-bw / 2, size / 2 - 16, bw, bh, 22);
    ctx.fillStyle = '#0D223A';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#F6C85F';
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, 0, size / 2 + 6);
  }
  ctx.restore();
}

function drawGlassRow(cx, cy, w, h, icon, title, subtitle, progress) {
  if (progress <= 0.01) return;
  const p = easeOutCubic(progress);
  const yOff = (1 - p) * 38;
  ctx.save();
  ctx.globalAlpha = clamp(progress * 1.25, 0, 1);
  ctx.translate(0, yOff);

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.32)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  roundRectPath(cx - w / 2, cy - h / 2, w, h, 26);
  ctx.fillStyle = 'rgba(12, 27, 47, 0.84)';
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.stroke();
  ctx.restore();

  // Sol ikon dairesi
  const icX = cx - w / 2 + 58;
  ctx.beginPath();
  ctx.arc(icX, cy, 31, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(246, 200, 95, 0.22)';
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 31px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(icon, icX, cy + 2);

  ctx.textAlign = 'left';
  if (subtitle) {
    ctx.font = '800 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(title, cx - w / 2 + 110, cy - 14);

    ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#F6C85F';
    ctx.fillText(subtitle, cx - w / 2 + 110, cy + 20);
  } else {
    ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(title, cx - w / 2 + 110, cy + 1);
  }
  ctx.restore();
}

function drawHeadlinePair(line1, line2, y1, size, goldSecondLine, progress) {
  const p = easeOutCubic(progress);
  ctx.save();
  ctx.globalAlpha = clamp(progress * 1.3, 0, 1);
  ctx.translate(0, (1 - p) * 32);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 6;

  ctx.font = '800 ' + size + 'px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(line1, W / 2, y1);

  if (line2) {
    ctx.fillStyle = goldSecondLine ? '#F6C85F' : '#FFFFFF';
    ctx.fillText(line2, W / 2, y1 + size * 1.2);
  }
  ctx.restore();
}

// --- 5 SAHNE ÇİZİMLERİ (TAM 15.0 SANİYE) ---

function renderScene0(lt) {
  // 0.0 - 3.0s: Gerçek Tarihi Uzunköprü Taş Köprüsü Gün Batımı + Güçlü Giriş
  const u = lt / 3.0;
  drawCoverPhoto(IMGS.bridgeSunset, 1.03 + u * 0.08, -0.08 + u * 0.16, 0.02);
  drawCinematicScrim(0.65, 0.22, 0.88);

  const logoP = easeOutBack(lt / 0.65);
  ctx.save();
  ctx.translate(W / 2, 435);
  ctx.scale(0.75 + 0.25 * logoP, 0.75 + 0.25 * logoP);
  drawCircularLogo(0, 0, 118, 6);
  ctx.restore();

  drawPillTag(W / 2, 645, "📍 TRAKYA'NIN KALBİ • UZUNKÖPRÜ", smoothstep(0.1, 0.55, lt));

  if (META.reelType === 'daily_digest') {
    drawHeadlinePair("Uzunköprü'de", 'Bugün Neler Var?', 775, 76, true, smoothstep(0.18, 0.75, lt));
    drawGlassRow(W / 2, 1085, 850, 108, '📅', META.dateLabel, 'Günlük Şehir Özeti • 15 Saniye', smoothstep(0.45, 1.05, lt));
  } else {
    drawHeadlinePair("Uzunköprü'de", 'Neler Oluyor?', 775, 80, true, smoothstep(0.18, 0.75, lt));

    const subP = smoothstep(0.42, 1.0, lt);
    ctx.save();
    ctx.globalAlpha = subP;
    ctx.translate(0, (1 - easeOutCubic(subP)) * 22);
    ctx.font = '600 36px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#EEF4FC';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 18;
    ctx.fillText('Şehrimizin güncel haberleri, günlük rehberi', W / 2, 995);
    ctx.fillText('ve tüm gelişmeleri tek sayfada!', W / 2, 1048);
    ctx.restore();

    drawGlassRow(
      W / 2,
      1395,
      860,
      106,
      '🌉',
      "Uzunköprü'de Yaşam",
      'Tarihi Şehrimizin Dijital Buluşma Noktası',
      smoothstep(0.6, 1.2, lt)
    );
  }
}

function renderScene1(lt) {
  // 3.0 - 6.0s: Gerçek Uzunköprü Çarşı Caddesi + Canlı 08:00 Hava Durumu & 09:00 Nöbetçi Eczane Kartları
  const u = lt / 3.0;
  drawCoverPhoto(IMGS.carsiCadde, 1.04 + u * 0.08, 0.06 - u * 0.12, 0.0);
  drawCinematicScrim(0.76, 0.34, 0.9);

  drawPillTag(W / 2, 290, '☀️ HER SABAH DÜZENLİ ŞEHİR REHBERİ', smoothstep(0.05, 0.45, lt));
  drawHeadlinePair('Her Sabah Tam Vaktinde', 'Günlük Rehberiniz', 385, 58, true, smoothstep(0.1, 0.6, lt));

  const c1 = easeOutBack(clamp((lt - 0.18) / 0.65, 0, 1));
  const c2 = easeOutBack(clamp((lt - 0.34) / 0.65, 0, 1));

  drawFramedCard(
    IMGS.weatherCard,
    315,
    795 + (1 - c1) * 90,
    415,
    -4.2,
    clamp((lt - 0.15) * 3, 0, 1),
    '🕗 Her Sabah 08:00'
  );
  drawFramedCard(
    IMGS.pharmacyCard,
    765,
    815 + (1 - c2) * 90,
    415,
    4.2,
    clamp((lt - 0.3) * 3, 0, 1),
    '🕘 Her Sabah 09:00'
  );

  drawGlassRow(
    W / 2,
    1205,
    880,
    106,
    '🌤️',
    'Günlük Hava Durumu',
    META.weatherLine || 'Uzunköprü sabah, öğle ve akşam tahmini',
    smoothstep(0.45, 0.95, lt)
  );
  drawGlassRow(
    W / 2,
    1340,
    880,
    106,
    '💊',
    'Nöbetçi Eczane Bilgisi',
    META.pharmacyLine || 'Güncel nöbetçi eczane adres ve telefonu',
    smoothstep(0.62, 1.12, lt)
  );
}

function renderScene2(lt) {
  // 6.0 - 9.0s: Gerçek T.C. Uzunköprü Hükümet Konağı + Doğrulanmış Yerel Haber & Özel İçerikler
  const u = lt / 3.0;
  drawCoverPhoto(IMGS.hukumetKonagi, 1.03 + u * 0.08, -0.06 + u * 0.12, -0.02);
  drawCinematicScrim(0.78, 0.36, 0.92);

  drawPillTag(W / 2, 290, '📰 DOĞRU • TARAFSIZ • GERÇEK HABER', smoothstep(0.05, 0.45, lt));
  drawHeadlinePair('Uzunköprü ve Edirne’den', 'Anlık Gündem & Duyurular', 385, 55, true, smoothstep(0.1, 0.6, lt));

  const c1 = easeOutBack(clamp((lt - 0.18) / 0.65, 0, 1));
  const c2 = easeOutBack(clamp((lt - 0.34) / 0.65, 0, 1));

  drawFramedCard(
    IMGS.mapCard,
    755,
    800 + (1 - c2) * 85,
    405,
    4.5,
    clamp((lt - 0.28) * 3, 0, 1),
    '🗺️ Özel İçerikler'
  );
  drawFramedCard(
    IMGS.newsCard,
    330,
    805 + (1 - c1) * 85,
    420,
    -3.5,
    clamp((lt - 0.15) * 3, 0, 1),
    '⚡ Anlık Yerel Haber'
  );

  drawGlassRow(
    W / 2,
    1185,
    880,
    102,
    '🏛️',
    'Belediye & Resmi Kurum Duyuruları',
    'Kaymakamlık, Valilik, kesinti ve resmi açıklamalar',
    smoothstep(0.42, 0.92, lt)
  );
  drawGlassRow(
    W / 2,
    1312,
    880,
    102,
    '📸',
    'Gerçek Olay Fotoğrafları & 5N1K Haber',
    META.newsLine || 'Sadece doğrulanmış, kaliteli yerel gazetecilik',
    smoothstep(0.58, 1.08, lt)
  );
  drawGlassRow(
    W / 2,
    1439,
    880,
    102,
    '💛',
    'Şehrin Vefası, Tarih ve Kültür',
    'Esnafımız, gençlerimizin başarıları ve Uzunköprü tarihi',
    smoothstep(0.74, 1.24, lt)
  );
}

function renderScene3(lt) {
  // 9.0 - 12.0s: Gerçek Gündüz Taş Köprü Kemerleri + Uzunköprüspor & Haftalık Yaşam/Burç
  const u = lt / 3.0;
  drawCoverPhoto(IMGS.kopruGunduz, 1.04 + u * 0.08, 0.05 - u * 0.1, 0.0);
  drawCinematicScrim(0.76, 0.32, 0.9);

  drawPillTag(W / 2, 290, '⚽ UZUNKÖPRÜSPOR & SOSYAL YAŞAM', smoothstep(0.05, 0.45, lt));
  drawHeadlinePair('Takımımızın Heyecanı,', 'Haftalık Yaşam Rehberi', 385, 57, true, smoothstep(0.1, 0.6, lt));

  const c1 = easeOutBack(clamp((lt - 0.18) / 0.65, 0, 1));
  const c2 = easeOutBack(clamp((lt - 0.34) / 0.65, 0, 1));

  drawFramedCard(
    IMGS.sportCard,
    315,
    800 + (1 - c1) * 90,
    415,
    -4.0,
    clamp((lt - 0.15) * 3, 0, 1),
    '⚽ Uzunköprüspor'
  );
  drawFramedCard(
    IMGS.horoscopeCard,
    765,
    815 + (1 - c2) * 90,
    415,
    4.0,
    clamp((lt - 0.3) * 3, 0, 1),
    '✨ Pazar 20:00'
  );

  drawGlassRow(
    W / 2,
    1205,
    880,
    106,
    '🏆',
    'Fikstür, Maç Sonucu & Puan Durumu',
    'Sarı-Yeşil temsilcimizin tüm maçları anında sayfada',
    smoothstep(0.45, 0.95, lt)
  );
  drawGlassRow(
    W / 2,
    1340,
    880,
    106,
    '🌟',
    'Haftalık Burç Yorumları & Etkinlikler',
    'Her Pazar 20:00’de 12 burç özel albümü ve kültür takvimi',
    smoothstep(0.62, 1.12, lt)
  );
}

function renderScene4(lt) {
  // 12.0 - 15.0s: Gerçek Tarihi Telli Çeşme & Taş Köprü Kapanış — Beğenin & Takip Edin Daveti
  const u = lt / 3.0;
  drawCoverPhoto(IMGS.telliCesme, 1.03 + u * 0.07, 0.0, -0.04 + u * 0.08);
  drawCinematicScrim(0.8, 0.62, 0.92);

  const logoP = easeOutBack(clamp(lt / 0.6, 0, 1));
  ctx.save();
  ctx.translate(W / 2, 415);
  ctx.scale(0.82 + 0.18 * logoP, 0.82 + 0.18 * logoP);
  drawCircularLogo(0, 0, 122, 6);
  ctx.restore();

  drawPillTag(W / 2, 625, '🤝 AİLEMİZE SİZ DE KATILIN', smoothstep(0.08, 0.5, lt));
  drawHeadlinePair('Şehrimizden Habersiz', 'Kalmayın!', 745, 72, true, smoothstep(0.15, 0.68, lt));

  const subP = smoothstep(0.35, 0.85, lt);
  ctx.save();
  ctx.globalAlpha = subP;
  ctx.font = '600 34px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#E8F0FA';
  ctx.textAlign = 'center';
  ctx.fillText('Uzunköprü’den tüm haber ve duyurular için', W / 2, 955);
  ctx.fillText('sayfamızı hemen beğenin ve takip edin.', W / 2, 1005);
  ctx.restore();

  // Canlı nabız (pulse) efektli altın "Sayfayı Beğen & Takip Et" davet butonu
  const btnEntry = easeOutBack(clamp((lt - 0.42) / 0.55, 0, 1));
  const pulse = lt > 1.0 ? 1 + 0.032 * Math.sin((lt - 1.0) * 7.5) : 1;
  ctx.save();
  ctx.globalAlpha = clamp((lt - 0.38) * 3, 0, 1);
  ctx.translate(W / 2, 1175 + (1 - btnEntry) * 55);
  ctx.scale(pulse, pulse);

  ctx.save();
  ctx.shadowColor = 'rgba(246, 200, 95, 0.48)';
  ctx.shadowBlur = 36;
  ctx.shadowOffsetY = 10;
  roundRectPath(-415, -68, 830, 136, 68);
  const bg = ctx.createLinearGradient(-415, -68, 415, 68);
  bg.addColorStop(0, '#FCE39D');
  bg.addColorStop(0.5, '#F4BE46');
  bg.addColorStop(1, '#E2A225');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#FFF5D6';
  ctx.stroke();
  ctx.restore();

  ctx.font = '800 40px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#0A1A2F';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('👍  Sayfayı Beğen & Takip Et', 0, 2);
  ctx.restore();

  // Alt özet şeridi
  const ftP = smoothstep(0.65, 1.15, lt);
  ctx.save();
  ctx.globalAlpha = ftP;
  ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#F6C85F';
  ctx.textAlign = 'center';
  ctx.fillText('Hava Durumu  •  Nöbetçi Eczane  •  Haber  •  Uzunköprüspor', W / 2, 1355);

  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.fillText('facebook.com/uzunkoprudeyasam', W / 2, 1402);
  ctx.restore();
}

function drawVillageChipGrid(names, startY, lt) {
  const colW = 422;
  const chipH = 82;
  const gapX = 28;
  const gapY = 20;
  const leftX = (W - (colW * 2 + gapX)) / 2;

  for (let i = 0; i < names.length; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const delay = 0.14 + row * 0.09 + col * 0.045;
    const prog = clamp((lt - delay) / 0.48, 0, 1);
    if (prog <= 0.01) continue;

    const sc = 0.86 + 0.14 * easeOutBack(prog);
    const cx = leftX + col * (colW + gapX) + colW / 2;
    const cy = startY + row * (chipH + gapY) + chipH / 2;

    ctx.save();
    ctx.globalAlpha = clamp(prog * 1.35, 0, 1);
    ctx.translate(cx, cy + (1 - easeOutCubic(prog)) * 22);
    ctx.scale(sc, sc);

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.36)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    roundRectPath(-colW / 2, -chipH / 2, colW, chipH, 24);
    ctx.fillStyle = 'rgba(11, 27, 46, 0.86)';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = 'rgba(246, 200, 95, 0.52)';
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(-colW / 2 + 44, 0, 21, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(246, 200, 95, 0.22)';
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('📍', -colW / 2 + 44, 1);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 29px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(names[i], -colW / 2 + 80, 1);
    ctx.restore();
  }
}

function renderVillageScene0(lt) {
  // 0.0 - 3.0s: Gerçek Karapınar Köyü (Uzunköprü) DSLR Panoraması + Büyük Soru Başlığı
  const u = lt / 3.0;
  drawCoverPhoto(IMGS.koyKarapinar, 1.04 + u * 0.09, -0.1 + u * 0.2, -0.02);
  drawCinematicScrim(0.68, 0.26, 0.88);

  const logoP = easeOutBack(lt / 0.62);
  ctx.save();
  ctx.translate(W / 2, 395);
  ctx.scale(0.76 + 0.24 * logoP, 0.76 + 0.24 * logoP);
  drawCircularLogo(0, 0, 112, 6);
  ctx.restore();

  drawPillTag(W / 2, 595, "💬 UZUNKÖPRÜ'YE SORUYORUZ!", smoothstep(0.08, 0.5, lt));

  const hp = smoothstep(0.16, 0.72, lt);
  ctx.save();
  ctx.globalAlpha = hp;
  ctx.translate(0, (1 - easeOutCubic(hp)) * 30);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 6;

  ctx.font = '800 74px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('İlçemizin', W / 2, 720);
  ctx.fillStyle = '#F6C85F';
  ctx.fillText('En Güzel Köyü', W / 2, 812);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('Sizce Hangisi?', W / 2, 904);
  ctx.restore();

  const subP = smoothstep(0.45, 0.98, lt);
  ctx.save();
  ctx.globalAlpha = subP;
  ctx.font = '600 34px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#EEF5FF';
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 16;
  ctx.fillText('Tatlı rekabet başlasın! Köyünü ve mahalleni', W / 2, 1045);
  ctx.fillText('yorumlarda en üste taşımaya hazır mısın?', W / 2, 1095);
  ctx.restore();

  drawGlassRow(
    W / 2,
    1395,
    880,
    108,
    '🌾',
    '53 Köyümüz • Kırcasalih Beldemiz',
    'Çöpköy, Yeniköy ve Tüm Merkez Mahallelerimizle',
    smoothstep(0.6, 1.15, lt)
  );
}

function renderVillageScene1(lt) {
  // 3.0 - 6.0s: Gerçek Çalıköy (Uzunköprü) DSLR Fotoğrafı + 12 Resmi Köyümüz (1. Grup)
  const u = lt / 3.0;
  drawCoverPhoto(IMGS.koyCalikoy, 1.04 + u * 0.08, 0.08 - u * 0.16, 0.0);
  drawCinematicScrim(0.76, 0.34, 0.9);

  drawPillTag(W / 2, 285, '🏡 BEREKETLİ TOPRAKLAR • GÜZEL İNSANLAR', smoothstep(0.04, 0.42, lt));
  drawHeadlinePair('Doğası ve Sıcaklığıyla', 'Güzel Köylerimiz', 380, 56, true, smoothstep(0.08, 0.55, lt));

  drawVillageChipGrid(
    [
      'Kurtbey',
      'Hamidiye',
      'Eskiköy',
      'Altınyazı',
      'Kavacık',
      'Çakmakköy',
      'Dereköy',
      'Değirmenci',
      'Karapınar',
      'Çalıköy',
      'Salarlı',
      'Maksutlu',
    ],
    545,
    lt
  );

  const noteP = smoothstep(0.75, 1.25, lt);
  ctx.save();
  ctx.globalAlpha = noteP;
  ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#FCE39D';
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 14;
  ctx.fillText('Sizin köyünüz listede geçti mi? Bekleyin, devamı var! 👇', W / 2, 1225);
  ctx.restore();

  drawGlassRow(
    W / 2,
    1365,
    880,
    104,
    '📸',
    'Gerçek Uzunköprü Kırsalı',
    'Ayçiçeği ve buğday tarlalarıyla Trakya’nın incisi',
    smoothstep(0.65, 1.15, lt)
  );
}

function renderVillageScene2(lt) {
  // 6.0 - 9.0s: Gerçek Uzunköprü Çeltik Ovası DSLR Fotoğrafı + 12 Resmi Köyümüz (2. Grup) + Kırcasalih & Mahalleler
  const u = lt / 3.0;
  drawCoverPhoto(IMGS.koyOvasi, 1.04 + u * 0.08, -0.07 + u * 0.14, 0.0);
  drawCinematicScrim(0.78, 0.36, 0.92);

  drawPillTag(W / 2, 285, '🌻 ERGENE OVASI’NDAN MERİÇ SINIRINA', smoothstep(0.04, 0.42, lt));
  drawHeadlinePair('Her Birinin Yeri', 'Gönlümüzde Ayrı!', 380, 58, true, smoothstep(0.08, 0.55, lt));

  drawVillageChipGrid(
    [
      'Sipahi',
      'Gazimehmet',
      'Bayramlı',
      'Harmanlı',
      'Balaban',
      'Başağıl',
      'Yağmurca',
      'Hasanpınar',
      'Kırkkavak',
      'Süleymaniye',
      'Türkobası',
      'Ömerbey',
    ],
    545,
    lt
  );

  drawGlassRow(
    W / 2,
    1255,
    880,
    106,
    '🌟',
    'Kırcasalih Beldemiz & 53 Köyümüz',
    'Alıç, Aslıhan, Bıldır, Danişment, Elmalı, Gemici, Kadıköy, Malkoç...',
    smoothstep(0.62, 1.12, lt)
  );
  drawGlassRow(
    W / 2,
    1388,
    880,
    106,
    '🏘️',
    'Ve Merkez Mahallelerimiz',
    'Çöpköy, Yeniköy, Aşçıoğlu, Muradiye, Cumhuriyet ve tüm mahallelerimiz!',
    smoothstep(0.76, 1.24, lt)
  );
}

function renderVillageScene3(lt) {
  // 9.0 - 12.0s: Gerçek Gündüz Taş Köprü & Yeşil Ergene Kıyısı + Haritamız + Duygusal Yorum Soruları
  const u = lt / 3.0;
  drawCoverPhoto(IMGS.kopruGunduz, 1.04 + u * 0.08, 0.05 - u * 0.1, 0.0);
  drawCinematicScrim(0.76, 0.34, 0.91);

  drawPillTag(W / 2, 285, '❤️ MEMLEKET HASRETİ & KÖY HAVASI', smoothstep(0.04, 0.42, lt));
  drawHeadlinePair('Sizin Köyünüzü', 'Özel Kılan Ne?', 380, 60, true, smoothstep(0.08, 0.55, lt));

  const mapP = easeOutBack(clamp((lt - 0.16) / 0.62, 0, 1));
  drawFramedCard(
    IMGS.mapCard,
    W / 2,
    745 + (1 - mapP) * 75,
    365,
    -2.2,
    clamp((lt - 0.14) * 3, 0, 1),
    "💚 Trakya'nın Kalbi Uzunköprü"
  );

  drawGlassRow(
    W / 2,
    1095,
    880,
    104,
    '☕',
    'Köy Kahvesinin Samimi Muhabbeti mi?',
    'Misafirperver insanları ve sıcacık komşuluğu',
    smoothstep(0.38, 0.88, lt)
  );
  drawGlassRow(
    W / 2,
    1224,
    880,
    104,
    '🌳',
    'Doğası, Havası ve Bereketli Toprağı mı?',
    'Bağları, bahçeleri ve huzur veren manzarası',
    smoothstep(0.54, 1.04, lt)
  );
  drawGlassRow(
    W / 2,
    1353,
    880,
    104,
    '🏡',
    'Çocukluk Anıları ve Sıla Hasreti mi?',
    'Bayramları, düğünleri ve unutulmaz hatıraları',
    smoothstep(0.7, 1.2, lt)
  );
}

function renderVillageScene4(lt) {
  // 12.0 - 15.0s: Gerçek Gün Batımı Tarihi Taş Köprü — Yoruma Yaz, Hemşehrini Etiketle & Takip Et!
  const u = lt / 3.0;
  drawCoverPhoto(IMGS.bridgeSunset, 1.03 + u * 0.08, -0.05 + u * 0.1, 0.0);
  drawCinematicScrim(0.76, 0.54, 0.92);

  const logoP = easeOutBack(clamp(lt / 0.58, 0, 1));
  ctx.save();
  ctx.translate(W / 2, 400);
  ctx.scale(0.82 + 0.18 * logoP, 0.82 + 0.18 * logoP);
  drawCircularLogo(0, 0, 118, 6);
  ctx.restore();

  drawPillTag(W / 2, 610, '🏆 YORUMLARDA BULUŞALIM!', smoothstep(0.08, 0.48, lt));
  drawHeadlinePair('Köyünü Yoruma Yaz,', 'Hemşehrini Etiketle!', 730, 64, true, smoothstep(0.14, 0.66, lt));

  const subP = smoothstep(0.34, 0.85, lt);
  ctx.save();
  ctx.globalAlpha = subP;
  ctx.font = '600 34px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#EEF5FF';
  ctx.textAlign = 'center';
  ctx.fillText('Bakalım yorumlarda en çok hangi köyümüz', W / 2, 945);
  ctx.fillText('ve mahallemiz destek alacak? 👇', W / 2, 995);
  ctx.restore();

  const btnEntry = easeOutBack(clamp((lt - 0.42) / 0.55, 0, 1));
  const pulse = lt > 1.0 ? 1 + 0.032 * Math.sin((lt - 1.0) * 7.5) : 1;
  ctx.save();
  ctx.globalAlpha = clamp((lt - 0.38) * 3, 0, 1);
  ctx.translate(W / 2, 1170 + (1 - btnEntry) * 55);
  ctx.scale(pulse, pulse);

  ctx.save();
  ctx.shadowColor = 'rgba(246, 200, 95, 0.48)';
  ctx.shadowBlur = 36;
  ctx.shadowOffsetY = 10;
  roundRectPath(-425, -68, 850, 136, 68);
  const bg = ctx.createLinearGradient(-425, -68, 425, 68);
  bg.addColorStop(0, '#FCE39D');
  bg.addColorStop(0.5, '#F4BE46');
  bg.addColorStop(1, '#E2A225');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#FFF5D6';
  ctx.stroke();
  ctx.restore();

  ctx.font = '800 38px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#0A1A2F';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('💬  Köyünü Yaz & Sayfayı Takip Et', 0, 2);
  ctx.restore();

  const ftP = smoothstep(0.65, 1.15, lt);
  ctx.save();
  ctx.globalAlpha = ftP;
  ctx.font = '700 25px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#F6C85F';
  ctx.textAlign = 'center';
  ctx.fillText("Uzunköprü'de Yaşam • Şehrimizin ve Köylerimizin Sesi", W / 2, 1352);

  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.84)';
  ctx.fillText('facebook.com/uzunkoprudeyasam', W / 2, 1398);
  ctx.restore();
}

const SCENES =
  META.reelType === 'villages_poll'
    ? [renderVillageScene0, renderVillageScene1, renderVillageScene2, renderVillageScene3, renderVillageScene4]
    : [renderScene0, renderScene1, renderScene2, renderScene3, renderScene4];

// Sahne geçişlerinde yumuşak 0.35 sn sinematik cross-fade için ara tampon
const offCv = document.createElement('canvas');
offCv.width = W;
offCv.height = H;
const offCtx = offCv.getContext('2d');

window.renderFrame = (t) => {
  const clampedT = clamp(t, 0, 14.999);
  const idx = Math.min(4, Math.floor(clampedT / 3.0));
  const localT = clampedT - idx * 3.0;

  ctx.clearRect(0, 0, W, H);
  SCENES[idx](localT);

  // Sahne başında (ilk 0.32 sn) bir önceki sahneden pürüzsüz geçiş
  const fadeDur = 0.32;
  if (idx > 0 && localT < fadeDur) {
    const prevAlpha = 1 - smoothstep(0, fadeDur, localT);
    // Mevcut sahneyi geçici tuvale kopyala, önce önceki sahneyi çiz, üstüne yeni sahneyi bindir
    offCtx.clearRect(0, 0, W, H);
    offCtx.drawImage(cv, 0, 0);

    ctx.clearRect(0, 0, W, H);
    SCENES[idx - 1](3.0);
    ctx.save();
    ctx.globalAlpha = 1 - prevAlpha;
    ctx.drawImage(offCv, 0, 0);
    ctx.restore();
  }

  drawTopBroadcastBar(clampedT, idx);
};

(async () => {
  try {
    await window.initAssets();
    await fetch('/ready', { method: 'POST' });
    for (let f = 0; f < ${TOTAL_FRAMES}; f++) {
      window.renderFrame(f / ${FPS});
      const blob = await new Promise((resolve) => cv.toBlob(resolve, 'image/jpeg', 0.93));
      const buf = await blob.arrayBuffer();
      const r = await fetch('/frame?f=' + f, {
        method: 'POST',
        headers: { 'Content-Type': 'image/jpeg' },
        body: buf,
      });
      if (!r.ok) throw new Error('Frame upload HTTP ' + r.status);
    }
    await fetch('/done', { method: 'POST' });
  } catch (err) {
    await fetch('/error', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: String(err && err.stack ? err.stack : err),
    }).catch(() => {});
  }
})();
</script>
</body>
</html>`;
}

async function renderReelMp4({ htmlContent, wavPath, mp4Path, previewDir }) {
  const chromeBin = findChromeBinary();
  if (!chromeBin) throw new Error('Google Chrome bulunamadı!');

  fs.mkdirSync(previewDir, { recursive: true });
  const tmpProfile = path.join(os.tmpdir(), `uzk_reel_chrome_${Date.now()}`);
  fs.mkdirSync(tmpProfile, { recursive: true });

  const ffArgs = [
    '-y',
    '-f',
    'image2pipe',
    '-vcodec',
    'mjpeg',
    '-framerate',
    String(FPS),
    '-i',
    '-',
    '-i',
    wavPath,
    '-c:v',
    'libx264',
    '-preset',
    'medium',
    '-crf',
    '18',
    '-profile:v',
    'high',
    '-level',
    '4.1',
    '-pix_fmt',
    'yuv420p',
    '-r',
    String(FPS),
    '-movflags',
    '+faststart',
    '-c:a',
    'aac',
    '-b:a',
    '160k',
    '-ar',
    '44100',
    '-shortest',
    mp4Path,
  ];

  const ff = spawn('ffmpeg', ffArgs, { stdio: ['pipe', 'ignore', 'pipe'] });
  let ffStderr = '';
  ff.stderr.on('data', (chunk) => {
    ffStderr += chunk.toString();
  });

  const ffDone = new Promise((resolve, reject) => {
    ff.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg hata kodu ${code}: ${ffStderr.slice(-600)}`));
    });
    ff.on('error', reject);
  });

  const snapshotFrames = new Map([
    [45, 'scene_1_giris.jpg'],
    [135, 'scene_2_rehber.jpg'],
    [225, 'scene_3_haber.jpg'],
    [315, 'scene_4_spor_yasam.jpg'],
    [410, 'scene_5_davet.jpg'],
  ]);

  let resolveRender;
  let rejectRender;
  const renderPromise = new Promise((res, rej) => {
    resolveRender = res;
    rejectRender = rej;
  });

  const t0 = Date.now();
  const server = http.createServer((req, res) => {
    const u = new URL(req.url || '/', 'http://127.0.0.1');
    if (req.method === 'GET' && u.pathname === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(htmlContent);
      return;
    }
    if (req.method === 'POST' && u.pathname === '/ready') {
      console.log('✅ Tüm gerçek Uzunköprü fotoğrafları, fontlar ve canlı kartlar belleğe yüklendi.');
      res.writeHead(200);
      res.end('ok');
      return;
    }
    if (req.method === 'POST' && u.pathname === '/frame') {
      const f = Number(u.searchParams.get('f') || '0');
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const jpgBuf = Buffer.concat(chunks);
        if (snapshotFrames.has(f)) {
          fs.writeFileSync(path.join(previewDir, snapshotFrames.get(f)), jpgBuf);
        }
        if ((f + 1) % 150 === 0) {
          console.log(`🎬 Kare üretildi: ${f + 1}/${TOTAL_FRAMES} (${((Date.now() - t0) / 1000).toFixed(1)} sn)`);
        }
        const ok = ff.stdin.write(jpgBuf);
        if (ok) {
          res.writeHead(200);
          res.end('ok');
        } else {
          ff.stdin.once('drain', () => {
            res.writeHead(200);
            res.end('ok');
          });
        }
      });
      return;
    }
    if (req.method === 'POST' && u.pathname === '/done') {
      res.writeHead(200);
      res.end('ok');
      resolveRender();
      return;
    }
    if (req.method === 'POST' && u.pathname === '/error') {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        res.writeHead(200);
        res.end('ok');
        rejectRender(new Error(`Tarayıcı render hatası: ${Buffer.concat(chunks).toString('utf8')}`));
      });
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((res) => server.listen(0, '127.0.0.1', res));
  const port = server.address().port;

  const chromeProc = spawn(
    chromeBin,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--no-first-run',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      `--user-data-dir=${tmpProfile}`,
      `--window-size=${WIDTH},${HEIGHT}`,
      `http://127.0.0.1:${port}/`,
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] }
  );

  let chromeErr = '';
  chromeProc.stderr.on('data', (d) => {
    chromeErr += d.toString();
  });

  const timeoutId = setTimeout(() => {
    rejectRender(new Error(`Reels render zaman aşımı (90 sn). Chrome stderr: ${chromeErr.slice(-400)}`));
  }, 90000);

  try {
    await renderPromise;
    clearTimeout(timeoutId);
    ff.stdin.end();
    await ffDone;
    const stat = fs.statSync(mp4Path);
    console.log(`✅ 15 sn Full HD Reels MP4 hazır: ${mp4Path} (${(stat.size / (1024 * 1024)).toFixed(2)} MB)`);
  } finally {
    clearTimeout(timeoutId);
    try { server.close(); } catch {}
    try { chromeProc.kill('SIGKILL'); } catch {}
    try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch {}
  }
}

async function publishFacebookReel(mp4Path, description) {
  const mp4Buf = fs.readFileSync(mp4Path);
  console.log(`🚀 Facebook Reels yükleme oturumu başlatılıyor (${mp4Buf.length} bytes)...`);

  // 1. Aşama: Start
  const startRes = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/video_reels`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      upload_phase: 'start',
      access_token: fbToken,
    }),
  });
  const startData = await startRes.json();
  if (!startRes.ok || startData.error || !startData.video_id) {
    throw new Error(`Reels start hatası: ${startData?.error?.message || JSON.stringify(startData)}`);
  }

  const videoId = startData.video_id;
  const uploadUrl = startData.upload_url || `https://rupload.facebook.com/video-upload/${GRAPH_VERSION}/${videoId}`;
  console.log(`Reels video_id alındı: ${videoId} -> Binary MP4 yükleniyor...`);

  // 2. Aşama: Binary Upload
  const upRes = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      Authorization: `OAuth ${fbToken}`,
      offset: '0',
      file_size: String(mp4Buf.length),
      'Content-Type': 'application/octet-stream',
    },
    body: mp4Buf,
  });
  const upData = await upRes.json();
  if (!upRes.ok || upData.error || upData.success === false) {
    throw new Error(`Reels binary upload hatası: ${upData?.error?.message || JSON.stringify(upData)}`);
  }

  // 3. Aşama: Finish & Publish
  const finishParams = new URLSearchParams({
    access_token: fbToken,
    video_id: videoId,
    upload_phase: 'finish',
    video_state: 'PUBLISHED',
    description,
  });
  const finRes = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}/video_reels`, {
    method: 'POST',
    body: finishParams,
  });
  const finData = await finRes.json();
  if (!finRes.ok || finData.error) {
    throw new Error(`Reels finish hatası: ${finData?.error?.message || JSON.stringify(finData)}`);
  }
  console.log('✅ Reels yayın komutu tamamlandı:', JSON.stringify(finData));

  // İşlenme durumunu ve kalıcı Reels linkini kontrol et
  for (let i = 0; i < 8; i++) {
    await sleep(3500);
    try {
      const stRes = await fetch(
        `https://graph.facebook.com/${GRAPH_VERSION}/${videoId}?fields=id,permalink_url,status&access_token=${encodeURIComponent(fbToken)}`
      );
      const stData = await stRes.json();
      const vStatus = stData?.status?.video_status || 'processing';
      console.log(`Reels işlenme durumu (${i + 1}/8): ${vStatus}${stData?.permalink_url ? ' | ' + stData.permalink_url : ''}`);
      if (vStatus === 'ready') {
        return { videoId, postId: finData.post_id || videoId, permalink: stData.permalink_url || `https://www.facebook.com/reel/${videoId}` };
      }
    } catch {}
  }

  return { videoId, postId: finData.post_id || videoId, permalink: `https://www.facebook.com/reel/${videoId}` };
}

function buildReelCaption(meta) {
  if (reelType === 'villages_poll') {
    return [
      '💬 UZUNKÖPRÜ’YE SORUYORUZ: İlçemizin En Güzel Köyü Sizce Hangisi? 🌾🏡',
      '',
      'Ergene Ovası’ndan Meriç sınırına kadar; doğası, bereketli toprakları, köy kahvesinin sıcacık muhabbeti ve güzel insanlarıyla 53 köyümüzün, Kırcasalih beldemizin ve tüm mahallelerimizin yeri gönlümüzde ayrı! 💛',
      '',
      '👇 Söz sizde Uzunköprü! Sizin köyünüz veya mahalleniz hangisi? Köyünüzü özel kılan en güzel özelliği yorumlara yazın, hemşehrilerinizi etiketleyin; bakalım yorumlarda hangi köyümüz birinci çıkacak! 🏆',
      '',
      'Şehrimizden ve köylerimizden tüm haberler için sayfamızı takip etmeyi unutmayın! 👍',
      '',
      '#UzunköprüdeYaşam #Uzunköprü #UzunköprüKöyleri #Edirne #Trakya #Kırcasalih #Kurtbey #Çöpköy #Yeniköy #Hamidiye #Reels',
    ].join('\n');
  }

  if (reelType === 'daily_digest') {
    return [
      `🌉 Uzunköprü’de Bugün Neler Var? (${meta.dateLabel})`,
      '',
      '☀️ Her sabah 08:00 Günlük Hava Durumu',
      '💊 Her sabah 09:00 Nöbetçi Eczane Rehberi',
      '📰 Uzunköprü ve Edirne’den anlık, doğru yerel haberler',
      '⚽ Uzunköprüspor maç takvimi, sonuçlar ve puan durumu',
      '',
      'Şehrimizden habersiz kalmamak için sayfamızı beğenmeyi ve takip etmeyi unutmayın! 👍💛',
      '',
      '#UzunköprüdeYaşam #Uzunköprü #Edirne #Trakya #Keşan #Havsa #İpsala #Meriç #Uzunköprüspor #Reels',
    ].join('\n');
  }

  return [
    "🌉 Uzunköprü'nün Dijital Buluşma Noktası: Uzunköprü'de Yaşam!",
    '',
    'Sayfamızda sizler için her gün düzenli olarak;',
    '☀️ 08:00 Günlük Hava Durumu',
    '💊 09:00 Nöbetçi Eczane Rehberi',
    '📰 Uzunköprü ve Edirne genelinden doğru, tarafsız anlık haberler ve resmi duyurular',
    '⚽ Uzunköprüspor maç programı, canlı sonuçlar ve puan durumu',
    '✨ Tarih, kültür, şehrin vefası ve haftalık yaşam içerikleri paylaşıyoruz.',
    '',
    'Şehrimizde olup bitenlerden anında haberdar olmak için sayfamızı beğenip takip ederek ailemize katılın! 👍💛',
    '',
    '#UzunköprüdeYaşam #Uzunköprü #Edirne #DoğuTrakya #Uzunköprüspor #YerelHaber #Trakya #Reels',
  ].join('\n');
}

async function main() {
  if (!dryRun && (!pageId || !fbToken)) {
    throw new Error('FB_PAGE_ID veya FB_PAGE_ACCESS_TOKEN tanımlı değil!');
  }

  fs.mkdirSync(outDir, { recursive: true });

  const [weatherJson, pharmacyJson, weatherCard, pharmacyCard, sportCard] = await Promise.all([
    fetchJsonSafe(`${appUrl}/api/weather`),
    fetchJsonSafe(`${appUrl}/api/pharmacy`),
    fetchLiveCardDataUri(`${appUrl}/api/card?type=post&t=${Date.now()}`, 'public/assets/reels/sample-map.png'),
    fetchLiveCardDataUri(`${appUrl}/api/pharmacy-card?type=post&t=${Date.now()}`, 'public/assets/reels/sample-news.png'),
    fetchLiveCardDataUri(`${appUrl}/api/sport-card?kind=standings&type=post&t=${Date.now()}`, 'public/assets/reels/sample-news.png'),
  ]);

  let latestNewsTitle = '';
  try {
    const pubNews = JSON.parse(fs.readFileSync('data/published-news.json', 'utf8'));
    const valid = (pubNews.published || []).filter((x) => x.cardTitle && x.cardTitle !== 'SKIPPED');
    if (valid.length > 0) latestNewsTitle = valid[valid.length - 1].title || '';
  } catch {}

  const trNow = new Date(Date.now() + 3 * 3600 * 1000);
  const trMonths = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const dateLabel = `${trNow.getUTCDate()} ${trMonths[trNow.getUTCMonth()]} ${trNow.getUTCFullYear()}`;

  const weatherLine =
    weatherJson?.current?.temp !== undefined
      ? `Bugün Uzunköprü: ${Math.round(weatherJson.current.temp)}°C • Günlük & saatlik tahmin`
      : 'Uzunköprü sabah, öğle ve akşam hava tahmini';

  const pharmacyName = pharmacyJson?.pharmacies?.[0]?.name || pharmacyJson?.pharmacy?.name || '';
  const pharmacyLine = pharmacyName
    ? `Bugün Nöbetçi: ${pharmacyName} (Adres & Telefon)`
    : 'Güncel nöbetçi eczane adres ve telefon bilgisi';

  const assets = {
    logo: readLocalAssetDataUri('public/assets/reels/logo-hd.jpg', 'image/jpeg'),
    bridgeSunset: readLocalAssetDataUri('public/assets/reels/bridge-sunset.jpg', 'image/jpeg'),
    carsiCadde: readLocalAssetDataUri('public/assets/reels/carsi-cadde.jpg', 'image/jpeg'),
    hukumetKonagi: readLocalAssetDataUri('public/assets/reels/hukumet-konagi.jpg', 'image/jpeg'),
    kopruGunduz: readLocalAssetDataUri('public/assets/reels/kopru-gunduz.jpg', 'image/jpeg'),
    telliCesme: readLocalAssetDataUri('public/assets/reels/telli-cesme.jpg', 'image/jpeg'),
    koyKarapinar: readLocalAssetDataUri('public/assets/reels/koy-karapinar.jpg', 'image/jpeg'),
    koyCalikoy: readLocalAssetDataUri('public/assets/reels/koy-calikoy.jpg', 'image/jpeg'),
    koyOvasi: readLocalAssetDataUri('public/assets/reels/koy-ovasi.jpg', 'image/jpeg'),
    weatherCard,
    pharmacyCard,
    sportCard,
    newsCard: readLocalAssetDataUri('public/assets/reels/sample-news.png', 'image/png'),
    mapCard: readLocalAssetDataUri('public/assets/reels/sample-map.png', 'image/png'),
    horoscopeCard: readLocalAssetDataUri('public/assets/reels/sample-horoscope.png', 'image/png'),
  };

  const meta = {
    reelType,
    dateLabel,
    weatherLine,
    pharmacyLine,
    newsLine:
      reelType === 'daily_digest' && latestNewsTitle
        ? latestNewsTitle.slice(0, 52)
        : 'Sadece doğrulanmış, fotoğraflı yerel habercilik',
  };

  const wavPath = path.join(outDir, 'uzunkopru-reel-audio.wav');
  const mp4Path = path.join(outDir, 'uzunkoprude-yasam-reel.mp4');
  const previewDir = path.join(outDir, 'frames');

  generateWarmAcousticWav(wavPath, DURATION_SEC, reelType);
  const htmlContent = buildReelRendererHtml(assets, meta);

  await renderReelMp4({ htmlContent, wavPath, mp4Path, previewDir });
  try { fs.unlinkSync(wavPath); } catch {}

  const caption = buildReelCaption(meta);
  console.log('=== REELS AÇIKLAMA METNİ ===\n' + caption);

  if (dryRun) {
    console.log('[DRY RUN] Reels MP4 ve 5 sahne önizleme karesi üretildi; Facebook yüklemesi atlandı.');
    return;
  }

  const pub = await publishFacebookReel(mp4Path, caption);
  console.log(`🎉 FACEBOOK REELS YAYINLANDI! Video ID: ${pub.videoId} | Link: ${pub.permalink}`);
}

main().catch((err) => {
  console.error('❌ Reels Hatası:', err.message);
  process.exit(1);
});
