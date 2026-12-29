/* On-device vocal-stress analysis. Everything runs in the browser with the
   Web Audio API — audio is never uploaded anywhere. */

export interface PitchFrame {
  t: number; // seconds
  rms: number;
  pitch: number | null; // Hz, null when unvoiced/silent
  centroid: number; // Hz
}

export interface Indicator {
  id: string;
  label: string;
  score: number; // 0-100, higher = more stress-like
  detail: string;
  hint: string;
}

export interface AnalysisResult {
  score: number; // 0-100 overall stress estimate
  band: "calm" | "mixed" | "elevated";
  bandLabel: string;
  bandBlurb: string;
  indicators: Indicator[];
  frames: PitchFrame[];
  waveformPeaks: number[]; // 0..1 amplitudes for charting
  duration: number; // seconds analyzed
  voicedRatio: number; // 0..1
  pitchMean: number; // Hz
  fillerPer100: number | null;
  confidence: "low" | "medium" | "high";
}

const TARGET_SR = 16000;
const MAX_ANALYZE_SEC = 120;

export async function decodeToMono(blob: Blob): Promise<{ data: Float32Array; sampleRate: number; duration: number }> {
  const raw = await blob.arrayBuffer();
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(raw.slice(0));
  } catch {
    await ctx.close().catch(() => undefined);
    throw new Error("This browser could not decode that file. Try an MP3, WAV, M4A, WebM or OGG audio clip.");
  }
  await ctx.close().catch(() => undefined);

  const seconds = Math.min(decoded.duration, MAX_ANALYZE_SEC);
  const len = Math.floor(seconds * TARGET_SR);
  const offline = new OfflineAudioContext(1, len, TARGET_SR);
  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.connect(offline.destination);
  src.start(0, 0, seconds);
  const rendered = await offline.startRendering();
  return { data: rendered.getChannelData(0), sampleRate: TARGET_SR, duration: rendered.duration };
}

/* ---------- small DSP helpers ---------- */

function mean(a: number[]): number { return a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0; }
function stdev(a: number[], m = mean(a)): number {
  if (a.length < 2) return 0;
  return Math.sqrt(a.reduce((s, v) => s + (v - m) * (v - m), 0) / a.length);
}
function clamp(v: number, lo = 0, hi = 100): number { return Math.max(lo, Math.min(hi, v)); }
/** Linear map: value in [a,b] -> [sLow,sHigh], clamped. */
function linMap(v: number, a: number, b: number, sLow: number, sHigh: number): number {
  if (b === a) return sLow;
  return clamp(sLow + ((v - a) / (b - a)) * (sHigh - sLow));
}

function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wLenRe = Math.cos(ang), wLenIm = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let wRe = 1, wIm = 0;
      for (let j = 0; j < len / 2; j++) {
        const uRe = re[i + j], uIm = im[i + j];
        const vRe = re[i + j + len / 2] * wRe - im[i + j + len / 2] * wIm;
        const vIm = re[i + j + len / 2] * wIm + im[i + j + len / 2] * wRe;
        re[i + j] = uRe + vRe; im[i + j] = uIm + vIm;
        re[i + j + len / 2] = uRe - vRe; im[i + j + len / 2] = uIm - vIm;
        const nwRe = wRe * wLenRe - wIm * wLenIm;
        wIm = wRe * wLenIm + wIm * wLenRe; wRe = nwRe;
      }
    }
  }
}

function estimatePitch(x: Float32Array, sr: number): number | null {
  const n = x.length;
  let m = 0;
  for (let i = 0; i < n; i++) m += x[i];
  m /= n;
  let energy = 0;
  const xc = new Float32Array(n);
  for (let i = 0; i < n; i++) { xc[i] = x[i] - m; energy += xc[i] * xc[i]; }
  if (energy < 1e-6) return null;
  const minLag = Math.floor(sr / 400);
  const maxLag = Math.min(Math.floor(sr / 75), n - 2);
  let bestLag = -1, bestCorr = -Infinity;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr = 0;
    const lim = n - lag;
    for (let i = 0; i < lim; i++) corr += xc[i] * xc[i + lag];
    corr /= energy;
    if (corr > bestCorr) { bestCorr = corr; bestLag = lag; }
  }
  if (bestLag < 0 || bestCorr < 0.32) return null;
  return sr / bestLag;
}

function spectralCentroid(x: Float32Array, sr: number): number {
  const n = 1024;
  const re = new Float32Array(n), im = new Float32Array(n);
  for (let i = 0; i < n && i < x.length; i++) {
    const win = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
    re[i] = x[i] * win;
  }
  fft(re, im);
  let sum = 0, weighted = 0;
  for (let k = 1; k < n / 2; k++) {
    const mag = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
    sum += mag;
    weighted += (k * sr) / n * mag;
  }
  return sum > 0 ? weighted / sum : 0;
}

/* ---------- main analysis ---------- */

export function analyzeSamples(data: Float32Array, sr: number, transcript: string): AnalysisResult {
  const WIN = 1024, HOP = 1024;
  const frames: PitchFrame[] = [];
  const rawRms: number[] = [];

  for (let start = 0; start + WIN <= data.length; start += HOP) {
    const seg = data.subarray(start, start + WIN);
    let ss = 0;
    for (let i = 0; i < seg.length; i++) ss += seg[i] * seg[i];
    rawRms.push(Math.sqrt(ss / seg.length));
  }
  const maxRms = Math.max(...rawRms, 0);
  const threshold = Math.max(0.012, maxRms * 0.1);

  for (let idx = 0; idx < rawRms.length; idx++) {
    const start = idx * HOP;
    const seg = data.subarray(start, start + WIN);
    const rms = rawRms[idx];
    const pitch = rms > threshold ? estimatePitch(seg, sr) : null;
    frames.push({ t: start / sr, rms, pitch, centroid: rms > threshold ? spectralCentroid(seg, sr) : 0 });
  }

  const duration = data.length / sr;
  const voiced = frames.filter((f) => f.pitch !== null);
  const voicedRatio = frames.length ? voiced.length / frames.length : 0;
  const pitches = voiced.map((f) => f.pitch as number);
  const pitchMean = mean(pitches);

  // Waveform peaks for display
  const PEAKS = 180;
  const peaks: number[] = [];
  const per = Math.max(1, Math.floor(data.length / PEAKS));
  for (let p = 0; p < PEAKS; p++) {
    let mx = 0;
    const from = p * per;
    for (let i = from; i < Math.min(data.length, from + per); i += 7) {
      const a = Math.abs(data[i]);
      if (a > mx) mx = a;
    }
    peaks.push(Math.min(1, mx));
  }

  const indicators: Indicator[] = [];
  const weights: Record<string, number> = {};

  const add = (id: string, label: string, score: number, detail: string, hint: string, weight: number) => {
    indicators.push({ id, label, score: Math.round(clamp(score, 2, 98)), detail, hint });
    weights[id] = weight;
  };

  if (voiced.length >= 8 && pitchMean > 0) {
    const semis = pitches.map((p) => 12 * Math.log2(p / pitchMean));
    const semiSd = stdev(semis);
    add("pitchVar", "Pitch variability", linMap(semiSd, 0.7, 3.4, 8, 92),
      `Pitch swung ±${semiSd.toFixed(1)} semitones around ${Math.round(pitchMean)} Hz`,
      "Stress often flattens or spikes pitch in unusual ways.", 0.2);

    // Jitter: mean absolute semitone step between adjacent voiced frames
    const steps: number[] = [];
    for (let i = 1; i < frames.length; i++) {
      const a = frames[i - 1].pitch, b = frames[i].pitch;
      if (a && b) steps.push(Math.abs(12 * Math.log2(b / a)));
    }
    const jitter = mean(steps);
    add("jitter", "Pitch jitter", linMap(jitter, 0.12, 0.9, 8, 92),
      `Average pitch step of ${jitter.toFixed(2)} semitones frame-to-frame`,
      "Unsteady pitch micro-shifts can accompany tension.", 0.13);

    // Tremor: 4-12 Hz oscillation amplitude in the detrended pitch contour
    const fps = sr / HOP;
    const series: number[] = frames.map((f) => (f.pitch ? 12 * Math.log2(f.pitch / pitchMean) : NaN));
    // interpolate gaps
    let last = 0;
    for (let i = 0; i < series.length; i++) {
      if (Number.isNaN(series[i])) series[i] = last; else last = series[i];
    }
    const detrended = series.map((v, i) => {
      const from = Math.max(0, i - 8), to = Math.min(series.length, i + 9);
      return v - mean(series.slice(from, to));
    });
    let tremorAmp = 0;
    for (let fHz = 3; fHz <= 13; fHz += 0.5) {
      let re = 0, im = 0;
      for (let i = 0; i < detrended.length; i++) {
        const ang = (2 * Math.PI * fHz * i) / fps;
        re += detrended[i] * Math.cos(ang);
        im += detrended[i] * Math.sin(ang);
      }
      tremorAmp = Math.max(tremorAmp, (2 / Math.max(1, detrended.length)) * Math.sqrt(re * re + im * im));
    }
    add("tremor", "Vocal tremor", linMap(tremorAmp, 0.06, 0.55, 8, 92),
      `Tremor-band oscillation of ${tremorAmp.toFixed(2)} semitones (4–12 Hz)`,
      "A fine voice shake is a classic tension signal.", 0.17);

    // Volume shifts
    const voicedRms = voiced.map((f) => f.rms);
    const cv = mean(voicedRms) > 0 ? stdev(voicedRms) / mean(voicedRms) : 0;
    add("volume", "Volume shifts", linMap(cv, 0.3, 0.95, 8, 90),
      `Loudness varied with a spread of ${(cv * 100).toFixed(0)}% across phrases`,
      "Sudden loud-quiet swings can hint at heightened arousal.", 0.15);

    // Spectral tension
    const cent = mean(voiced.map((f) => f.centroid));
    add("tension", "Spectral tension", linMap(cent, 1000, 2700, 8, 90),
      `Average brightness (spectral centroid) of ${Math.round(cent).toLocaleString()} Hz`,
      "Tense voices often sound brighter and thinner.", 0.13);

    // Hesitation
    let silenceRun = 0, longPauses = 0;
    for (const f of frames) {
      if (f.rms <= threshold) { silenceRun++; if (silenceRun === Math.ceil(0.35 * fps)) longPauses++; }
      else silenceRun = 0;
    }
    const pausesPerMin = duration > 0 ? longPauses / (duration / 60) : 0;
    const silenceRatio = 1 - voicedRatio;
    const hesScore = clamp(linMap(pausesPerMin, 1, 12, 10, 85) + Math.max(0, silenceRatio - 0.55) * 70);
    add("hesitation", "Hesitation & pauses", hesScore,
      `${longPauses} long pause${longPauses === 1 ? "" : "s"} (${pausesPerMin.toFixed(1)}/min)`,
      "Frequent stalls can occur when someone is searching for words.", 0.14);
  }

  // Optional transcript filler analysis
  let fillerPer100: number | null = null;
  const words = transcript.trim().toLowerCase().match(/[a-z']+/g) ?? [];
  if (words.length >= 8) {
    const fillers = new Set(["um", "uh", "umm", "uhh", "like", "you know", "actually", "basically", "literally", "well", "so", "maybe", "probably", "i mean"]);
    let count = 0;
    for (const w of words) if (fillers.has(w)) count++;
    fillerPer100 = (count / words.length) * 100;
    add("filler", "Filler & hedge words", linMap(fillerPer100, 0.5, 9, 8, 90),
      `${count} filler/hedge word${count === 1 ? "" : "s"} in ${words.length} words (${fillerPer100.toFixed(1)} per 100)`,
      "Heavy hedging can signal uncertainty or rehearsed answers.", 0.08);
  }

  const totalW = indicators.reduce((s, i) => s + (weights[i.id] ?? 0), 0) || 1;
  const score = Math.round(clamp(indicators.reduce((s, i) => s + i.score * (weights[i.id] ?? 0), 0) / totalW, 3, 97));

  const band: AnalysisResult["band"] = score <= 34 ? "calm" : score <= 64 ? "mixed" : "elevated";
  const bandLabel = band === "calm" ? "Calm pattern" : band === "mixed" ? "Mixed signals" : "Elevated stress";
  const bandBlurb =
    band === "calm"
      ? "The voice patterns look relaxed and steady. Nothing here stands out as stressed."
      : band === "mixed"
        ? "Some stress-like patterns are present, but they're mild and could be nerves, tiredness, or the topic itself."
        : "Several stress-like patterns showed up together. That can happen with deception — but also with fear, embarrassment, illness, or simply being put on the spot.";

  const confidence: AnalysisResult["confidence"] =
    duration >= 8 && voicedRatio >= 0.35 && voiced.length >= 40 ? "high" : duration >= 3.5 && voicedRatio >= 0.2 ? "medium" : "low";

  return { score, band, bandLabel, bandBlurb, indicators, frames, waveformPeaks: peaks, duration, voicedRatio, pitchMean, fillerPer100, confidence };
}

/* Band colors resolve to Material Design 3 semantic tokens defined in
   index.css (--tv-calm / --tv-mixed / --tv-elevated), so charts follow
   the active light/dark scheme automatically. */
export function bandColor(band: AnalysisResult["band"]): string {
  return band === "calm" ? "var(--tv-calm)" : band === "mixed" ? "var(--tv-mixed)" : "var(--tv-elevated)";
}

export function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}
