# TruthVoice — Architecture

## Product
Browser-based lie-detecting audio app (exploratory vocal-stress analyzer). Records or accepts audio through multiple clean input methods, visualizes waveform + pitch contour, and computes vocal stress indicators (pitch variability, jitter/tremor, volume shifts, hesitation/pauses, spectral tension, filler words when a transcript is supplied). Presents a 0–100 stress score with plain-language bands and a prominent disclaimer: this is **not** a scientific polygraph and cannot determine whether someone is lying. All processing is 100% on-device (Web Audio API); no audio leaves the browser.

## Input methods (user-requested, multiple neat & clean ways)
1. **Live record** — microphone via `getUserMedia` + `MediaRecorder`, with live waveform (AnalyserNode), timer, pause-safe stop.
2. **Drag & drop** — global drop overlay + hero dropzone (files dropped anywhere on the page).
3. **Browse / upload** — file picker, accepts `audio/*` and common video containers (extracts audio track via `decodeAudioData`).
4. **Paste a link (URL)** — fetch audio from a URL the user pastes; CORS failures surface a helpful hint to download then drop the file.
5. **Paste from clipboard** — global Ctrl+V / Cmd+V handler captures copied audio files; button uses Clipboard API where permitted.
6. **Built-in samples** — two synthesized clips generated in-browser (calm steady vs. stressed trembling) so anyone can try instantly with no mic/file.
7. **Optional transcript** — textarea for filler/hedge-word analysis (um, uh, like, maybe…).

## Analysis (`client/src/lib/audioAnalysis.ts`, v2 calibrated engine)
- Decode with `AudioContext.decodeAudioData` (offline copy resampled to 16 kHz mono).
- Frames at 10 ms hop / 45 ms window: RMS, ZCR, Hann FFT features.
- Pitch via YIN (CMNDF + parabolic interpolation) with per-frame confidence — replaces raw autocorrelation.
- Glottal-cycle segmentation on voiced runs → true Praat-style jitter local % and shimmer local % (clinical cut-offs 1.04% / 3.81%).
- Voice quality: CPP (real cepstrum, local-baseline prominence) and HNR (autocorrelation-peak). Spectral tilt (low/high band energy), centroid.
- Prosody/timing: F0 median/range/variability (semitones), 4–12 Hz tremor-band modulation of F0, pause structure, syllable-nucleus speech rate, recording SNR.
- Scoring: per-feature logistic evidence anchored to published norms (not linear ramps), weighted by evidence strength for acute stress (F0 elevation strongest; hesitation weakest). Composite 0–100 → Calm (0–34), Mixed (35–64), Elevated (65–100), always shown with an uncertainty interval from voiced amount + SNR + missing features. Each indicator displays its measured value; a raw "Measured acoustics" panel exposes un-scored values.
- Honest limit (documented in code + UI): voice-stress acoustics measure arousal/tension, not deception; controlled studies show commercial VSA at chance for lie detection.
- Pitch contour + waveform data returned for canvas rendering.

## Design — Signal Noir
- **Movement:** dark instrument-panel / oscilloscope aesthetic, analytical not forensic.
- **Principles:** signal-first visuals, restrained teal-on-ink, honest uncertainty labeling, one-thumb mobile friendly.
- **Color:** ink `#0D1420`/`#151C2C`, signal teal `#42D6C4` (signature), amber `#FFB454` mixed, coral `#FF786F` elevated.
- **Typography:** IBM Plex Sans (UI) + IBM Plex Mono (readouts).
- **Signature elements:** live waveform canvas, pitch-contour chart, radial stress gauge, indicator bars.
- **Brand essence:** “Hear the stress, not the verdict.” — calm, curious, honest.

## Stack
Static Vite/React SPA (`web-db-user` template, server/db disabled — analysis is client-only). History of past results (metadata only) in `localStorage`.
