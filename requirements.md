# TruthVoice — Requirements

## Product intent
TruthVoice helps a person review spoken statements against independent evidence. It is not an automated lie detector: acoustic stress does not establish whether a claim is true or whether a speaker intends to deceive. The app must distinguish observable vocal measurements from claims and source-backed evidence.

## Functional requirements
1. Accept media through live microphone recording, drag-and-drop, file browse/upload, pasted URL, clipboard paste, or built-in samples. Provide an optional transcript field.
2. Play back supplied audio and show waveform and pitch-contour visualizations.
3. Run exploratory vocal-acoustic feature extraction on-device: YIN pitch tracking, cycle-to-cycle jitter/shimmer estimates, CPP, HNR, spectral tilt, tremor-band modulation, pauses, speech-rate estimate, and filler-word rate when a transcript is supplied. Show measured units, a clearly labeled heuristic non-probabilistic score range, and recording-quality limitations. Do not present these as validated stress measurements, clinical/forensic evidence, or truth evidence.
4. Make statement review the primary decision-support workflow. Split a supplied transcript into editable statement lines (newline/sentence boundaries); allow adding/removing lines, adding a source/reference and notes, and manually setting each line's evidence status to unreviewed, supported, challenged, mixed, or insufficient evidence.
5. Detect only conservative, explicit cross-line wording discrepancies (high text overlap plus changed negation or numeric details). Label them “possible discrepancy” for human review. Never convert these flags, evidence statuses, or vocal measurements into an accusation, lie probability, or intent verdict.
6. Provide an explicit user-triggered local JSON export of the review, with a warning that the file contains the transcript and annotations. Review data stays in memory until export or page close; it is not uploaded or automatically persisted.
7. Keep a short local history of acoustic analyses (metadata only, no audio stored) with the ability to clear it. Preserve a transcript with a history item only when supplied, on this device.
8. Handle errors gracefully: unsupported format, silent/too-short audio, mic denied, and URL fetch/CORS failure each provide a helpful next step.
9. Display a clear explanation that this product cannot determine whether someone is lying. A claim marked challenged is not proof of intentional deception; context and source reliability matter.

## Privacy and platform
- Static client-only app; no server, account system, or database.
- All audio processing and statement-comparison logic run in the browser. Never upload recordings or transcripts. A JSON report is created only when the user explicitly exports it.

## Non-goals
- No automated lie/truth classification or deception probability.
- No forensic, clinical, or employment/safety suitability claim; no speaker identification.
- No automated internet fact-checking or source credibility verdict. Users supply and assess independent evidence.
