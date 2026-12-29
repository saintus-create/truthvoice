/* Synthesized demo voices so anyone can try the app instantly — no mic needed.
   "Calm" = steady pitch, gentle phrasing. "Stressed" = rising pitch, tremor,
   jitter, rushed bursts and a long pause. */

function gate(phaseInCycle: number, onFrac: number): number {
  const edge = 0.08;
  if (phaseInCycle < onFrac - edge) return 1;
  if (phaseInCycle > onFrac + edge) return 0;
  const t = (phaseInCycle - (onFrac - edge)) / (2 * edge);
  return 0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, t)));
}

function encodeWav(samples: Float32Array, sr: number): Blob {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const writeStr = (off: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i)); };
  writeStr(0, "RIFF");
  v.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, sr, true);
  v.setUint32(28, sr * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  writeStr(36, "data");
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, Math.round(s * 32767), true);
  }
  return new Blob([buf], { type: "audio/wav" });
}

export function makeSampleBlob(kind: "calm" | "stressed"): Blob {
  const sr = 22050;
  const dur = 7;
  const n = sr * dur;
  const out = new Float32Array(n);
  let phase = 0;
  let jitterState = 0;

  for (let i = 0; i < n; i++) {
    const t = i / sr;
    let freq: number, amp = 0.55, g: number;

    if (kind === "calm") {
      freq = 118 + 9 * Math.sin(2 * Math.PI * 0.35 * t) + 5 * Math.sin(2 * Math.PI * 0.9 * t + 1);
      const cyc = (t % 0.62) / 0.62;
      g = gate(cyc, 0.72) * (0.82 + 0.18 * Math.sin(2 * Math.PI * 0.5 * t));
    } else {
      jitterState += (Math.random() - 0.5) * 24;
      jitterState *= 0.92;
      freq = 165 + 70 * (t / dur) + 20 * Math.sin(2 * Math.PI * 6.2 * t) + jitterState;
      const cyc = (t % 0.44) / 0.44;
      g = gate(cyc, 0.62) * (0.72 + 0.38 * Math.sin(2 * Math.PI * 6.5 * t));
      if (t > 3.1 && t < 3.9) g *= 0.06; // one long, telling pause
      amp = 0.62;
    }

    phase += (2 * Math.PI * freq) / sr;
    let s = Math.sin(phase) + 0.45 * Math.sin(2 * phase) + 0.2 * Math.sin(3 * phase);
    s /= 1.65;
    if (kind === "stressed") s += (Math.random() - 0.5) * 0.05; // breathy edge
    const fade = Math.min(1, Math.min(t, dur - t) / 0.25);
    out[i] = s * g * amp * fade;
  }
  return encodeWav(out, sr);
}
