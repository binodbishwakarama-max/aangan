import { describe, expect, it } from "vitest";
import { validateArtifactFile } from "@/lib/media/magic-bytes";
import { classifyMicError } from "@/lib/media/browser-recorder";
import {
  TARGET_SAMPLE_RATE,
  analyzeAudioGuard,
  downsampleFloat32,
  encodePcm16Wav,
} from "@/lib/media/wav-encoder";

describe("media pipeline (WAV encoder, audio guard, mic classifier & magic bytes)", () => {
  it("encodes valid 44-byte 16kHz mono PCM WAV header and clamps out-of-range floats", () => {
    const samples = new Float32Array([-1.5, -0.5, 0, 0.5, 1.5]);
    const wav = encodePcm16Wav(samples, TARGET_SAMPLE_RATE);
    expect(wav.byteLength).toBe(44 + samples.length * 2);

    const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
    expect(Buffer.from(wav.subarray(0, 4)).toString("ascii")).toBe("RIFF");
    expect(Buffer.from(wav.subarray(8, 12)).toString("ascii")).toBe("WAVE");
    expect(Buffer.from(wav.subarray(12, 16)).toString("ascii")).toBe("fmt ");
    expect(view.getUint16(20, true)).toBe(1); // PCM
    expect(view.getUint16(22, true)).toBe(1); // mono
    expect(view.getUint32(24, true)).toBe(16000);
    expect(view.getUint16(34, true)).toBe(16);
    expect(view.getInt16(44, true)).toBe(-32768);
    expect(view.getInt16(44 + 8, true)).toBe(32767);
  });

  it("rejects <0.8s and silent pocket taps and clamps >29.5s strictly to 472,000 samples", () => {
    const shortBuf = new Float32Array(8000).fill(0.2); // 0.5s
    expect(analyzeAudioGuard(shortBuf, 16000)).toMatchObject({
      ok: false,
      reason: "too_short",
    });

    const silentBuf = new Float32Array(16000 * 2).fill(0.0001);
    expect(analyzeAudioGuard(silentBuf, 16000)).toMatchObject({
      ok: false,
      reason: "silent",
    });

    const longBuf = new Float32Array(16000 * 31).fill(0.15);
    const guarded = analyzeAudioGuard(longBuf, 16000);
    expect(guarded.ok).toBe(true);
    if (guarded.ok) {
      expect(guarded.clamped.length).toBe(472000);
      const wav = encodePcm16Wav(guarded.clamped, 16000);
      expect(wav.byteLength).toBeLessThanOrEqual(944_044);
    }
  });

  it("downsamples 48kHz to 16kHz cleanly", () => {
    const input = new Float32Array(4800).fill(0.25);
    const out = downsampleFloat32(input, 48000, 16000);
    expect(out.length).toBe(1600);
  });

  it("classifies microphone & in-app webview errors accurately", () => {
    expect(classifyMicError(new Error("x"), "Mozilla/5.0", false)).toBe(
      "insecure_context",
    );
    expect(
      classifyMicError(
        Object.assign(new Error("denied"), { name: "NotAllowedError" }),
        "Mozilla/5.0 WhatsApp/2.24",
        true,
      ),
    ).toBe("webview_blocked");
    expect(
      classifyMicError(
        Object.assign(new Error("busy"), { name: "NotReadableError" }),
        "Mozilla/5.0",
        true,
      ),
    ).toBe("mic_busy");
  });

  it("accepts JPEG/PNG/PDF and rejects .webp and .gif via magic bytes", () => {
    expect(validateArtifactFile(Buffer.from([0xff, 0xd8, 0xff, 0xe0])).ok).toBe(true);
    expect(validateArtifactFile(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d])).ok).toBe(true);
    expect(validateArtifactFile(Buffer.from("%PDF-1.7\n")).ok).toBe(true);
    expect(validateArtifactFile(Buffer.from("RIFF\x00\x00\x00\x00WEBP")).ok).toBe(false);
    expect(validateArtifactFile(Buffer.from("GIF89a\x01\x00")).ok).toBe(false);
  });
});
