import {
  MAX_RECORDING_SECONDS,
  TARGET_SAMPLE_RATE,
  analyzeAudioGuard,
  downsampleFloat32,
  encodePcm16Wav,
} from "@/lib/media/wav-encoder";

export type RecorderErrorCode =
  | "permission_denied"
  | "webview_blocked"
  | "mic_busy"
  | "no_mic"
  | "insecure_context"
  | "too_short"
  | "silent"
  | "unsupported";

export interface RecorderResult {
  wavBlob: Blob;
  durationSec: number;
}

export interface VoiceRecorderController {
  start(): Promise<void>;
  stop(): Promise<RecorderResult>;
  cancel(): void;
  isRecording(): boolean;
}

export interface VoiceRecorderOptions {
  maxSeconds?: number;
  onLevel?: (rms: number) => void;
  onTick?: (elapsedSec: number) => void;
  onAutoStop?: (result: RecorderResult) => void;
  onError?: (code: RecorderErrorCode) => void;
}

const IN_APP_WEBVIEW_RE =
  /(WhatsApp|Instagram|FBAN|FBAV|LinkedInApp|Line\/|MicroMessenger)/i;

export function classifyMicError(
  err: unknown,
  userAgent: string = typeof navigator !== "undefined" ? navigator.userAgent : "",
  isSecureContext: boolean = typeof window !== "undefined" ? window.isSecureContext : true,
): RecorderErrorCode {
  if (!isSecureContext) return "insecure_context";
  const name =
    typeof err === "object" && err !== null && "name" in err
      ? String((err as { name: unknown }).name)
      : "";
  if (IN_APP_WEBVIEW_RE.test(userAgent) && (name === "NotAllowedError" || !name)) {
    return "webview_blocked";
  }
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "permission_denied";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "mic_busy";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "no_mic";
  }
  return "unsupported";
}

export function createVoiceRecorder(
  opts: VoiceRecorderOptions = {},
): VoiceRecorderController {
  const maxSeconds = Math.min(opts.maxSeconds ?? MAX_RECORDING_SECONDS, MAX_RECORDING_SECONDS);
  let recording = false;
  let stream: MediaStream | null = null;
  let audioCtx: AudioContext | null = null;
  let recorder: MediaRecorder | null = null;
  let chunks: Blob[] = [];
  let pcmChunks: Float32Array[] = [];
  let rafId = 0;
  let tickTimer: ReturnType<typeof setInterval> | null = null;
  let maxTimer: ReturnType<typeof setTimeout> | null = null;
  let startedAt = 0;

  const cleanup = () => {
    recording = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    if (tickTimer) clearInterval(tickTimer);
    tickTimer = null;
    if (maxTimer) clearTimeout(maxTimer);
    maxTimer = null;
    if (stream) {
      // Critical on iOS Safari: stops earpiece routing so Bulbul playback stays loud
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
    if (audioCtx) {
      void audioCtx.close().catch(() => {});
      audioCtx = null;
    }
    recorder = null;
  };

  const buildWavFromSamples = (
    rawSamples: Float32Array,
    sampleRate: number,
  ): RecorderResult => {
    const resampled = downsampleFloat32(rawSamples, sampleRate, TARGET_SAMPLE_RATE);
    const guard = analyzeAudioGuard(resampled, TARGET_SAMPLE_RATE);
    if (!guard.ok) {
      opts.onError?.(guard.reason);
      throw new Error(guard.reason);
    }
    const wavBytes = encodePcm16Wav(guard.clamped, TARGET_SAMPLE_RATE);
    const buffer = wavBytes.buffer.slice(
      wavBytes.byteOffset,
      wavBytes.byteOffset + wavBytes.byteLength,
    ) as ArrayBuffer;
    return {
      wavBlob: new Blob([buffer], { type: "audio/wav" }),
      durationSec: guard.durationSec,
    };
  };

  return {
    isRecording: () => recording,

    async start() {
      if (recording) return;
      if (typeof window === "undefined" || !window.isSecureContext) {
        opts.onError?.("insecure_context");
        throw new Error("insecure_context");
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        const code = classifyMicError(new Error("missing"), navigator.userAgent, true);
        opts.onError?.(code);
        throw new Error(code);
      }

      // Synchronous gesture unlock for iOS Safari before any await
      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtxCtor) {
        audioCtx = new AudioCtxCtor();
        void audioCtx.resume().catch(() => {});
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
          },
        });
      } catch (err) {
        cleanup();
        const code = classifyMicError(err, navigator.userAgent, window.isSecureContext);
        opts.onError?.(code);
        throw new Error(code);
      }

      chunks = [];
      pcmChunks = [];
      recording = true;
      startedAt = Date.now();

      if (audioCtx && stream) {
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const data = new Float32Array(analyser.fftSize);
        const loop = () => {
          if (!recording) return;
          analyser.getFloatTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
          opts.onLevel?.(Math.sqrt(sum / data.length));
          rafId = requestAnimationFrame(loop);
        };
        rafId = requestAnimationFrame(loop);
      }

      if (typeof MediaRecorder !== "undefined" && stream) {
        const preferred = [
          "audio/mp4",
          "audio/webm;codecs=opus",
          "audio/webm",
        ].find((m) => MediaRecorder.isTypeSupported(m));
        recorder = preferred
          ? new MediaRecorder(stream, { mimeType: preferred })
          : new MediaRecorder(stream);
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data);
        };
        recorder.start(250);
      }

      tickTimer = setInterval(() => {
        if (!recording) return;
        opts.onTick?.((Date.now() - startedAt) / 1000);
      }, 200);

      maxTimer = setTimeout(async () => {
        if (!recording) return;
        try {
          const result = await this.stop();
          opts.onAutoStop?.(result);
        } catch {
          // onError already notified
        }
      }, maxSeconds * 1000);
    },

    async stop(): Promise<RecorderResult> {
      if (!recording) {
        throw new Error("not_recording");
      }
      const activeCtx = audioCtx;
      const activeRecorder = recorder;

      try {
        if (activeRecorder && activeRecorder.state !== "inactive") {
          await new Promise<void>((resolve) => {
            activeRecorder.onstop = () => resolve();
            activeRecorder.stop();
          });
        }

        const recordedBlob = new Blob(chunks, {
          type: activeRecorder?.mimeType || "audio/webm",
        });

        if (activeCtx && recordedBlob.size > 0) {
          const rawBuf = await recordedBlob.arrayBuffer();
          const decoded = await activeCtx.decodeAudioData(rawBuf.slice(0));
          const frameCount = Math.min(
            Math.ceil(decoded.duration * TARGET_SAMPLE_RATE),
            Math.floor(MAX_RECORDING_SECONDS * TARGET_SAMPLE_RATE),
          );
          const offline = new OfflineAudioContext(1, Math.max(1, frameCount), TARGET_SAMPLE_RATE);
          const src = offline.createBufferSource();
          src.buffer = decoded;
          src.connect(offline.destination);
          src.start(0);
          const rendered = await offline.startRendering();
          return buildWavFromSamples(rendered.getChannelData(0), TARGET_SAMPLE_RATE);
        }

        if (pcmChunks.length > 0 && activeCtx) {
          const total = pcmChunks.reduce((acc, c) => acc + c.length, 0);
          const merged = new Float32Array(total);
          let off = 0;
          for (const c of pcmChunks) {
            merged.set(c, off);
            off += c.length;
          }
          return buildWavFromSamples(merged, activeCtx.sampleRate);
        }

        opts.onError?.("too_short");
        throw new Error("too_short");
      } finally {
        cleanup();
      }
    },

    cancel() {
      cleanup();
    },
  };
}
