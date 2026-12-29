export const TARGET_SAMPLE_RATE = 16_000;
export const MAX_RECORDING_SECONDS = 29.5;
export const MIN_RECORDING_SECONDS = 0.8;
export const MIN_SPEECH_RMS = 0.004;

export type AudioGuardResult =
  | {
      ok: true;
      clamped: Float32Array;
      durationSec: number;
      rms: number;
    }
  | {
      ok: false;
      reason: "too_short" | "silent";
      durationSec: number;
      rms: number;
    };

export function downsampleFloat32(
  samples: Float32Array,
  inputRate: number,
  targetRate: number = TARGET_SAMPLE_RATE,
): Float32Array {
  if (inputRate <= 0 || targetRate <= 0 || samples.length === 0) {
    return new Float32Array(0);
  }
  if (inputRate === targetRate) {
    return samples.slice();
  }
  const ratio = inputRate / targetRate;
  const outLength = Math.max(1, Math.floor(samples.length / ratio));
  const out = new Float32Array(outLength);
  for (let i = 0; i < outLength; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = samples[idx] ?? 0;
    const s1 = samples[Math.min(idx + 1, samples.length - 1)] ?? s0;
    out[i] = s0 + (s1 - s0) * frac;
  }
  return out;
}

export function analyzeAudioGuard(
  samples: Float32Array,
  sampleRate: number = TARGET_SAMPLE_RATE,
): AudioGuardResult {
  const maxFrames = Math.floor(MAX_RECORDING_SECONDS * sampleRate);
  const clamped =
    samples.length > maxFrames ? samples.subarray(0, maxFrames) : samples;
  const durationSec = sampleRate > 0 ? clamped.length / sampleRate : 0;

  let sumSq = 0;
  for (let i = 0; i < clamped.length; i++) {
    const v = clamped[i];
    sumSq += v * v;
  }
  const rms = clamped.length > 0 ? Math.sqrt(sumSq / clamped.length) : 0;

  if (durationSec < MIN_RECORDING_SECONDS) {
    return { ok: false, reason: "too_short", durationSec, rms };
  }
  if (rms < MIN_SPEECH_RMS) {
    return { ok: false, reason: "silent", durationSec, rms };
  }
  return { ok: true, clamped, durationSec, rms };
}

export function encodePcm16Wav(
  samples: Float32Array,
  sampleRate: number = TARGET_SAMPLE_RATE,
): Uint8Array {
  const numChannels = 1;
  const bitsPerSample = 16;
  const bytesPerSample = bitsPerSample / 8;
  const dataByteLength = samples.length * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  writeAscii(0, "RIFF");
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(8, "WAVE");
  writeAscii(12, "fmt ");
  view.setUint32(16, 16, true); // PCM subchunk size
  view.setUint16(20, 1, true); // AudioFormat = 1 (PCM)
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(36, "data");
  view.setUint32(40, dataByteLength, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Uint8Array(buffer);
}
