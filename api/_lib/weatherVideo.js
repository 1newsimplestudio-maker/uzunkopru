// Uzunköprü Günlük Hava Durumu 9:16 Animasyonlu Video & Telifsiz Arka Plan Müziği Motoru
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { renderWeatherVideoLayers } from './card.js';
import { renderPharmacyVideoLayers } from './pharmacyCard.js';

const execFileAsync = promisify(execFile);
const DURATION_SEC = 7;

// 100% Telifsiz, yumuşak sabah ambient piyano/pad melodisi (44.1 kHz Stereo PCM WAV)
export function createMorningAmbientWavBuffer(durationSec = DURATION_SEC) {
  const sampleRate = 44100;
  const totalSamples = Math.floor(sampleRate * durationSec);
  const numChannels = 2;
  const bytesPerSample = 2;
  const dataSize = totalSamples * numChannels * bytesPerSample;
  const buf = Buffer.alloc(44 + dataSize);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(numChannels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * numChannels * bytesPerSample, 28);
  buf.writeUInt16LE(numChannels * bytesPerSample, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  // Sıcak Fmaj9 -> Cmaj9 akor dizilimi & yumuşak sabah çan/piyano notaları
  const chord1 = [174.61, 261.63, 329.63, 392.0]; // F3, C4, E4, G4
  const chord2 = [130.81, 196.0, 246.94, 293.66]; // C3, G3, B3, D4
  const chimes = [
    { start: 0.25, freq: 523.25, pan: -0.25 },
    { start: 1.15, freq: 659.25, pan: 0.25 },
    { start: 2.05, freq: 587.33, pan: -0.15 },
    { start: 2.95, freq: 659.25, pan: 0.2 },
    { start: 3.75, freq: 440.0, pan: -0.2 },
    { start: 4.65, freq: 523.25, pan: 0.25 },
    { start: 5.55, freq: 587.33, pan: 0.0 },
  ];

  const twoPi = Math.PI * 2;
  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const masterFade = Math.min(1, t / 0.6) * Math.min(1, Math.max(0, (durationSec - t) / 0.9));

    // Akorlar arası yumuşak çapraz geçiş (3.5 sn civarı)
    const mix2 = Math.min(1, Math.max(0, (t - 3.1) / 0.8));
    const mix1 = 1 - mix2;

    let padL = 0;
    let padR = 0;
    for (let k = 0; k < 4; k++) {
      const f1 = chord1[k];
      const f2 = chord2[k];
      const s1 = Math.sin(twoPi * f1 * t) * 0.72 + Math.sin(twoPi * f1 * 2 * t) * 0.08;
      const s2 = Math.sin(twoPi * f2 * t) * 0.72 + Math.sin(twoPi * f2 * 2 * t) * 0.08;
      const panL = 0.85 + 0.15 * Math.sin(t * 0.5 + k);
      const panR = 0.85 - 0.15 * Math.sin(t * 0.5 + k);
      padL += (s1 * mix1 + s2 * mix2) * panL;
      padR += (s1 * mix1 + s2 * mix2) * panR;
    }
    padL *= 0.055;
    padR *= 0.055;

    let chimeL = 0;
    let chimeR = 0;
    for (const n of chimes) {
      const dt = t - n.start;
      if (dt < 0 || dt > 2.4) continue;
      const env = (1 - Math.exp(-dt / 0.045)) * Math.exp(-dt / 1.15);
      const tone = Math.sin(twoPi * n.freq * dt) * 0.85 + Math.sin(twoPi * n.freq * 2 * dt) * 0.12;
      const lGain = 0.5 * (1 - n.pan);
      const rGain = 0.5 * (1 + n.pan);
      chimeL += tone * env * lGain * 0.16;
      chimeR += tone * env * rGain * 0.16;
    }

    const outL = Math.max(-0.92, Math.min(0.92, (padL + chimeL) * masterFade));
    const outR = Math.max(-0.92, Math.min(0.92, (padR + chimeR) * masterFade));
    const offset = 44 + i * 4;
    buf.writeInt16LE(Math.round(outL * 32767), offset);
    buf.writeInt16LE(Math.round(outR * 32767), offset + 2);
  }

  return buf;
}

async function resolveAudioInput(tmpDir) {
  const customMp3 = path.join(process.cwd(), 'assets', 'audio', 'morning-ambient.mp3');
  if (fsSync.existsSync(customMp3)) {
    return { path: customMp3, source: 'custom-mp3', isTemp: false };
  }
  const customWav = path.join(process.cwd(), 'assets', 'audio', 'morning-ambient.wav');
  if (fsSync.existsSync(customWav)) {
    return { path: customWav, source: 'custom-wav', isTemp: false };
  }
  const synthPath = path.join(tmpDir, 'ambient.wav');
  await fs.writeFile(synthPath, createMorningAmbientWavBuffer(DURATION_SEC));
  return { path: synthPath, source: 'synthesized-morning-ambient', isTemp: true };
}

async function encodeStoryMp4(inputArgs, filterComplex, outMp4Path) {
  const ffmpegBin = process.env.FFMPEG_BIN || 'ffmpeg';
  await execFileAsync(
    ffmpegBin,
    [
      '-y',
      ...inputArgs,
      '-filter_complex', filterComplex,
      '-map', '[vout]',
      '-map', '[aout]',
      '-t', String(DURATION_SEC),
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-crf', '21',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', '128k',
      '-movflags', '+faststart',
      outMp4Path,
    ],
    { timeout: 60000, maxBuffer: 10 * 1024 * 1024 }
  );
  return fs.readFile(outMp4Path);
}

export async function renderAnimatedWeatherStoryBuffer(weather) {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'uzk-wvid-'));

  try {
    const layers = await renderWeatherVideoLayers(weather);
    const bridgePath = path.join(process.cwd(), 'assets', 'img', 'bridge-bg.jpg');
    const fxPath = path.join(tmpDir, 'fx.png');
    const headerPath = path.join(tmpDir, 'header.png');
    const iconPath = path.join(tmpDir, 'icon.png');
    const bottomPath = path.join(tmpDir, 'bottom.png');
    const outMp4Path = path.join(tmpDir, 'weather-story.mp4');

    const [, , , , audio] = await Promise.all([
      fs.writeFile(fxPath, layers.fxTilePng),
      fs.writeFile(headerPath, layers.uiHeaderOverlayPng),
      fs.writeFile(iconPath, layers.heroIconPng),
      fs.writeFile(bottomPath, layers.uiBottomGridPng),
      resolveAudioInput(tmpDir),
    ]);

    const isFallingFx = layers.iconType === 'rain' || layers.iconType === 'storm' || layers.iconType === 'snow';
    const fxSpeed = layers.iconType === 'snow' ? 75 : 220;
    const fxFilter = isFallingFx
      ? `[1:v]format=rgba,split[fx1][fx2];` +
        `[v1][fx1]overlay=x=0:y='mod(t*${fxSpeed},960)':shortest=1[v2];` +
        `[v2][fx2]overlay=x=0:y='mod(t*${fxSpeed},960)-960':shortest=1[v3]`
      : `[1:v]format=rgba,split[fx1][fx2];` +
        `[v1][fx1]overlay=x='mod(t*26,1080)':y=0:shortest=1[v2];` +
        `[v2][fx2]overlay=x='mod(t*26,1080)-1080':y=0:shortest=1[v3]`;

    const filterComplex = [
      `color=c=0x0a1628:s=1080x1920:r=30:d=${DURATION_SEC}[canvas]`,
      `[0:v]scale=2160:1920:force_original_aspect_ratio=increase,crop=2160:1920,zoompan=z='1+0.00025*on':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${DURATION_SEC * 30}:s=1080x960:fps=30,format=yuv420p[bg]`,
      `[canvas][bg]overlay=x=0:y=0:shortest=1[v1]`,
      fxFilter,
      `[v3][2:v]overlay=x=0:y=0:shortest=1[v4]`,
      `[3:v]format=rgba[ico]`,
      `[v4][ico]overlay=x=732:y='426+9*sin(2*PI*t/3.6)':shortest=1[v5]`,
      `[4:v]format=rgba,fade=t=in:st=0.35:d=0.95:alpha=1[bot]`,
      `[v5][bot]overlay=x=0:y='if(lt(t,1.3),22*(1-t/1.3),0)':shortest=1[vout]`,
      `[5:a]afade=t=in:st=0:d=0.6,afade=t=out:st=${(DURATION_SEC - 0.9).toFixed(1)}:d=0.9,aresample=44100[aout]`,
    ].join(';');

    const inputArgs = [
      '-i', bridgePath,
      '-loop', '1', '-framerate', '30', '-t', String(DURATION_SEC), '-i', fxPath,
      '-loop', '1', '-framerate', '30', '-t', String(DURATION_SEC), '-i', headerPath,
      '-loop', '1', '-framerate', '30', '-t', String(DURATION_SEC), '-i', iconPath,
      '-loop', '1', '-framerate', '30', '-t', String(DURATION_SEC), '-i', bottomPath,
      '-stream_loop', '-1', '-i', audio.path,
    ];

    const mp4Buf = await encodeStoryMp4(inputArgs, filterComplex, outMp4Path);
    return { buffer: mp4Buf, durationSec: DURATION_SEC, audioSource: audio.source };
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

export async function renderAnimatedPharmacyStoryBuffer(data) {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'uzk-pvid-'));

  try {
    const layers = await renderPharmacyVideoLayers(data);
    const bgPath = path.join(tmpDir, 'bg.png');
    const wmPath = path.join(tmpDir, 'wm.png');
    const fxPath = path.join(tmpDir, 'fx.png');
    const framePath = path.join(tmpDir, 'frame.png');
    const listPath = path.join(tmpDir, 'list.png');
    const outMp4Path = path.join(tmpDir, 'pharmacy-story.mp4');

    const [, , , , , audio] = await Promise.all([
      fs.writeFile(bgPath, layers.bgPng),
      fs.writeFile(wmPath, layers.wmPng),
      fs.writeFile(fxPath, layers.fxPng),
      fs.writeFile(framePath, layers.framePng),
      fs.writeFile(listPath, layers.listPng),
      resolveAudioInput(tmpDir),
    ]);

    const filterComplex = [
      `[0:v]format=yuv420p[base]`,
      `[1:v]format=rgba[wm]`,
      `[base][wm]overlay=x='60-t*4':y='460-t*3':shortest=1[v1]`,
      `[2:v]format=rgba,split[fx1][fx2]`,
      `[v1][fx1]overlay=x='mod(t*18,1080)':y=0:shortest=1[v2]`,
      `[v2][fx2]overlay=x='mod(t*18,1080)-1080':y=0:shortest=1[v3]`,
      `[3:v]format=rgba[fr]`,
      `[v3][fr]overlay=x=0:y=0:shortest=1[v4]`,
      `[4:v]format=rgba,fade=t=in:st=0.25:d=0.95:alpha=1[lst]`,
      `[v4][lst]overlay=x=0:y='if(lt(t,1.2),24*(1-t/1.2),0)':shortest=1[vout]`,
      `[5:a]afade=t=in:st=0:d=0.6,afade=t=out:st=${(DURATION_SEC - 0.9).toFixed(1)}:d=0.9,aresample=44100[aout]`,
    ].join(';');

    const inputArgs = [
      '-loop', '1', '-framerate', '30', '-t', String(DURATION_SEC), '-i', bgPath,
      '-loop', '1', '-framerate', '30', '-t', String(DURATION_SEC), '-i', wmPath,
      '-loop', '1', '-framerate', '30', '-t', String(DURATION_SEC), '-i', fxPath,
      '-loop', '1', '-framerate', '30', '-t', String(DURATION_SEC), '-i', framePath,
      '-loop', '1', '-framerate', '30', '-t', String(DURATION_SEC), '-i', listPath,
      '-stream_loop', '-1', '-i', audio.path,
    ];

    const mp4Buf = await encodeStoryMp4(inputArgs, filterComplex, outMp4Path);
    return { buffer: mp4Buf, durationSec: DURATION_SEC, audioSource: audio.source };
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}
