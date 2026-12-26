import type { SpeakerGender, SupportedLanguageCode } from "@/types/domain";
import type { SarvamStepTelemetry } from "@/types/telemetry";
import { sarvamFetchJson } from "@/lib/sarvam/client";
import { SarvamApiError, measureSarvamStep } from "@/lib/sarvam/errors";
import { SARVAM_ENDPOINTS, SARVAM_MODELS } from "@/lib/sarvam/models";
import {
  DEFAULT_FALLBACK_SPEAKER,
  pickBulbulSpeaker,
} from "@/lib/sarvam/voices";

const BULBUL_ENDPOINT = "https://api.sarvam.ai/text-to-speech";
const BULBUL_MODEL = "bulbul:v4-flash";
const MAX_BULBUL_TEXT_CHARS = 2500;
const DEFAULT_BULBUL_PACE = 0.96;
const DEFAULT_SAMPLE_RATE = 24000;
const SENTENCE_END_CHARS = new Set(["।", "॥", ".", "?", "!", "\n"]);

interface BulbulRawResponse {
  request_id?: string;
  audios?: string[];
}

export interface SynthesizeSpeechOptions {
  text: string;
  languageCode: SupportedLanguageCode;
  speaker?: string;
  gender?: SpeakerGender;
  pace?: number;
}

export interface SynthesizeSpeechResult {
  audioBuffer: Buffer;
  contentType: "audio/mpeg";
  speakerUsed: string;
  telemetry: SarvamStepTelemetry;
}

/**
 * Clamps text to `<= 2500` characters cleanly on an Indic/Latin sentence boundary
 * (or last word boundary / safe UTF-16 code-point boundary when no late sentence end exists).
 */
export function clampBulbulText(
  text: string,
  maxChars: number = MAX_BULBUL_TEXT_CHARS,
): string {
  const limit = Math.max(1, Math.floor(maxChars));
  const trimmed = text.trim();
  if (trimmed.length <= limit) {
    return trimmed;
  }

  const minSentenceFloor = Math.floor(limit * 0.5);
  for (let i = limit - 1; i >= minSentenceFloor; i -= 1) {
    if (SENTENCE_END_CHARS.has(trimmed[i]!)) {
      return trimmed.slice(0, i + 1).trimEnd();
    }
  }

  const upper = Math.min(limit + 1, trimmed.length);
  for (let i = upper - 1; i > 0; i -= 1) {
    if (/\s/.test(trimmed[i]!)) {
      const wordCut = trimmed.slice(0, i).trimEnd();
      if (wordCut.length > 0) {
        return wordCut;
      }
    }
  }

  let cut = limit;
  const prevCode = trimmed.charCodeAt(cut - 1);
  if (cut > 1 && prevCode >= 0xd800 && prevCode <= 0xdbff) {
    cut -= 1;
  }
  return trimmed.slice(0, cut);
}

async function requestBulbulAudio(params: {
  text: string;
  languageCode: SupportedLanguageCode;
  speaker: string;
  pace: number;
}): Promise<{ audioBuffer: Buffer; requestId?: string }> {
  const response = await sarvamFetchJson<BulbulRawResponse>(BULBUL_ENDPOINT, {
    method: "POST",
    body: {
      model: BULBUL_MODEL,
      text: params.text,
      language_code: params.languageCode,
      speaker: params.speaker,
      output_audio_codec: "mp3",
      speech_sample_rate: DEFAULT_SAMPLE_RATE,
      pace: params.pace,
    },
  });

  const base64Audio = response.data.audios?.[0];
  if (typeof base64Audio !== "string" || base64Audio.length === 0) {
    throw new SarvamApiError(
      502,
      "Sarvam Bulbul TTS response did not include audio payload",
      {
        endpoint: BULBUL_ENDPOINT,
        requestId: response.requestId,
        retryable: true,
      },
    );
  }

  return {
    audioBuffer: Buffer.from(base64Audio, "base64"),
    requestId: response.requestId,
  };
}

export async function synthesizeSpeech(
  opts: SynthesizeSpeechOptions,
): Promise<SynthesizeSpeechResult> {
  const clampedText = clampBulbulText(opts.text, MAX_BULBUL_TEXT_CHARS);
  if (!clampedText) {
    throw new SarvamApiError(400, "Cannot synthesize speech from empty text", {
      endpoint: BULBUL_ENDPOINT,
      retryable: false,
    });
  }

  const initialSpeaker =
    opts.speaker?.trim() || pickBulbulSpeaker(opts.languageCode, opts.gender);
  const pace = opts.pace ?? DEFAULT_BULBUL_PACE;

  const { data, telemetry } = await measureSarvamStep(
    {
      product: "Bulbul TTS",
      model: SARVAM_MODELS.tts,
      endpoint: SARVAM_ENDPOINTS.textToSpeech,
    },
    async () => {
      try {
        const primary = await requestBulbulAudio({
          text: clampedText,
          languageCode: opts.languageCode,
          speaker: initialSpeaker,
          pace,
        });

        return {
          data: {
            audioBuffer: primary.audioBuffer,
            speakerUsed: initialSpeaker,
          },
          requestId: primary.requestId,
          fallbackUsed: false,
          extraMeta: {
            speaker: initialSpeaker,
            languageCode: opts.languageCode,
            chars: clampedText.length,
            codec: "mp3",
          },
        };
      } catch (err) {
        if (
          err instanceof SarvamApiError &&
          err.status === 400 &&
          initialSpeaker !== DEFAULT_FALLBACK_SPEAKER
        ) {
          const fallback = await requestBulbulAudio({
            text: clampedText,
            languageCode: opts.languageCode,
            speaker: DEFAULT_FALLBACK_SPEAKER,
            pace,
          });

          return {
            data: {
              audioBuffer: fallback.audioBuffer,
              speakerUsed: DEFAULT_FALLBACK_SPEAKER,
            },
            requestId: fallback.requestId,
            fallbackUsed: true,
            extraMeta: {
              initialSpeaker,
              speaker: DEFAULT_FALLBACK_SPEAKER,
              languageCode: opts.languageCode,
              chars: clampedText.length,
              codec: "mp3",
            },
          };
        }
        throw err;
      }
    },
  );

  return {
    audioBuffer: data.audioBuffer,
    contentType: "audio/mpeg",
    speakerUsed: data.speakerUsed,
    telemetry,
  };
}
