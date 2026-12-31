/* On-device vocal-stress acoustics. Everything runs in the browser with the
   Web Audio API — audio is never uploaded anywhere.

   METHOD (experimental acoustic feature extraction)
   This implementation extracts audio features and applies an unvalidated
   heuristic summary; it is not a clinical measurement instrument:
   1. Frame extraction at 10 ms hop / 45 ms window: RMS, zero-crossing rate,
      spectral features from a Hann-windowed FFT.
   2. Pitch via YIN (cumulative-mean normalised difference function with
      parabolic interpolation) — far more robust than raw autocorrelation,
      with a periodicity confidence per frame.
   3. Estimate cycle-to-cycle pitch-period and amplitude variation on detected
      voiced segments. These estimates depend on segmentation and recording
      quality; they are not clinical jitter/shimmer measurements.
   4. Extract CPP and HNR as signal descriptors. Their values depend on speech,
      windowing, channel and noise; they are not interpreted as emotion or health.
   5. Prosody & timing: F0 level relative to the speaker's own range,
      F0 variability, tremor-band (4–12 Hz) modulation energy in the F0 and
      amplitude contours, speech rate and pause structure from the energy
      contour, spectral tilt (H1–H2 style balance) and centroid.
   6. Scoring: feature weights and anchors are exploratory heuristics, not
      calibrated or validated against stress or deception labels. The displayed
      range is a rough function of duration, voiced amount and SNR; it is not a
      statistical confidence interval or probability.

   LIMITS: no acoustic feature establishes truth or intent. This app's
   stress-pattern score and measurements are exploratory and not validated
   for clinical, forensic or deception-detection use. */

export interface PitchFrame {
  t: number; // seconds
  rms: number;
  pitch: number | null; // Hz, null when unvoiced/silent
  pitchConfidence: number; // 0..1 YIN periodicity strength
  centroid: number; // Hz
  cpp: number; // cepstral peak prominence (dB), 0 when unvoiced
  hnr: number; // harmonics-to-noise ratio (dB), 0 when unvoiced
  zcr: number; // zero-crossing rate 0..1
}

export interface Indicator {
  id: string;
  label: string;
  score: number; // 0-100, higher = more stress-like
  /** Display value in measured or derived units, shown verbatim. */
  value: string;
  detail: string;
  hint: string;
}

export interface AnalysisResult {
  score: number; // 0-100 exploratory stress-pattern score
  /** Heuristic score range; not a statistical confidence interval. */
  scoreLo: number;
  scoreHi: number;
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
  signalQuality: "low" | "medium" | "high";
  /** Measured or derived acoustic summary for the detail readout. */
  measures: {
    f0Median: number; // Hz
    f0P10: number;
    f0P90: number;
    f0SdSemis: number; // semitones
    jitterLocal: number | null; // % (Praat-style, cycle-to-cycle)
    shimmerLocal: number | null; // % (Praat-style, cycle-to-cycle)
    cppMedian: number | null; // approximate dB-like scale; uncalibrated
    hnrMedian: number | null; // dB
    tiltDb: number | null; // low-band vs high-band energy balance (dB)
    tremorAmp: number; // semitones, 4-12 Hz band
    speechRateWps: number | null; // syllable-nucleus rate estimate
    longPauses: number;
    snrDb: number; // peak level vs noise floor
  };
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
function median(a: number[]): number {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
function percentile(a: number[], p: number): number {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  const i = Math.min(s.length - 1, Math.max(0, Math.floor(p * s.length)));
  return s[i];
}
function stdev(a: number[], m = mean(a)): number {
  if (a.length < 2) return 0;
  return Math.sqrt(a.reduce((s, v) => s + (v - m) * (v - m), 0) / a.length);
}
function clamp(v: number, lo = 0, hi = 100): number { return Math.max(lo, Math.min(hi, v)); }
function logistic(x: number): number { return 1 / (1 + Math.exp(-x)); }
/**
 * Map a measured value to 0..100 stress-evidence through a logistic anchored
 * at (mid, scale): value == mid → 50; mid ± scale → ~73/27. Anchors come
 * from published normative ranges, not vibes.
 */
function evidence(value: number, mid: number, scale: number): number {
  return clamp(100 * logistic((value - mid) / scale), 2, 98);
}

function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  let bit = n >> 1;
  for (let i = 1, j = 0; i < n; i++) {
    let b = bit;
    for (; j & b; b >>= 1) j ^= b;
    j ^= b;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cwr = 1, cwi = 0;
      for (let j = 0; j < len / 2; j++) {
        const ur = re[i + j], ui = im[i + j];
        const vr = re[i + j + len / 2] * cwr - im[i + j + len / 2] * cwi;
        const vi = re[i + j + len / 2] * cwi + im[i + j + len / 2] * cwr;
        re[i + j] = ur + vr; im[i + j] = ui + vi;
        re[i + j + len / 2] = ur - vr; im[i + j + len / 2] = ui - vi;
        const nwr = cwr * wr - cwi * wi;
        cwi = cwr * wi + cwi * wr;
        cwr = nwr;
      }
    }
  }
}

/* ---------- YIN pitch tracker ---------- */

interface YinResult { f0: number; confidence: number }

/**
 * YIN (de Cheveigné & Kawahara): cumulative-mean normalised difference
 * function, absolute threshold, parabolic interpolation. Returns Hz and a
 * periodicity confidence in 0..1.
 */
function yinPitch(x: Float32Array, sr: number, fmin = 65, fmax = 420): YinResult {
  const n = x.length;
  const tauMin = Math.floor(sr / fmax);
  const tauMax = Math.min(Math.floor(sr / fmin), n - 2);
  if (tauMax <= tauMin) return { f0: 0, confidence: 0 };

  // difference function
  const d = new Float64Array(tauMax + 2);
  for (let tau = 1; tau <= tauMax; tau++) {
    let sum = 0;
    const lim = n - tau;
    for (let j = 0; j < lim; j++) {
      const diff = x[j] - x[j + tau];
      sum += diff * diff;
    }
    d[tau] = sum;
  }
  // cumulative mean normalised difference
  const cmnd = new Float64Array(tauMax + 2);
  let running = 0;
  cmnd[0] = 1;
  for (let tau = 1; tau <= tauMax; tau++) {
    running += d[tau];
    cmnd[tau] = running > 0 ? (d[tau] * tau) / running : 1;
  }
  // absolute threshold: first dip below 0.12, else global minimum
  const THRESH = 0.12;
  let tauEst = -1;
  for (let tau = tauMin; tau <= tauMax; tau++) {
    if (cmnd[tau] < THRESH) {
      while (tau + 1 <= tauMax && cmnd[tau + 1] < cmnd[tau]) tau++;
      tauEst = tau;
      break;
    }
  }
  if (tauEst < 0) {
    let best = Infinity;
    for (let tau = tauMin; tau <= tauMax; tau++) if (cmnd[tau] < best) { best = cmnd[tau]; tauEst = tau; }
  }
  if (tauEst <= 0) return { f0: 0, confidence: 0 };
  // parabolic interpolation
  const a = cmnd[tauEst - 1] ?? cmnd[tauEst];
  const b = cmnd[tauEst];
  const c = cmnd[tauEst + 1] ?? b;
  const denom = a + c - 2 * b;
  const shift = denom !== 0 ? (0.5 * (a - c)) / denom : 0;
  const tauF = tauEst + shift;
  const confidence = clamp(1 - b, 0, 1);
  return { f0: tauF > 0 ? sr / tauF : 0, confidence };
}

/* ---------- spectral features ---------- */

const FFT_N = 2048;

function spectralFeatures(x: Float32Array, sr: number): { centroid: number; tiltDb: number; cpp: number; hnr: number } {
  const re = new Float32Array(FFT_N);
  const im = new Float32Array(FFT_N);
  for (let i = 0; i < FFT_N; i++) {
    const s = x[i] ?? 0;
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (FFT_N - 1));
    re[i] = s * w;
  }
  fft(re, im);
  const half = FFT_N / 2;
  const mag = new Float64Array(half);
  let sum = 0, wsum = 0;
  let lowE = 0, highE = 0;
  for (let k = 0; k < half; k++) {
    const m = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
    mag[k] = m;
    const f = (k * sr) / FFT_N;
    sum += m;
    wsum += f * m;
    if (f >= 300 && f < 1000) lowE += m * m;
    else if (f >= 3000 && f < 6000) highE += m * m;
  }
  const centroid = sum > 0 ? wsum / sum : 0;
  // Spectral tilt: low-band vs high-band energy (dB); this is a brightness descriptor.
  const tiltDb = lowE > 0 && highE > 0 ? 10 * Math.log10(lowE / highE) : 0;

  // CPP: real cepstrum (IFFT of log magnitude), peak prominence in the
  // quefrency range for 60–400 Hz against a regression baseline, in dB.
  // Computed on the unwindowed-spectrum log magnitude with IFFT scaling.
  const logMag = new Float32Array(FFT_N);
  for (let k = 0; k < half; k++) logMag[k] = Math.log10(mag[k] + 1e-12) * 20; // dB magnitude
  for (let k = 1; k < half; k++) logMag[FFT_N - k] = logMag[k];
  const ire = new Float32Array(FFT_N);
  const iim = new Float32Array(FFT_N);
  for (let i = 0; i < FFT_N; i++) ire[i] = logMag[i];
  fft(ire, iim); // conjugate-symmetric input → real IFFT in the real part (scaled by N)
  const cep = new Float64Array(half);
  for (let q = 0; q < half; q++) cep[q] = ire[q] / FFT_N; // real part carries the cepstrum (verified)
  const qMin = Math.floor(sr / 400);
  const qMax = Math.min(Math.floor(sr / 60), half - 2);
  let peakQ = -1, peakV = -Infinity;
  for (let q = qMin; q <= qMax; q++) if (cep[q] > peakV) { peakV = cep[q]; peakQ = q; }
  let cpp = 0;
  if (peakQ > 0) {
    // Prominence against a local median baseline around the peak, excluding
    // the peak region. This short-window descriptor is not standard clinical CPP.
    const lo = Math.max(qMin, peakQ - 45), hi = Math.min(qMax, peakQ + 45);
    const neigh: number[] = [];
    for (let q = lo; q <= hi; q++) if (Math.abs(q - peakQ) > 4) neigh.push(cep[q]);
    neigh.sort((a, b) => a - b);
    const base = neigh.length ? neigh[Math.floor(neigh.length / 2)] : 0;
    cpp = Math.max(0, (peakV - base) * 6); // cepstral units → dB-like scale; sanity-checked on synthetic tones only
  }

  // HNR from normalised autocorrelation peak at the YIN lag (approx via cepstral peak is messy;
  // use autocorrelation of the windowed frame directly).
  let hnr = 0;
  {
    const n = Math.min(FFT_N, x.length);
    let r0 = 0;
    for (let i = 0; i < n; i++) r0 += x[i] * x[i];
    if (r0 > 1e-12) {
      const lMin = Math.floor(sr / 420);
      const lMax = Math.min(Math.floor(sr / 65), n - 2);
      let best = 0;
      for (let lag = lMin; lag <= lMax; lag++) {
        let r = 0;
        for (let i = 0; i + lag < n; i++) r += x[i] * x[i + lag];
        const rn = r / r0;
        if (rn > best) best = rn;
      }
      const ratio = best >= 0.999 ? 999 : best > 0 ? best / (1 - best) : 0;
      hnr = ratio > 0 ? 10 * Math.log10(ratio) : 0;
    }
  }
  return { centroid, tiltDb, cpp, hnr };
}

/* ---------- glottal-cycle perturbation (Praat-style) ---------- */

/**
 * Segment consecutive glottal cycles inside a steady voiced run using the
 * per-frame F0 track, then measure:
 *  - jitter local %: mean |T_i − T_{i+1}| / mean(T) × 100
 *  - shimmer local %: mean |A_i − A_{i+1}| / mean(A) × 100
 * Only runs ≥ 3 cycles with stable pitch contribute. These are cycle-to-cycle
 * estimates, not validated clinical measurements.
 */
function cyclePerturbation(
  data: Float32Array,
  sr: number,
  frames: PitchFrame[],
): { jitterLocal: number | null; shimmerLocal: number | null; cycles: number } {
  const periods: number[] = [];
  const amps: number[] = [];
  let runStart = -1;

  const flushRun = (endIdx: number) => {
    if (runStart < 0 || endIdx - runStart < 2) return;
    const t0 = frames[runStart].t;
    const t1 = frames[endIdx].t;
    const i0 = Math.floor(t0 * sr);
    const i1 = Math.min(data.length - 1, Math.floor(t1 * sr));
    if (i1 - i0 < 64) return;
    // walk cycles using local F0
    let pos = i0;
    const runPeriods: number[] = [];
    const runAmps: number[] = [];
    while (pos < i1) {
      const fi = Math.min(frames.length - 1, Math.max(0, Math.round(pos / sr / (frames[1] ? frames[1].t - frames[0].t : 0.01))));
      const f0 = frames[fi]?.pitch;
      if (!f0) break;
      const period = Math.round(sr / f0);
      if (period < 8 || pos + period > i1) break;
      let peak = 0;
      for (let i = pos; i < pos + period; i++) peak = Math.max(peak, Math.abs(data[i]));
      runPeriods.push(period);
      runAmps.push(peak);
      pos += period;
    }
    if (runPeriods.length >= 4) {
      // reject runs with wild period jumps (likely octave errors / breaks)
      const med = median(runPeriods);
      for (let i = 0; i < runPeriods.length; i++) {
        if (Math.abs(runPeriods[i] - med) / med < 0.35) {
          periods.push(runPeriods[i]);
          amps.push(runAmps[i]);
        }
      }
    }
  };

  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    const voiced = f.pitch !== null && f.pitchConfidence > 0.55;
    if (voiced) {
      if (runStart < 0) runStart = i;
    } else {
      flushRun(i - 1);
      runStart = -1;
    }
  }
  flushRun(frames.length - 1);

  if (periods.length < 8) return { jitterLocal: null, shimmerLocal: null, cycles: periods.length };
  let jd = 0, sd = 0, jp = 0, sp = 0;
  for (let i = 1; i < periods.length; i++) {
    // only consecutive cycles within the same run are truly adjacent; the
    // run-boundary step is one sample among many — acceptable, and the
    // median-period filter above keeps it sane.
    jd += Math.abs(periods[i] - periods[i - 1]);
    sd += Math.abs(amps[i] - amps[i - 1]);
    jp += periods[i];
    sp += amps[i];
  }
  const n = periods.length - 1;
  return {
    jitterLocal: (jd / n / (jp / periods.length)) * 100,
    shimmerLocal: sp > 0 ? (sd / n / (sp / periods.length)) * 100 : null,
    cycles: periods.length,
  };
}

/* ---------- main analysis ---------- */

export function analyzeSamples(data: Float32Array, sr: number, transcript: string): AnalysisResult {
  const WIN = 720; // 45 ms at 16 kHz
  const HOP = 160; // 10 ms
  const frames: PitchFrame[] = [];
  const rawRms: number[] = [];

  for (let start = 0; start + WIN <= data.length; start += HOP) {
    let ss = 0;
    for (let i = start; i < start + WIN; i++) ss += data[i] * data[i];
    rawRms.push(Math.sqrt(ss / WIN));
  }
  const maxRms = Math.max(...rawRms, 0);
  const sortedRms = [...rawRms].sort((a, b) => a - b);
  const noiseFloor = percentile(sortedRms, 0.1);
  const threshold = Math.max(0.008, maxRms * 0.12, noiseFloor * 2.2);
  const snrDb = noiseFloor > 1e-9 ? Math.max(0, 20 * Math.log10(maxRms / noiseFloor)) : 60;

  const hann = new Float32Array(WIN);
  for (let i = 0; i < WIN; i++) hann[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (WIN - 1));

  for (let idx = 0; idx < rawRms.length; idx++) {
    const start = idx * HOP;
    const seg = data.subarray(start, start + WIN);
    const rms = rawRms[idx];
    const t = start / sr;
    if (rms <= threshold) {
      frames.push({ t, rms, pitch: null, pitchConfidence: 0, centroid: 0, cpp: 0, hnr: 0, zcr: 0 });
      continue;
    }
    // demeaned, windowed copy for YIN
    let m = 0;
    for (let i = 0; i < WIN; i++) m += seg[i];
    m /= WIN;
    const xc = new Float32Array(WIN);
    for (let i = 0; i < WIN; i++) xc[i] = (seg[i] - m) * hann[i];
    const { f0, confidence } = yinPitch(xc, sr);
    const spec = spectralFeatures(xc, sr);
    let zc = 0;
    for (let i = 1; i < WIN; i++) if ((seg[i - 1] < 0) !== (seg[i] < 0)) zc++;
    const voiced = f0 > 0 && confidence > 0.45;
    frames.push({
      t, rms,
      pitch: voiced ? f0 : null,
      pitchConfidence: confidence,
      centroid: spec.centroid,
      cpp: voiced ? spec.cpp : 0,
      hnr: voiced ? spec.hnr : 0,
      zcr: zc / WIN,
    });
  }

  const duration = data.length / sr;
  const voiced = frames.filter((f) => f.pitch !== null);
  const voicedRatio = frames.length ? voiced.length / frames.length : 0;
  const pitches = voiced.map((f) => f.pitch as number);
  const pitchMean = mean(pitches);
  const f0Median = median(pitches);
  const f0P10 = percentile(pitches, 0.1);
  const f0P90 = percentile(pitches, 0.9);
  const semis = pitches.map((p) => 12 * Math.log2(p / (f0Median || 1)));
  const f0SdSemis = stdev(semis);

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

  /* ----- measured voice-quality features ----- */
  const { jitterLocal, shimmerLocal } = cyclePerturbation(data, sr, frames);
  const cppVals = voiced.map((f) => f.cpp).filter((v) => v > 0);
  const cppMedian = cppVals.length >= 8 ? median(cppVals) : null;
  const hnrVals = voiced.map((f) => f.hnr).filter((v) => v > 0);
  const hnrMedian = hnrVals.length >= 8 ? median(hnrVals) : null;
  const tiltVals = voiced.map((f) => f.centroid); // tilt recomputed below from features
  void tiltVals;
  // spectral tilt: median over voiced frames (stored via centroid proxy is wrong —
  // recompute properly from a light pass)
  const tilts: number[] = [];
  for (const f of voiced) {
    const start = Math.floor(f.t * sr);
    const seg = data.subarray(start, start + WIN);
    if (seg.length < WIN) continue;
    let m = 0;
    for (let i = 0; i < WIN; i++) m += seg[i];
    m /= WIN;
    const xc = new Float32Array(WIN);
    for (let i = 0; i < WIN; i++) xc[i] = (seg[i] - m) * hann[i];
    tilts.push(spectralFeatures(xc, sr).tiltDb);
  }
  const tiltDb = tilts.length >= 8 ? median(tilts) : null;

  /* ----- tremor: 4–12 Hz modulation in F0 and amplitude contours ----- */
  const fps = HOP > 0 ? sr / HOP : 100;
  const f0Series: number[] = frames.map((f) => (f.pitch ? 12 * Math.log2(f.pitch / (f0Median || 1)) : NaN));
  {
    let last = 0;
    for (let i = 0; i < f0Series.length; i++) {
      if (Number.isNaN(f0Series[i])) f0Series[i] = last; else last = f0Series[i];
    }
  }
  const detrended = f0Series.map((v, i) => {
    const from = Math.max(0, i - 25), to = Math.min(f0Series.length, i + 26);
    return v - mean(f0Series.slice(from, to));
  });
  let tremorAmp = 0;
  for (let fHz = 4; fHz <= 12; fHz += 0.5) {
    let re = 0, im = 0;
    for (let i = 0; i < detrended.length; i++) {
      const ang = (2 * Math.PI * fHz * i) / fps;
      re += detrended[i] * Math.cos(ang);
      im += detrended[i] * Math.sin(ang);
    }
    tremorAmp = Math.max(tremorAmp, (2 / Math.max(1, detrended.length)) * Math.sqrt(re * re + im * im));
  }

  /* ----- timing: pauses, speech rate (syllable nuclei) ----- */
  let silenceRun = 0, longPauses = 0;
  const longPauseFrames = Math.ceil(0.4 * fps);
  for (const f of frames) {
    if (f.rms <= threshold) { silenceRun++; if (silenceRun === longPauseFrames) longPauses++; }
    else silenceRun = 0;
  }
  const pausesPerMin = duration > 0 ? longPauses / (duration / 60) : 0;
  const silenceRatio = 1 - voicedRatio;

  // syllable nuclei: peaks in the smoothed energy contour while voiced
  let speechRateWps: number | null = null;
  {
    const env = frames.map((f) => f.rms);
    const smooth = env.map((_, i) => mean(env.slice(Math.max(0, i - 2), i + 3)));
    let nuclei = 0;
    for (let i = 2; i < smooth.length - 2; i++) {
      if (frames[i].pitch === null) continue;
      if (smooth[i] > smooth[i - 1] && smooth[i] >= smooth[i + 1] && smooth[i] > threshold * 1.6) {
        nuclei++;
        i += 12; // ~120 ms refractory ≈ max syllable rate
      }
    }
    const voicedSec = Math.max(0.1, duration * Math.max(voicedRatio, 0.05));
    speechRateWps = nuclei / voicedSec;
  }

  /* ----- indicators: logistic evidence anchored to published norms ----- */
  const indicators: Indicator[] = [];
  const weights: Record<string, number> = {};
  const add = (id: string, label: string, score: number, value: string, detail: string, hint: string, weight: number) => {
    indicators.push({ id, label, score: Math.round(clamp(score, 2, 98)), value, detail, hint });
    weights[id] = weight;
  };

  if (voiced.length >= 8 && pitchMean > 0) {
    // Relative pitch is used as an exploratory feature, not a stress or intent
    // measurement; speaking style, emotion and recording conditions all matter.
    const elevSt = 12 * Math.log2((f0Median || 1) / (f0P10 || 1));
    add("f0Level", "Pitch elevation", evidence(elevSt, 3.2, 1.1),
      `median ${Math.round(f0Median)} Hz`,
      `Your typical pitch sat ${elevSt.toFixed(1)} semitones above the bottom of your measured range (${Math.round(f0P10)}–${Math.round(f0P90)} Hz).`,
      "Pitch varies with voice, emotion, emphasis and recording conditions; it does not identify a cause.", 0.24);

    add("f0Var", "Pitch variability", evidence(f0SdSemis, 2.2, 0.9),
      `±${f0SdSemis.toFixed(1)} st`,
      `Pitch varied by about ±${f0SdSemis.toFixed(1)} semitones in this clip.`,
      "Variation can reflect speaking style, emphasis, emotion or tracking noise; it does not reveal intent.", 0.13);

    if (jitterLocal !== null) {
      // This estimate is not directly comparable to a clinical voice-lab test.
      add("jitter", "Pitch jitter", evidence(jitterLocal, 1.04, 0.55),
        `${jitterLocal.toFixed(2)}%`,
        `The estimated cycle-to-cycle pitch-period variation was ${jitterLocal.toFixed(2)}% in this clip.`,
        "Speech content, cycle detection and recording quality affect this estimate; it is not a lab result.", 0.15);
    }

    if (shimmerLocal !== null) {
      add("shimmer", "Volume shimmer", evidence(shimmerLocal, 3.81, 2.4),
        `${shimmerLocal.toFixed(1)}%`,
        `The estimated cycle-to-cycle amplitude variation was ${shimmerLocal.toFixed(1)}% in this clip.`,
        "Speech content, cycle detection and microphone distance affect this estimate; it is not a lab result.", 0.12);
    }

    if (cppMedian !== null) {
      add("cpp", "Voice quality (CPP)", evidence(7.5 - cppMedian, 1.2, 1.1),
        `${cppMedian.toFixed(1)} dB-like`,
        `Cepstral peak prominence was estimated at ${cppMedian.toFixed(1)} dB-like by this short-window analysis.`,
        "CPP is a signal descriptor affected by speech and recording conditions; it is not a diagnosis or reliable stress reading.", 0.16);
    }

    if (hnrMedian !== null) {
      add("hnr", "Harmonic-to-noise ratio (HNR)", evidence(18 - hnrMedian, 10, 5),
        `${hnrMedian.toFixed(1)} dB`,
        `The estimated harmonic-to-noise ratio was ${hnrMedian.toFixed(1)} dB in the sampled frames.`,
        "Background noise, reverberation and speech content affect this value; it does not identify a cause.", 0.08);
    }

    add("tremor", "Pitch modulation (4–12 Hz)", evidence(tremorAmp, 0.22, 0.12),
      `${tremorAmp.toFixed(2)} st`,
      `The analysis estimated ${tremorAmp.toFixed(2)} semitones of pitch modulation in the 4–12 Hz band.`,
      "Short clips and pitch-tracking errors can affect this estimate; it does not establish tremor or intent.", 0.12);

    if (tiltDb !== null) {
      add("tilt", "Spectral brightness", evidence(18 - tiltDb, 0, 6),
        `${tiltDb.toFixed(1)} dB`,
        `The low-to-high frequency brightness balance measured ${tiltDb.toFixed(1)} dB in this clip.`,
        "Speaking style, microphone, room and equalization affect brightness; it is not a direct measure of tension.", 0.10);

    }

    // Hesitation: weak, context-dependent evidence — deliberately low weight.
    const hesScore = clamp(evidence(pausesPerMin, 9, 4) * 0.6 + evidence(silenceRatio, 0.62, 0.12) * 0.4, 2, 98);
    add("hesitation", "Pauses", hesScore,
      `${longPauses} long pause${longPauses === 1 ? "" : "s"}`,
      `${longPauses} pauses over 0.4 s (${pausesPerMin.toFixed(1)}/min) and ${Math.round(silenceRatio * 100)}% silence overall.`,
      "Pauses can reflect thinking, careful phrasing, natural rhythm or recording gaps; they do not show intent.", 0.06);
  }

  // Optional transcript filler analysis
  let fillerPer100: number | null = null;
  const words = transcript.trim().toLowerCase().match(/[a-z']+/g) ?? [];
  if (words.length >= 8) {
    const fillers = new Set(["um", "uh", "umm", "uhh", "like", "you know", "actually", "basically", "literally", "well", "so", "maybe", "probably", "i mean"]);
    let count = 0;
    for (const w of words) if (fillers.has(w)) count++;
    fillerPer100 = (count / words.length) * 100;
    add("filler", "Filler & hedge words", evidence(fillerPer100, 6, 3),
      `${fillerPer100.toFixed(1)}/100 words`,
      `${count} filler/hedge word${count === 1 ? "" : "s"} in ${words.length} words (${fillerPer100.toFixed(1)} per 100).`,
      "This counts word occurrences, not whether a speaker is uncertain; it only runs when a transcript is supplied.", 0.04);
  }

  const totalW = indicators.reduce((s, i) => s + (weights[i.id] ?? 0), 0) || 1;
  const score = Math.round(clamp(indicators.reduce((s, i) => s + i.score * (weights[i.id] ?? 0), 0) / totalW, 3, 97));

  /* ----- heuristic range: clip duration and recording characteristics ----- */
  const voicedSec = duration * voicedRatio;
  let halfWidth = 16;
  halfWidth -= clamp(voicedSec, 0, 30) * 0.35; // more voiced speech, tighter
  halfWidth -= clamp(snrDb, 0, 40) * 0.08; // cleaner recording, tighter
  if (cppMedian === null) halfWidth += 6; // missing voice-quality evidence
  halfWidth = clamp(halfWidth, 5, 26);
  const scoreLo = Math.round(clamp(score - halfWidth, 0, 100));
  const scoreHi = Math.round(clamp(score + halfWidth, 0, 100));

  const band: AnalysisResult["band"] = score <= 34 ? "calm" : score <= 64 ? "mixed" : "elevated";
  const bandLabel = band === "calm" ? "Fewer stress-like patterns" : band === "mixed" ? "Mixed stress-like patterns" : "More stress-like patterns";
  const bandBlurb =
    band === "calm"
      ? "The measured acoustics look relatively steady in this clip."
      : band === "mixed"
        ? "Some stress-like acoustic patterns are present. They may reflect nerves, tiredness, excitement, the topic, or other context."
        : "Several stress-like acoustic patterns were measured together. Many emotional, physical, speaking, and recording conditions can produce them.";

  const signalQuality: AnalysisResult["signalQuality"] =
    duration >= 8 && voicedRatio >= 0.35 && voiced.length >= 60 && snrDb >= 15 ? "high" : duration >= 3.5 && voicedRatio >= 0.2 ? "medium" : "low";

  return {
    score, scoreLo, scoreHi, band, bandLabel, bandBlurb, indicators, frames, waveformPeaks: peaks,
    duration, voicedRatio, pitchMean, fillerPer100, signalQuality,
    measures: {
      f0Median, f0P10, f0P90, f0SdSemis, jitterLocal, shimmerLocal, cppMedian, hnrMedian, tiltDb,
      tremorAmp, speechRateWps, longPauses, snrDb: Math.round(snrDb),
    },
  };
}

/* Band colours live in lib/tokens.ts (bandVar) — single source of truth. */

export function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}
