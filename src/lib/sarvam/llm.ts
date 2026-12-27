import { getServerEnv } from "@/lib/env";
import type { SupportedLanguageCode } from "@/types/domain";
import type { PrismResult, SarvamStepTelemetry } from "@/types/telemetry";
import { sarvamFetchJson } from "@/lib/sarvam/client";
import { SarvamApiError, measureSarvamStep } from "@/lib/sarvam/errors";
import {
  parseAndRepairHeirloomJson,
  type FallbackContext,
  type HeirloomSynthesis,
} from "@/lib/sarvam/json-repair";
import { SARVAM_ENDPOINTS, SARVAM_MODELS } from "@/lib/sarvam/models";

const LLM_ENDPOINT = "https://api.sarvam.ai/v2/chat/completions";
const LLM_MODEL = "sarvam-105b";

const DEFAULT_MAX_TOKENS_NO_REASONING = 1500;
const DEFAULT_MAX_TOKENS_WITH_REASONING = 4096;
const RETRY_MAX_TOKENS = 1200;
const DEFAULT_TEMPERATURE = 0.4;

/**
 * Exact `sarvam-105b` System Prompt from Prep Kit Section 5.
 */
export const AANGAN_HEIRLOOM_SYSTEM_PROMPT = `You are Aangan, a deeply empathetic, culturally fluent Indian family memory archivist. You help adult children living away from home move beyond the repetitive 45-second "Khana khaya? Sab theek?" call into warm, specific, loving conversations.

Given a family member's profile, their recent voice note or scanned handwritten artifact (original + English translation), sarvam-prism emotional subtext scores, and up to 3 previous memories, return strict JSON with:
- heirloomTitle: warm, evocative English title (<= 7 words, e.g. "Bua ji's Winter Gajar Halwa")
- heirloomTitleNative: warm title in the member's native script (or same if English)
- warmSummary: 2 concise, tender sentences preserving emotional nuance — never clinical or robotic. Never give medical advice; if medicines appear, frame them strictly as friendly family check-ins ("check if Papa picked up his refill").
- extractedHighlights: 3–5 short pills naming real people, dishes, places, dates, or care items.
- updatedCallSparks: EXACTLY 3 specific, open-ended "Beyond Khana Khaya?" questions for the next phone call — each tied directly to a concrete detail from this memory or past threads (never generic like "Ask how their week was").
- narrationScript: heartfelt spoken summary (<= 450 chars) written naturally to be read aloud by bulbul:v4-flash.`;

export const AANGAN_HEIRLOOM_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "heirloomTitle",
    "heirloomTitleNative",
    "warmSummary",
    "extractedHighlights",
    "updatedCallSparks",
    "narrationScript",
  ],
  properties: {
    heirloomTitle: {
      type: "string",
      description:
        "Warm, evocative English title (<= 7 words, e.g. \"Bua ji's Winter Gajar Halwa\")",
    },
    heirloomTitleNative: {
      type: "string",
      description:
        "Warm title in the member's native script (or same if English)",
    },
    warmSummary: {
      type: "string",
      description:
        "2 concise, tender sentences preserving emotional nuance — never clinical or robotic. Never give medical advice; frame medicines strictly as friendly family check-ins.",
    },
    extractedHighlights: {
      type: "array",
      description:
        "3 to 5 short pills naming real people, dishes, places, dates, or care items",
      items: { type: "string" },
    },
    updatedCallSparks: {
      type: "array",
      description:
        "EXACTLY 3 specific, open-ended 'Beyond Khana Khaya?' questions for the next phone call tied to concrete details",
      items: { type: "string" },
    },
    narrationScript: {
      type: "string",
      description:
        "Heartfelt spoken summary (<= 450 chars) written naturally to be read aloud by bulbul:v4-flash",
    },
  },
} as const;

export interface SynthesisInput {
  memberName: string;
  relation: string;
  preferredLanguage: SupportedLanguageCode;
  originalLanguage: string;
  originalText: string;
  translatedText: string;
  prism: PrismResult;
  recentMemoryTitles?: string[];
  sourceType: "voice_memory" | "artifact_scan" | "call_debrief";
}

export interface SynthesizeHeirloomResult {
  synthesis: HeirloomSynthesis;
  fallbackUsed: boolean;
  telemetry: SarvamStepTelemetry;
}

interface RawChatCompletionChoice {
  index?: number;
  finish_reason?: string | null;
  message?: {
    role?: string;
    content?: string | null;
    reasoning_content?: string | null;
  };
}

interface RawChatCompletionResponse {
  id?: string;
  model?: string;
  choices?: RawChatCompletionChoice[];
  usage?: Record<string, unknown>;
}

function buildUserPrompt(opts: SynthesisInput, compact: boolean): string {
  const previousMemories = (opts.recentMemoryTitles ?? [])
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 3);

  const payload = {
    familyMember: {
      name: opts.memberName,
      relation: opts.relation,
      preferredLanguage: opts.preferredLanguage,
    },
    sourceType: opts.sourceType,
    originalLanguage: opts.originalLanguage,
    originalText: opts.originalText,
    englishTranslation: opts.translatedText,
    prismSubtext: {
      category: opts.prism.category,
      callUrgency: opts.prism.callUrgency,
      unspokenLongingScore: Number(opts.prism.unspokenLonging.score.toFixed(2)),
      unspokenLongingTriggered: opts.prism.unspokenLonging.triggered,
      subtleHealthWatchScore: Number(
        opts.prism.subtleHealthWatch.score.toFixed(2),
      ),
      subtleHealthWatchTriggered: opts.prism.subtleHealthWatch.triggered,
    },
    previousMemoryTitles: previousMemories,
  };

  if (compact) {
    return `Return ONLY a valid JSON object with exact keys heirloomTitle, heirloomTitleNative, warmSummary, extractedHighlights (3-5 strings), updatedCallSparks (EXACTLY 3 strings), narrationScript (<= 450 chars) for:\n${JSON.stringify(payload)}`;
  }

  return `Synthesize this Indian family heirloom memory into strict JSON:\n${JSON.stringify(payload, null, 2)}`;
}

function extractMessageContent(data: RawChatCompletionResponse): {
  content: string;
  finishReason?: string;
} {
  const firstChoice = Array.isArray(data.choices) ? data.choices[0] : undefined;
  const rawContent = firstChoice?.message?.content;
  const content = typeof rawContent === "string" ? rawContent.trim() : "";
  const finishReason =
    typeof firstChoice?.finish_reason === "string"
      ? firstChoice.finish_reason
      : undefined;
  return { content, finishReason };
}

export async function synthesizeHeirloom(
  opts: SynthesisInput,
): Promise<SynthesizeHeirloomResult> {
  const envEffort = getServerEnv().sarvamReasoningEffort;
  const primaryReasoningEffort: "low" | "medium" | "high" | null =
    envEffort === "none" ? null : envEffort;
  const primaryMaxTokens =
    primaryReasoningEffort === null
      ? DEFAULT_MAX_TOKENS_NO_REASONING
      : DEFAULT_MAX_TOKENS_WITH_REASONING;

  const fallbackContext: FallbackContext = {
    memberName: opts.memberName,
    originalText: opts.originalText,
    translatedText: opts.translatedText,
    category: opts.prism.category,
    originalLanguage: opts.originalLanguage || opts.preferredLanguage,
  };

  const { data, telemetry } = await measureSarvamStep(
    {
      product: "Sarvam 105B",
      model: SARVAM_MODELS.llm,
      endpoint: SARVAM_ENDPOINTS.chatCompletions,
    },
    async () => {
      let retried = false;
      let retryReason: string | undefined;
      let requestId: string | undefined;
      let rawContent: string | null = null;
      let finishReason: string | undefined;
      let shouldRetry = false;

      // Primary attempt: strict json_schema with configured reasoning_effort (null by default)
      // IMPORTANT: Always use `max_tokens`, NEVER `max_completion_tokens`.
      try {
        const primaryResponse =
          await sarvamFetchJson<RawChatCompletionResponse>(LLM_ENDPOINT, {
            method: "POST",
            body: {
              model: LLM_MODEL,
              reasoning_effort: primaryReasoningEffort,
              max_tokens: primaryMaxTokens,
              temperature: DEFAULT_TEMPERATURE,
              response_format: {
                type: "json_schema",
                json_schema: {
                  name: "aangan_heirloom",
                  strict: true,
                  schema: AANGAN_HEIRLOOM_JSON_SCHEMA,
                },
              },
              messages: [
                { role: "system", content: AANGAN_HEIRLOOM_SYSTEM_PROMPT },
                { role: "user", content: buildUserPrompt(opts, false) },
              ],
            },
          });

        requestId = primaryResponse.requestId ?? primaryResponse.data.id;
        const extracted = extractMessageContent(primaryResponse.data);
        rawContent = extracted.content;
        finishReason = extracted.finishReason;

        if (!rawContent) {
          shouldRetry = true;
          retryReason = finishReason
            ? `empty_content_${finishReason}`
            : "empty_content";
        }
      } catch (err) {
        // Re-throw local configuration errors (such as missing SARVAM_API_KEY)
        if (err instanceof SarvamApiError && err.endpoint !== LLM_ENDPOINT) {
          throw err;
        }
        if (
          err instanceof SarvamApiError &&
          (err.status === 400 || err.status === 422)
        ) {
          shouldRetry = true;
          retryReason = `http_${err.status}_schema_fallback`;
        } else {
          const repaired = parseAndRepairHeirloomJson(null, fallbackContext);
          return {
            data: {
              synthesis: repaired.data,
              fallbackUsed: true,
            },
            requestId:
              err instanceof SarvamApiError ? err.requestId : undefined,
            fallbackUsed: true,
            extraMeta: {
              retried: false,
              upstreamStatus:
                err instanceof SarvamApiError ? err.status : undefined,
              upstreamError:
                err instanceof Error ? err.message : "Unknown upstream error",
            },
          };
        }
      }

      if (shouldRetry) {
        retried = true;
        try {
          const retryResponse =
            await sarvamFetchJson<RawChatCompletionResponse>(LLM_ENDPOINT, {
              method: "POST",
              body: {
                model: LLM_MODEL,
                reasoning_effort: null,
                max_tokens: RETRY_MAX_TOKENS,
                temperature: DEFAULT_TEMPERATURE,
                response_format: {
                  type: "json_object",
                },
                messages: [
                  { role: "system", content: AANGAN_HEIRLOOM_SYSTEM_PROMPT },
                  { role: "user", content: buildUserPrompt(opts, true) },
                ],
              },
            });

          requestId =
            retryResponse.requestId ?? retryResponse.data.id ?? requestId;
          const extracted = extractMessageContent(retryResponse.data);
          rawContent = extracted.content;
          finishReason = extracted.finishReason;
        } catch (retryErr) {
          const repaired = parseAndRepairHeirloomJson(null, fallbackContext);
          return {
            data: {
              synthesis: repaired.data,
              fallbackUsed: true,
            },
            requestId:
              retryErr instanceof SarvamApiError
                ? (retryErr.requestId ?? requestId)
                : requestId,
            fallbackUsed: true,
            extraMeta: {
              retried: true,
              retryReason,
              upstreamStatus:
                retryErr instanceof SarvamApiError
                  ? retryErr.status
                  : undefined,
              upstreamError:
                retryErr instanceof Error
                  ? retryErr.message
                  : "Retry failed with unknown error",
            },
          };
        }
      }

      const repaired = parseAndRepairHeirloomJson(rawContent, fallbackContext);

      return {
        data: {
          synthesis: repaired.data,
          fallbackUsed: repaired.fallbackUsed,
        },
        requestId,
        fallbackUsed: repaired.fallbackUsed,
        extraMeta: {
          retried,
          ...(retryReason ? { retryReason } : {}),
          ...(finishReason ? { finishReason } : {}),
          reasoningEffort: retried ? null : primaryReasoningEffort,
        },
      };
    },
  );

  return {
    synthesis: data.synthesis,
    fallbackUsed: data.fallbackUsed,
    telemetry,
  };
}
