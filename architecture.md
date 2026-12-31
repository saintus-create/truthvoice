# TruthVoice — Architecture

## Product
TruthVoice is a privacy-first, browser-based statement-review tool for audio. Its primary workflow organizes transcript statements, user-supplied evidence, and possible internal wording discrepancies. It cannot infer a speaker's intent or determine truth from voice. The existing acoustic engine remains an explicitly separate stress-pattern readout and is never treated as evidence of deception. Audio, transcript, and review data remain in the browser; there is no server, database, or account flow.

## Input methods
1. **Live record** — microphone via `getUserMedia` + `MediaRecorder`, with live waveform and timer.
2. **Drag & drop** — global drop overlay and hero dropzone.
3. **Browse / upload** — file picker for audio and supported video containers (audio decoded via Web Audio).
4. **Paste a link** — fetch the supplied media URL; explain CORS failures.
5. **Paste from clipboard** — capture copied audio files where permitted.
6. **Built-in samples** — synthesized calm/stressed demo clips.
7. **Optional transcript** — supplied manually; used for filler counts and the statement-review ledger. There is no speech-to-text upload or transcription service.

## Statement evidence review (`client/src/lib/statementReview.ts`, `client/src/components/StatementReview.tsx`)
- Convert supplied text into editable statement lines at newlines and sentence boundaries; users may edit, add, or remove lines.
- Keep per-statement evidence status (`unreviewed`, `supported`, `challenged`, `mixed`, `insufficient`), a source/reference URL or label, and reviewer notes in React state only.
- Deterministically look for possible discrepancies between lines only when substantive words strongly overlap and an explicit negation or numeric detail differs. Explain that these are prompts for human review, not proof of contradiction or deception.
- Let the user explicitly export the local ledger as JSON. Do not automatically save transcripts/annotations or send them to a service. Export must contain no audio data and should be clearly user-initiated.
- No automated source lookup, credibility scoring, truth probability, or accusation language. “Supported” and “challenged” describe the supplied evidence record only.

## Acoustic analysis (`client/src/lib/audioAnalysis.ts`)
- Decode with `AudioContext.decodeAudioData` and resample to 16 kHz mono.
- 10 ms hop / 45 ms frames: RMS, zero-crossing rate, and Hann-windowed spectral features.
- YIN pitch tracker with per-frame confidence; cycle-to-cycle jitter/shimmer estimates; CPP, HNR, spectral tilt, centroid, pitch range/variability, tremor-band modulation, pause structure, speech-rate estimate, and SNR.
- Preserve the existing 0–100 heuristic stress-pattern estimate and clearly label its non-probabilistic range and recording-quality note. The scoring is exploratory, not validated as a stress, clinical, forensic, or deception measure. Acoustic values cannot imply that a statement is true or false and must not feed statement evidence statuses.
- Render waveform and pitch contour. Keep the stress panel visually subordinate to the claim/evidence workflow and repeat the limitation near the readout.

## Design — existing monochrome Material system
- Preserve the app's established tokenized Material layout, monochrome palette, and softened shadows.
- Give each transcript line a clean, compact evidence card with status, source, and notes; reserve warning styling for potential discrepancies and maintain clear mobile touch targets.
- Use neutral, descriptive labels (“Evidence review”, “Possible discrepancy”, “Vocal stress patterns”) rather than forensic or accusatory language.

## Stack and persistence
Static Vite/React SPA, server and database disabled. Audio analysis and statement comparison are client-side. Acoustic history metadata remains in `localStorage`; statement ledgers are transient React state until explicitly exported.
