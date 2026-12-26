import type { SpeakerGender, SupportedLanguageCode } from "@/types/domain";
import type { SarvamStepTelemetry } from "@/types/telemetry";
import { sarvamFetchJson } from "@/lib/sarvam/client";
import { measureSarvamStep } from "@/lib/sarvam/errors";
import { SARVAM_ENDPOINTS, SARVAM_MODELS } from "@/lib/sarvam/models";

const MAYURA_ENDPOINT = "https://api.sarvam.ai/translate";
const MAYURA_MODEL = "mayura:v1";
const DEFAULT_MAYURA_CHUNK_CHARS = 900;
const INDIC_SENTENCE_SPLIT_REGEX = /([।॥.?!\n]+)/;
const MAX_TRANSLATE_CONCURRENCY = 2;

export type MayuraMode =
  | "formal"
  | "modern-colloquial"
  | "classic-colloquial"
  | "code-mixed";

export type MayuraOutputScript =
  | "roman"
  | "fully-native"
  | "spoken-form-in-native"
  | null;

export interface TranslateTextOptions {
  input: string;
  sourceLang?: string;
  targetLang: SupportedLanguageCode;
  mode?: MayuraMode;
  outputScript?: MayuraOutputScript;
  speakerGender?: SpeakerGender;
}

export interface TranslateTextResult {
  translatedText: string;
  sourceLanguageCode: string;
  telemetry: SarvamStepTelemetry;
}

interface MayuraRawResponse {
  request_id?: string;
  translated_text: string;
  source_language_code: string;
}

function safeCodePointLimit(text: string, limit: number): number {
  if (limit >= text.length || limit <= 1) {
    return Math.min(limit, text.length);
  }
  const prevCode = text.charCodeAt(limit - 1);
  // Avoid splitting a UTF-16 high/low surrogate pair
  if (prevCode >= 0xd800 && prevCode <= 0xdbff) {
    return limit - 1;
  }
  return limit;
}

function findLastWhitespaceIndex(text: string, maxExclusive: number): number {
  const upper = Math.min(maxExclusive, text.length);
  for (let i = upper - 1; i > 0; i -= 1) {
    if (/\s/.test(text[i]!)) {
      return i;
    }
  }
  return -1;
}

/**
 * Splits Indic and English text on sentence boundaries (`/([।॥.?!\n]+)/`) into chunks
 * strictly `<= maxChars` (default `900`, safely below Mayura's 1,000-char ceiling).
 * Any single sentence exceeding `maxChars` is split cleanly on whitespace or code-point boundaries
 * without losing any characters.
 */
export function chunkIndicText(
  text: string,
  maxChars: number = DEFAULT_MAYURA_CHUNK_CHARS,
): string[] {
  const limit = Math.max(1, Math.floor(maxChars));
  if (!text || text.trim().length === 0) {
    return [];
  }

  const rawParts = text.split(INDIC_SENTENCE_SPLIT_REGEX);
  const sentences: string[] = [];
  for (let i = 0; i < rawParts.length; i += 2) {
    const body = rawParts[i] ?? "";
    const delimiter = rawParts[i + 1] ?? "";
    const combined = body + delimiter;
    if (combined.length > 0) {
      sentences.push(combined);
    }
  }

  const chunks: string[] = [];
  let current = "";

  for (const sentence of sentences) {
    if (current.length === 0) {
      const trimmedStart = sentence.trimStart();
      if (!trimmedStart) {
        continue;
      }
      if (trimmedStart.length <= limit) {
        current = trimmedStart;
        continue;
      }
    } else if (current.length + sentence.length <= limit) {
      current += sentence;
      continue;
    } else {
      chunks.push(current.trimEnd());
      current = "";
    }

    let remaining = sentence.trim();
    if (!remaining) {
      continue;
    }
    if (remaining.length <= limit) {
      current = remaining;
      continue;
    }

    while (remaining.length > limit) {
      const wsIndex = findLastWhitespaceIndex(remaining, limit + 1);
      if (wsIndex > 0) {
        const piece = remaining.slice(0, wsIndex).trimEnd();
        if (piece.length > 0) {
          chunks.push(piece);
        }
        remaining = remaining.slice(wsIndex).trimStart();
      } else {
        const hardCut = safeCodePointLimit(remaining, limit);
        chunks.push(remaining.slice(0, hardCut));
        remaining = remaining.slice(hardCut);
      }
    }

    if (remaining.length > 0) {
      current = remaining;
    }
  }

  if (current.trim().length > 0) {
    chunks.push(current.trimEnd());
  }

  return chunks;
}

export async function translateText(
  opts: TranslateTextOptions,
): Promise<TranslateTextResult> {
  const sourceLanguage = opts.sourceLang?.trim() || "auto";
  const mode: MayuraMode = opts.mode ?? "modern-colloquial";
  const chunks = chunkIndicText(opts.input, DEFAULT_MAYURA_CHUNK_CHARS);

  if (chunks.length === 0) {
    return {
      translatedText: "",
      sourceLanguageCode: sourceLanguage,
      telemetry: {
        product: "Mayura Translate",
        model: MAYURA_MODEL,
        endpoint: MAYURA_ENDPOINT,
        latencyMs: 0,
        meta: { chunks: 0, targetLang: opts.targetLang },
      },
    };
  }

  const { data, telemetry } = await measureSarvamStep(
    {
      product: "Mayura Translate",
      model: SARVAM_MODELS.translate,
      endpoint: SARVAM_ENDPOINTS.translate,
    },
    async () => {
      const results = new Array<{
        translatedText: string;
        sourceLanguageCode: string;
        requestId?: string;
      }>(chunks.length);

      let cursor = 0;
      const workerCount = Math.min(MAX_TRANSLATE_CONCURRENCY, chunks.length);

      const workers = Array.from({ length: workerCount }, async () => {
        while (cursor < chunks.length) {
          const index = cursor;
          cursor += 1;
          const chunk = chunks[index]!;

          // Explicitly omit `enable_preprocessing` for `mayura:v1` and preserve `"od-IN"`
          const payload: Record<string, unknown> = {
            input: chunk,
            source_language_code: sourceLanguage,
            target_language_code: opts.targetLang,
            model: MAYURA_MODEL,
            mode,
          };
          if (opts.outputScript !== undefined) {
            payload.output_script = opts.outputScript;
          }
          if (opts.speakerGender !== undefined) {
            payload.speaker_gender = opts.speakerGender;
          }

          const response = await sarvamFetchJson<MayuraRawResponse>(
            MAYURA_ENDPOINT,
            {
              method: "POST",
              body: payload,
            },
          );

          results[index] = {
            translatedText: response.data.translated_text ?? "",
            sourceLanguageCode:
              response.data.source_language_code || sourceLanguage,
            requestId: response.requestId,
          };
        }
      });

      await Promise.all(workers);

      const translatedText = results
        .map((entry) => entry.translatedText.trim())
        .filter((part) => part.length > 0)
        .join(" ");
      const detectedSource =
        results[0]?.sourceLanguageCode || sourceLanguage;
      const lastRequestId =
        results[results.length - 1]?.requestId ?? results[0]?.requestId;

      return {
        data: {
          translatedText,
          sourceLanguageCode: detectedSource,
        },
        requestId: lastRequestId,
        extraMeta: {
          chunks: chunks.length,
          targetLang: opts.targetLang,
          mode,
          ...(opts.outputScript !== undefined
            ? { outputScript: opts.outputScript }
            : {}),
        },
      };
    },
  );

  return {
    ...data,
    telemetry,
  };
}
