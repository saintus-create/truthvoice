# TruthVoice — Requirements

## User request
- A lie detecting audio app.
- Multiple ways to neatly and cleanly upload, or otherwise provide media.

## Functional requirements
1. Provide media via any of: live mic recording, drag-and-drop (anywhere), file browse/upload, pasted URL, clipboard paste (Ctrl+V), built-in sample clips, and an optional transcript field.
2. Play back the provided audio; show waveform and pitch contour visualizations.
3. Analyze vocal stress indicators: pitch variability, jitter/tremor, volume shifts, hesitation/pauses, spectral tension, plus filler-word rate when a transcript is given.
4. Present an exploratory truthfulness estimate (stress score 0–100 with bands) and per-indicator explanations in plain language.
5. Always display a clear disclaimer that vocal stress analysis is not a scientific polygraph and cannot prove lying.
6. Keep a short local history of past analyses (metadata only, no audio stored) with the ability to clear it.
7. Handle errors gracefully: unsupported format, silent/too-short audio, mic denied, URL fetch/CORS failure — each with a helpful next step.
8. Privacy: all analysis on-device; audio is never uploaded.

## Non-goals
- No server, accounts, or database (static client-only app).
- No claim of forensic accuracy; no identifying speakers.
