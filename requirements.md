# TruthVoice — Requirements

## User request
- A lie detecting audio app.
- Multiple ways to neatly and cleanly upload, or otherwise provide media.

## Functional requirements
1. Provide media via any of: live mic recording, drag-and-drop (anywhere), file browse/upload, pasted URL, clipboard paste (Ctrl+V), built-in sample clips, and an optional transcript field.
2. Play back the provided audio; show waveform and pitch contour visualizations.
3. Analyze vocal stress acoustics with a calibrated engine: YIN pitch tracking, true cycle-to-cycle jitter/shimmer (Praat-style), CPP voice quality, HNR breathiness, spectral tilt, tremor-band modulation, pause structure and speech rate, plus filler-word rate when a transcript is given. Every indicator shows its measured value in real units.
4. Present a stress score 0–100 with bands AND an uncertainty interval (wider for short/noisy clips), per-indicator measured values with plain-language explanations, and a raw measured-acoustics readout. Scoring uses logistic evidence anchored to published normative values, weighted by strength of evidence for acute stress. The app never claims to detect lies.
5. Always display a clear disclaimer that vocal stress analysis is not a scientific polygraph and cannot prove lying.
6. Keep a short local history of past analyses (metadata only, no audio stored) with the ability to clear it.
7. Handle errors gracefully: unsupported format, silent/too-short audio, mic denied, URL fetch/CORS failure — each with a helpful next step.
8. Privacy: all analysis on-device; audio is never uploaded.

## Non-goals
- No server, accounts, or database (static client-only app).
- No claim of forensic accuracy; no identifying speakers.
