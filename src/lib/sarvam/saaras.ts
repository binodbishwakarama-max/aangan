import type { SarvamStepTelemetry } from "@/types/telemetry";
import { sarvamFetchForm } from "@/lib/sarvam/client";
import { measureSarvamStep } from "@/lib/sarvam/errors";
import { SARVAM_ENDPOINTS, SARVAM_MODELS } from "@/lib/sarvam/models";

const SAARAS_ENDPOINT = "https://api.sarvam.ai/speech-to-text";
const SAARAS_MODEL = "saaras:v4";
const MAX_KEYTERMS = 50;
const MAX_KEYTERM_LENGTH = 64;

interface SaarasSttRawResponse {
  request_id?: string;
  transcript?: string;
  language_code?: string | null;
  language_probability?: number | null;
}

export interface TranscribeVoiceResult {
  transcript: string;
  languageCode: string;
  languageProbability: number | null;
  matchedKeyterms: string[];
  telemetry: SarvamStepTelemetry;
}

/**
 * Sanitizes family dictionary keyterms for `saaras:v4`:
 * trims whitespace, drops empty items, clamps each item to <= 64 chars,
 * deduplicates case-insensitively while preserving first-seen casing, and caps at 50 items.
 */
export function sanitizeKeyterms(raw: string[]): string[] {
  const seen = new Set<string>();
  const cleaned: string[] = [];

  for (const item of raw) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    const clamped = trimmed.slice(0, MAX_KEYTERM_LENGTH);
    const normalizedKey = clamped.toLowerCase();
    if (seen.has(normalizedKey)) continue;
    seen.add(normalizedKey);
    cleaned.push(clamped);
    if (cleaned.length >= MAX_KEYTERMS) {
      break;
    }
  }

  return cleaned;
}

/**
 * Case-insensitive substring matcher returning matched keyterms in their original casing.
 */
export function findMatchedKeyterms(
  transcript: string,
  keyterms: string[],
): string[] {
  const normalizedTranscript = transcript.trim().toLowerCase();
  if (!normalizedTranscript) {
    return [];
  }

  const sanitized = sanitizeKeyterms(keyterms);
  return sanitized.filter((term) =>
    normalizedTranscript.includes(term.toLowerCase()),
  );
}

export async function transcribeVoice(
  audio: Buffer,
  filename: string,
  mimeType: string,
  keyterms?: string[],
): Promise<TranscribeVoiceResult> {
  const sanitizedTerms = sanitizeKeyterms(keyterms ?? []);

  const { data, telemetry } = await measureSarvamStep(
    {
      product: "Saaras STT",
      model: SARVAM_MODELS.stt,
      endpoint: SARVAM_ENDPOINTS.speechToText,
    },
    async () => {
      const formData = new FormData();
      const audioBlob = new Blob([new Uint8Array(audio)], {
        type: mimeType || "audio/wav",
      });
      formData.append("file", audioBlob, filename || "recording.wav");
      formData.append("model", SAARAS_MODEL);
      formData.append("mode", "transcribe");
      formData.append("language_code", "unknown");
      if (sanitizedTerms.length > 0) {
        formData.append("keyterms", JSON.stringify(sanitizedTerms));
      }

      const response = await sarvamFetchForm<SaarasSttRawResponse>(
        SAARAS_ENDPOINT,
        formData,
      );

      const transcript =
        typeof response.data.transcript === "string"
          ? response.data.transcript.trim()
          : "";
      const languageCode =
        typeof response.data.language_code === "string" &&
        response.data.language_code.trim()
          ? response.data.language_code.trim()
          : "unknown";
      const languageProbability =
        typeof response.data.language_probability === "number" &&
        Number.isFinite(response.data.language_probability)
          ? response.data.language_probability
          : null;
      const matchedKeyterms = findMatchedKeyterms(transcript, sanitizedTerms);

      return {
        data: {
          transcript,
          languageCode,
          languageProbability,
          matchedKeyterms,
        },
        requestId: response.requestId,
        extraMeta: {
          language_code: "unknown",
          detected: languageCode,
          keytermsSent: sanitizedTerms.length,
          keytermsMatched: matchedKeyterms.length,
        },
      };
    },
  );

  return {
    ...data,
    telemetry,
  };
}
