import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NormalizedAnnotationSchema } from "@/types/domain";
import {
  PrismResultSchema,
  SarvamStepTelemetrySchema,
  type PrismResult,
} from "@/types/telemetry";
import { URGENCY_LEVELS, evaluateSubtextPrism } from "@/lib/sarvam/prism";
import {
  HeirloomSynthesisSchema,
  parseAndRepairHeirloomJson,
  type FallbackContext,
} from "@/lib/sarvam/json-repair";
import { synthesizeHeirloom } from "@/lib/sarvam/llm";
import {
  fetchExtractResults,
  fetchParseResults,
  getExtractSchema,
  pollDocJobStatus,
  submitExtractJob,
  submitParseJob,
} from "@/lib/sarvam/doc-ai";

function readHeader(
  headers: HeadersInit | undefined,
  name: string,
): string | undefined {
  if (!headers) return undefined;
  const lower = name.toLowerCase();
  if (headers instanceof Headers) {
    return headers.get(name) ?? undefined;
  }
  if (Array.isArray(headers)) {
    const match = headers.find(([k]) => k.toLowerCase() === lower);
    return match?.[1];
  }
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) {
      return v;
    }
  }
  return undefined;
}

const SAMPLE_FALLBACK_CONTEXT: FallbackContext = {
  memberName: "Ma",
  originalText:
    "बेटा कोई बात नहीं तू काम में व्यस्त होगा, बस गाजर का हलवा बनाया था और घुटने की दवा कल लेनी है।",
  translatedText:
    "No worries beta, you must be busy with work — I just made gajar ka halwa and need to pick up my knee medicine tomorrow.",
  category: "recipe",
  originalLanguage: "hi-IN",
};

const SAMPLE_PRISM: PrismResult = {
  category: "recipe",
  categoryProbabilities: {
    story: 0.1,
    recipe: 0.72,
    health_care: 0.14,
    everyday_checkin: 0.04,
  },
  callUrgency: "call_today",
  callUrgencyScore: 3.15,
  callUrgencyProbabilities: {
    relaxed: 0.02,
    warm_soon: 0.08,
    this_week: 0.15,
    call_today: 0.63,
    urgent_care: 0.12,
  },
  unspokenLonging: {
    score: 0.91,
    triggered: true,
  },
  subtleHealthWatch: {
    score: 0.64,
    triggered: true,
  },
  latencyMs: 48,
};

describe("Task 4: Sarvam Intelligence & Vision Modules (prism, json-repair, llm, doc-ai)", () => {
  const originalApiKey = process.env.SARVAM_API_KEY;
  const originalReasoningEffort = process.env.SARVAM_REASONING_EFFORT;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    process.env.SARVAM_API_KEY = "test-sarvam-subscription-key";
    delete process.env.SARVAM_REASONING_EFFORT;
  });

  afterEach(() => {
    if (originalApiKey === undefined) {
      delete process.env.SARVAM_API_KEY;
    } else {
      process.env.SARVAM_API_KEY = originalApiKey;
    }
    if (originalReasoningEffort === undefined) {
      delete process.env.SARVAM_REASONING_EFFORT;
    } else {
      process.env.SARVAM_REASONING_EFFORT = originalReasoningEffort;
    }
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  describe("src/lib/sarvam/prism.ts — evaluateSubtextPrism", () => {
    it("sends exact 4-question rubric to POST /v2/systemone with model='sarvam-prism' and zero forbidden keys, and parses numeric-keyed ('0'..'4') score probabilities", async () => {
      expect(URGENCY_LEVELS).toEqual([
        "relaxed",
        "warm_soon",
        "this_week",
        "call_today",
        "urgent_care",
      ]);

      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            request_id: "req_prism_num_01",
            model: "sarvam-prism",
            answers: {
              category: {
                type: "choice",
                choice: "story",
                confidence: 0.84,
                probabilities: {
                  story: 0.78,
                  recipe: 0.05,
                  health_care: 0.11,
                  everyday_checkin: 0.06,
                },
              },
              call_urgency: {
                type: "score",
                score: 3.04,
                confidence: 0.74,
                legend: {
                  "0": "relaxed",
                  "1": "warm_soon",
                  "2": "this_week",
                  "3": "call_today",
                  "4": "urgent_care",
                },
                probabilities: {
                  "0": 0.02,
                  "1": 0.08,
                  "2": 0.18,
                  "3": 0.58,
                  "4": 0.14,
                },
              },
              unspoken_longing: {
                type: "noul",
                noul: 0.55,
              },
              subtle_health_watch: {
                type: "noul",
                noul: 0.54,
              },
            },
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        ),
      );
      globalThis.fetch = fetchMock;

      const stateText =
        "Koi baat nahi beta, tu busy hoga. Jab time mile call karna.";
      const { prism, telemetry } = await evaluateSubtextPrism({
        state: stateText,
      });

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [calledUrl, calledInit] = fetchMock.mock.calls[0] as [
        string,
        RequestInit,
      ];
      expect(calledUrl).toBe("https://api.sarvam.ai/v2/systemone");
      expect(calledInit.method).toBe("POST");
      expect(readHeader(calledInit.headers, "api-subscription-key")).toBe(
        "test-sarvam-subscription-key",
      );

      const sentBody = JSON.parse(String(calledInit.body)) as Record<
        string,
        unknown
      >;
      expect(sentBody.model).toBe("sarvam-prism");
      expect(sentBody.state).toBe(stateText);
      expect(sentBody).not.toHaveProperty("temperature");
      expect(sentBody).not.toHaveProperty("max_tokens");
      expect(sentBody).not.toHaveProperty("stream");
      expect(sentBody).not.toHaveProperty("images");

      const questions = sentBody.questions as Record<
        string,
        Record<string, unknown>
      >;
      expect(Object.keys(questions).sort()).toEqual([
        "call_urgency",
        "category",
        "subtle_health_watch",
        "unspoken_longing",
      ]);

      // Verify zero unknown keys inside each question (causes 422 on sarvam-prism)
      expect(Object.keys(questions.category).sort()).toEqual([
        "criteria",
        "instructions",
        "type",
      ]);
      expect(questions.category.type).toBe("choice");
      expect(Object.keys(questions.call_urgency).sort()).toEqual([
        "criteria",
        "instructions",
        "type",
      ]);
      expect(questions.call_urgency.type).toBe("score");
      expect(questions.call_urgency.criteria).toEqual([
        "relaxed",
        "warm_soon",
        "this_week",
        "call_today",
        "urgent_care",
      ]);
      expect(Object.keys(questions.unspoken_longing).sort()).toEqual([
        "instructions",
        "type",
      ]);
      expect(questions.unspoken_longing.type).toBe("noul");
      expect(Object.keys(questions.subtle_health_watch).sort()).toEqual([
        "instructions",
        "type",
      ]);
      expect(questions.subtle_health_watch.type).toBe("noul");

      expect(() => PrismResultSchema.parse(prism)).not.toThrow();
      expect(() => SarvamStepTelemetrySchema.parse(telemetry)).not.toThrow();

      expect(prism.category).toBe("story");
      expect(prism.callUrgency).toBe("call_today");
      expect(prism.callUrgencyScore).toBeCloseTo(3.04);
      expect(prism.callUrgencyProbabilities).toEqual({
        relaxed: 0.02,
        warm_soon: 0.08,
        this_week: 0.18,
        call_today: 0.58,
        urgent_care: 0.14,
      });
      expect(prism.unspokenLonging).toEqual({
        score: 0.55,
        triggered: true,
      });
      expect(prism.subtleHealthWatch).toEqual({
        score: 0.54,
        triggered: false,
      });
      expect(telemetry.model).toBe("sarvam-prism");
      expect(telemetry.endpoint).toBe("https://api.sarvam.ai/v2/systemone");
      expect(telemetry.requestId).toBe("req_prism_num_01");
    });

    it("parses label-keyed call_urgency.probabilities and falls back cleanly to rounded score when probabilities are absent", async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              answers: {
                category: {
                  choice: "health_care",
                  probabilities: {
                    story: 0.03,
                    recipe: 0.02,
                    health_care: 0.91,
                    everyday_checkin: 0.04,
                  },
                },
                call_urgency: {
                  score: 3.72,
                  probabilities: {
                    relaxed: 0.01,
                    warm_soon: 0.03,
                    this_week: 0.08,
                    call_today: 0.24,
                    urgent_care: 0.64,
                  },
                },
                unspoken_longing: { noul: 0.41 },
                subtle_health_watch: { noul: 0.89 },
              },
            }),
            { status: 200 },
          ),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              answers: {
                category: {
                  choice: "everyday_checkin",
                  probabilities: { everyday_checkin: 1 },
                },
                call_urgency: {
                  score: 1.8,
                  probabilities: {},
                },
                unspoken_longing: { noul: 0.1 },
                subtle_health_watch: { noul: 0.05 },
              },
            }),
            { status: 200 },
          ),
        );

      globalThis.fetch = fetchMock;

      const first = await evaluateSubtextPrism({
        state: "BP tablet refill needed before Friday clinic visit.",
      });
      expect(first.prism.category).toBe("health_care");
      expect(first.prism.callUrgency).toBe("urgent_care");
      expect(first.prism.callUrgencyProbabilities.urgent_care).toBe(0.64);
      expect(first.prism.subtleHealthWatch).toEqual({
        score: 0.89,
        triggered: true,
      });

      const second = await evaluateSubtextPrism({
        state: "Reached home after morning walk.",
      });
      expect(second.prism.callUrgency).toBe("this_week");
      expect(() => PrismResultSchema.parse(second.prism)).not.toThrow();
    });
  });

  describe("src/lib/sarvam/json-repair.ts — parseAndRepairHeirloomJson", () => {
    it("strips <think>...</think> blocks and markdown code fences, repairs trailing commas and raw newlines inside strings, and returns fallbackUsed: false", () => {
      const messyRaw = `
<think>
Let me structure {"draft": true} carefully for Ma's halwa memory.
</think>
Here is the heirloom synthesis JSON:
\`\`\`json
{
  "heirloomTitle": "Ma's Slow-Roasted Winter Gajar Halwa",
  "heirloomTitleNative": "माँ का सर्दियों वाला गाजर का हलवा",
  "warmSummary": "Ma made winter gajar ka halwa while softly brushing off how much she misses talking.
She also mentioned picking up her knee medicine tomorrow.",
  "extractedHighlights": [
    "Winter Gajar Halwa",
    "Knee medicine tomorrow",
    "Evening chai",
  ],
  "updatedCallSparks": [
    "Ask Ma whether she roasted the khoya separately before adding cardamom today.",
    "Check in gently on whether someone picked up her knee medicine refill.",
    "Ask her to save a bowl of halwa logic for your Sunday video call.",
  ],
  "narrationScript": "Ma prepared her winter gajar ka halwa today and tucked a quiet 'you must be busy' wish for a call beside a reminder about tomorrow's knee medicine.",
}
\`\`\`
Hope this helps!
`;

      const repaired = parseAndRepairHeirloomJson(
        messyRaw,
        SAMPLE_FALLBACK_CONTEXT,
      );
      expect(repaired.fallbackUsed).toBe(false);
      expect(() => HeirloomSynthesisSchema.parse(repaired.data)).not.toThrow();
      expect(repaired.data.heirloomTitle).toBe(
        "Ma's Slow-Roasted Winter Gajar Halwa",
      );
      expect(repaired.data.extractedHighlights).toEqual([
        "Winter Gajar Halwa",
        "Knee medicine tomorrow",
        "Evening chai",
      ]);
      expect(repaired.data.updatedCallSparks).toHaveLength(3);
      expect(repaired.data.warmSummary).toContain(
        "She also mentioned picking up her knee medicine tomorrow.",
      );
    });

    it("clamps narrationScript to <= 500 characters on sentence/word boundaries and normalizes updatedCallSparks to exact length 3 (padding <3 and slicing >3)", () => {
      const longSentenceBlock = `${"Ma slowly roasted red winter carrots in desi ghee and remembered last January together. ".repeat(8)}`;
      expect(longSentenceBlock.length).toBeGreaterThan(550);

      const padded = parseAndRepairHeirloomJson(
        JSON.stringify({
          heirloomTitle: "Ma's Winter Halwa Memory",
          heirloomTitleNative: "माँ के हलवे की याद",
          warmSummary:
            "Ma shared her winter gajar ka halwa method with extra warmth.",
          extractedHighlights: ["Red carrots", "Desi ghee"],
          updatedCallSparks: [
            "Ask Ma how long she roasted the carrots before adding milk.",
          ],
          narrationScript: longSentenceBlock,
        }),
        SAMPLE_FALLBACK_CONTEXT,
      );

      expect(padded.fallbackUsed).toBe(false);
      expect(padded.data.narrationScript.length).toBeLessThanOrEqual(500);
      expect(padded.data.narrationScript.endsWith(".")).toBe(true);
      expect(padded.data.updatedCallSparks).toHaveLength(3);
      expect(padded.data.updatedCallSparks[0]).toBe(
        "Ask Ma how long she roasted the carrots before adding milk.",
      );
      expect(padded.data.updatedCallSparks[1].length).toBeGreaterThan(10);
      expect(padded.data.updatedCallSparks[2].length).toBeGreaterThan(10);

      const sliced = parseAndRepairHeirloomJson(
        JSON.stringify({
          heirloomTitle: "Ma's Four Sparks Test",
          heirloomTitleNative: "माँ की याद",
          warmSummary: "Warm summary.",
          extractedHighlights: ["Ghee"],
          updatedCallSparks: ["Spark 1", "Spark 2", "Spark 3", "Spark 4"],
          narrationScript: "Short narration.",
        }),
        SAMPLE_FALLBACK_CONTEXT,
      );

      expect(sliced.fallbackUsed).toBe(false);
      expect(sliced.data.updatedCallSparks).toEqual([
        "Spark 1",
        "Spark 2",
        "Spark 3",
      ]);
    });

    it("returns valid deterministic warm fallback (fallbackUsed: true) on null, empty string, or unparseable garbage without medical advice", () => {
      const healthFallbackCtx: FallbackContext = {
        memberName: "Papa",
        originalText: "डॉक्टर देशमुख ने सुबह की गोली जारी रखने को कहा है।",
        translatedText:
          "Dr. Deshmukh asked to continue the morning tablet and walk gently.",
        category: "health_care",
        originalLanguage: "hi-IN",
      };

      for (const badInput of [
        null,
        undefined,
        "   ",
        "<<<totally broken non-json output",
        "{ unclosed: [1, 2",
        '<think>Truncated reasoning trace with {"heirloomTitle":"Draft","warmSummary":"Draft"} but never closed',
      ]) {
        const res = parseAndRepairHeirloomJson(badInput, healthFallbackCtx);
        expect(res.fallbackUsed).toBe(true);
        expect(() => HeirloomSynthesisSchema.parse(res.data)).not.toThrow();
        expect(res.data.updatedCallSparks).toHaveLength(3);
        expect(res.data.narrationScript.length).toBeLessThanOrEqual(500);
        expect(res.data.heirloomTitle).toContain("Papa");
        expect(res.data.heirloomTitle).not.toBe("Draft");
      }
    });
  });

  describe("src/lib/sarvam/llm.ts — synthesizeHeirloom", () => {
    it("sends model='sarvam-105b', reasoning_effort=null, max_tokens=1500, strict json_schema, and NEVER sends max_completion_tokens", async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            id: "chatcmpl_105b_ok",
            object: "chat.completion",
            model: "sarvam-105b",
            choices: [
              {
                index: 0,
                finish_reason: "stop",
                message: {
                  role: "assistant",
                  content: JSON.stringify({
                    heirloomTitle: "Ma's Winter Gajar Halwa",
                    heirloomTitleNative: "माँ का गाजर का हलवा",
                    warmSummary:
                      "Ma cooked winter gajar ka halwa and gently hinted she misses hearing your voice. Check in warmly on her knee medicine refill tomorrow.",
                    extractedHighlights: [
                      "Gajar ka Halwa",
                      "Knee medicine refill",
                      "Unspoken longing",
                    ],
                    updatedCallSparks: [
                      "Ask Ma how the winter red carrots turned out in today's gajar halwa.",
                      "Check in gently on whether she picked up tomorrow's knee medicine.",
                      "Tell her when you have 20 unhurried minutes this evening for a real catch-up.",
                    ],
                    narrationScript:
                      "Ma made winter gajar ka halwa today and tucked a tender wish to hear your voice alongside a small note about her knee medicine tomorrow.",
                  }),
                },
              },
            ],
          }),
          {
            status: 200,
            headers: {
              "Content-Type": "application/json",
              "x-request-id": "req_105b_primary",
            },
          },
        ),
      );
      globalThis.fetch = fetchMock;

      const { synthesis, fallbackUsed, telemetry } = await synthesizeHeirloom({
        memberName: "Ma",
        relation: "Mother",
        preferredLanguage: "hi-IN",
        originalLanguage: "hi-IN",
        originalText: SAMPLE_FALLBACK_CONTEXT.originalText,
        translatedText: SAMPLE_FALLBACK_CONTEXT.translatedText,
        prism: SAMPLE_PRISM,
        recentMemoryTitles: ["Diwali Besan Ladoo"],
        sourceType: "voice_memory",
      });

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [calledUrl, calledInit] = fetchMock.mock.calls[0] as [
        string,
        RequestInit,
      ];
      expect(calledUrl).toBe("https://api.sarvam.ai/v2/chat/completions");
      expect(readHeader(calledInit.headers, "api-subscription-key")).toBe(
        "test-sarvam-subscription-key",
      );

      const body = JSON.parse(String(calledInit.body)) as Record<
        string,
        unknown
      >;
      expect(body.model).toBe("sarvam-105b");
      expect(body.reasoning_effort).toBeNull();
      expect(body.max_tokens).toBe(1500);
      expect(body.temperature).toBe(0.4);
      expect(body).not.toHaveProperty("max_completion_tokens");
      expect(body.response_format).toMatchObject({
        type: "json_schema",
        json_schema: {
          name: "aangan_heirloom",
          strict: true,
        },
      });

      expect(fallbackUsed).toBe(false);
      expect(synthesis.heirloomTitle).toBe("Ma's Winter Gajar Halwa");
      expect(synthesis.updatedCallSparks).toHaveLength(3);
      expect(telemetry.model).toBe("sarvam-105b");
      expect(telemetry.requestId).toBe("req_105b_primary");
    });

    it("retries ONCE with reasoning_effort=null, max_tokens=1200, and response_format={type:'json_object'} when first response has empty content (finish_reason='length')", async () => {
      process.env.SARVAM_REASONING_EFFORT = "medium";

      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              id: "chatcmpl_len_exhausted",
              choices: [
                {
                  index: 0,
                  finish_reason: "length",
                  message: {
                    role: "assistant",
                    content: "",
                    reasoning_content: "Long internal reasoning trace...",
                  },
                },
              ],
            }),
            { status: 200 },
          ),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              id: "chatcmpl_retry_ok",
              choices: [
                {
                  index: 0,
                  finish_reason: "stop",
                  message: {
                    role: "assistant",
                    content: JSON.stringify({
                      heirloomTitle: "Recovered After Empty Content",
                      heirloomTitleNative: "माँ का संदेश",
                      warmSummary:
                        "Warm recovered summary after empty first completion.",
                      extractedHighlights: ["Gajar Halwa", "Evening call"],
                      updatedCallSparks: [
                        "Ask about the halwa aroma.",
                        "Check on knee medicine.",
                        "Plan Sunday evening tea call.",
                      ],
                      narrationScript:
                        "Ma shared a warm note about gajar halwa and her evening routine.",
                    }),
                  },
                },
              ],
            }),
            { status: 200 },
          ),
        );
      globalThis.fetch = fetchMock;

      const { synthesis, fallbackUsed, telemetry } = await synthesizeHeirloom({
        memberName: "Ma",
        relation: "Mother",
        preferredLanguage: "hi-IN",
        originalLanguage: "hi-IN",
        originalText: SAMPLE_FALLBACK_CONTEXT.originalText,
        translatedText: SAMPLE_FALLBACK_CONTEXT.translatedText,
        prism: SAMPLE_PRISM,
        sourceType: "voice_memory",
      });

      expect(fetchMock).toHaveBeenCalledTimes(2);

      const firstBody = JSON.parse(
        String((fetchMock.mock.calls[0] as [string, RequestInit])[1].body),
      ) as Record<string, unknown>;
      expect(firstBody.reasoning_effort).toBe("medium");
      expect(firstBody.max_tokens).toBe(4096);
      expect(firstBody).not.toHaveProperty("max_completion_tokens");

      const secondBody = JSON.parse(
        String((fetchMock.mock.calls[1] as [string, RequestInit])[1].body),
      ) as Record<string, unknown>;
      expect(secondBody.reasoning_effort).toBeNull();
      expect(secondBody.max_tokens).toBe(1200);
      expect(secondBody.response_format).toEqual({ type: "json_object" });
      expect(secondBody).not.toHaveProperty("max_completion_tokens");

      expect(fallbackUsed).toBe(false);
      expect(synthesis.heirloomTitle).toBe("Recovered After Empty Content");
      expect(telemetry.meta?.retried).toBe(true);
    });

    it("retries ONCE on HTTP 400 json_schema rejection and falls back deterministically without throwing on upstream 503 failure", async () => {
      const fetch400Then200 = vi
        .fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              error: { message: "json_schema validation rejected" },
            }),
            { status: 400 },
          ),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              choices: [
                {
                  index: 0,
                  finish_reason: "stop",
                  message: {
                    role: "assistant",
                    content: JSON.stringify({
                      heirloomTitle: "Recovered From 400 Schema Rejection",
                      heirloomTitleNative: "माँ की चिट्ठी",
                      warmSummary:
                        "Recovered cleanly using json_object retry mode.",
                      extractedHighlights: ["Letter"],
                      updatedCallSparks: [
                        "Ask about the old courtyard letter.",
                        "Ask who visited last week.",
                        "Share a photo back tonight.",
                      ],
                      narrationScript:
                        "Ma's note came through warmly on retry.",
                    }),
                  },
                },
              ],
            }),
            { status: 200 },
          ),
        );
      globalThis.fetch = fetch400Then200;

      const recovered = await synthesizeHeirloom({
        memberName: "Ma",
        relation: "Mother",
        preferredLanguage: "hi-IN",
        originalLanguage: "hi-IN",
        originalText: SAMPLE_FALLBACK_CONTEXT.originalText,
        translatedText: SAMPLE_FALLBACK_CONTEXT.translatedText,
        prism: SAMPLE_PRISM,
        sourceType: "artifact_scan",
      });
      expect(fetch400Then200).toHaveBeenCalledTimes(2);
      expect(recovered.fallbackUsed).toBe(false);
      expect(recovered.synthesis.heirloomTitle).toBe(
        "Recovered From 400 Schema Rejection",
      );

      // Now verify total upstream 503 outage never crashes a live demo
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ message: "Model overloaded" }), {
          status: 503,
        }),
      );

      const safeFallback = await synthesizeHeirloom({
        memberName: "Ma",
        relation: "Mother",
        preferredLanguage: "hi-IN",
        originalLanguage: "hi-IN",
        originalText: SAMPLE_FALLBACK_CONTEXT.originalText,
        translatedText: SAMPLE_FALLBACK_CONTEXT.translatedText,
        prism: SAMPLE_PRISM,
        sourceType: "call_debrief",
      });
      expect(safeFallback.fallbackUsed).toBe(true);
      expect(safeFallback.telemetry.fallbackUsed).toBe(true);
      expect(() =>
        HeirloomSynthesisSchema.parse(safeFallback.synthesis),
      ).not.toThrow();
    });
  });

  describe("src/lib/sarvam/doc-ai.ts — Sarvam Extract & Sarvam Parse", () => {
    it("provides exact flat Extract schemas for recipe, prescription, letter, and auto", () => {
      const recipeSchema = getExtractSchema("recipe") as {
        type: string;
        properties: Record<string, unknown>;
      };
      expect(recipeSchema.type).toBe("object");
      expect(Object.keys(recipeSchema.properties)).toEqual([
        "dish_name",
        "ingredients",
        "steps",
        "secret_tip",
        "attribution",
      ]);

      const rxSchema = getExtractSchema("prescription") as {
        type: string;
        properties: Record<string, unknown>;
      };
      expect(Object.keys(rxSchema.properties)).toEqual([
        "doctor_or_clinic",
        "date",
        "medications",
        "care_advice",
        "follow_up_date",
      ]);

      const letterSchema = getExtractSchema("letter") as {
        type: string;
        properties: Record<string, unknown>;
      };
      expect(Object.keys(letterSchema.properties)).toEqual([
        "salutation",
        "date_or_place",
        "body_text",
        "people_and_places",
        "signed_by",
      ]);

      const autoSchema = getExtractSchema("auto") as {
        type: string;
        properties: Record<string, unknown>;
      };
      expect(autoSchema.type).toBe("object");
      expect(autoSchema.properties).toHaveProperty("dish_name");
      expect(autoSchema.properties).toHaveProperty("medications");
      expect(autoSchema.properties).toHaveProperty("body_text");
    });

    it("submitExtractJob sends mode='basic', output_format='json', model='sarvam-vision-v1', auto_orient='true', and Idempotency-Key header", async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            job_id: "job_ext_recipe_01",
            status: "pending",
            run_id: "run_01",
          }),
          {
            status: 200,
            headers: { "x-request-id": "req_ext_01" },
          },
        ),
      );
      globalThis.fetch = fetchMock;

      const fakeJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
      const submitted = await submitExtractJob(
        fakeJpeg,
        "ma-halwa-recipe.jpg",
        "image/jpeg",
        "recipe",
        "idem-recipe-123",
        "hi-IN",
      );

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [calledUrl, calledInit] = fetchMock.mock.calls[0] as [
        string,
        RequestInit,
      ];
      expect(calledUrl).toBe("https://api.sarvam.ai/doc-ai/v1/job/extract");
      expect(calledInit.method).toBe("POST");
      expect(readHeader(calledInit.headers, "api-subscription-key")).toBe(
        "test-sarvam-subscription-key",
      );
      expect(readHeader(calledInit.headers, "Idempotency-Key")).toBe(
        "idem-recipe-123",
      );

      const formData = calledInit.body as FormData;
      expect(formData).toBeInstanceOf(FormData);
      expect(formData.get("mode")).toBe("basic");
      expect(formData.get("output_format")).toBe("json");
      expect(formData.get("model")).toBe("sarvam-vision-v1");
      expect(formData.get("auto_orient")).toBe("true");
      expect(formData.get("language")).toBe("hi-IN");

      const sentSchema = JSON.parse(String(formData.get("schema"))) as Record<
        string,
        unknown
      >;
      expect(sentSchema).toEqual(getExtractSchema("recipe"));

      expect(submitted.jobId).toBe("job_ext_recipe_01");
      expect(submitted.status).toBe("pending");
      expect(submitted.telemetry.model).toBe("sarvam-vision-v1");
      expect(submitted.telemetry.requestId).toBe("req_ext_01");
    });

    it("submitParseJob sends output_format='json', model='sarvam-vision-v1', and auto_orient='true'", async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            job_id: "job_parse_01",
            status: "pending",
          }),
          { status: 200 },
        ),
      );
      globalThis.fetch = fetchMock;

      const submitted = await submitParseJob(
        Buffer.from([0xff, 0xd8, 0xff]),
        "old-letter.jpg",
        "image/jpeg",
        "bn-IN",
      );

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [calledUrl, calledInit] = fetchMock.mock.calls[0] as [
        string,
        RequestInit,
      ];
      expect(calledUrl).toBe("https://api.sarvam.ai/doc-ai/v1/job/parse");
      const formData = calledInit.body as FormData;
      expect(formData.get("output_format")).toBe("json");
      expect(formData.get("model")).toBe("sarvam-vision-v1");
      expect(formData.get("auto_orient")).toBe("true");
      expect(formData.get("language")).toBe("bn-IN");
      expect(submitted.jobId).toBe("job_parse_01");
      expect(submitted.status).toBe("pending");
    });

    it("pollDocJobStatus marks both 'completed' and 'partially_completed' as isTerminal=true and isUsable=true", async () => {
      const statuses = [
        {
          raw: "pending",
          expected: { status: "pending", isTerminal: false, isUsable: false },
        },
        {
          raw: "running",
          expected: { status: "running", isTerminal: false, isUsable: false },
        },
        {
          raw: "completed",
          expected: { status: "completed", isTerminal: true, isUsable: true },
        },
        {
          raw: "partially_completed",
          expected: {
            status: "partially_completed",
            isTerminal: true,
            isUsable: true,
          },
        },
        {
          raw: "failed",
          expected: { status: "failed", isTerminal: true, isUsable: false },
        },
        {
          raw: "rejected",
          expected: { status: "rejected", isTerminal: true, isUsable: false },
        },
      ] as const;

      for (const item of statuses) {
        globalThis.fetch = vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({
              job_id: "job_poll_test",
              status: item.raw,
            }),
            { status: 200 },
          ),
        );
        const polled = await pollDocJobStatus("job_poll_test");
        expect(polled).toEqual(item.expected);
      }
    });

    it("fetchExtractResults extracts both bbox_norm and region_norm across scalar and array annotations, maps highlightGroup, skips missing sources safely, and flags isSparse on empty output", async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              job_id: "job_ext_recipe_01",
              type: "extract",
              status: "partially_completed",
              result: {
                dish_name: "बुआ जी का गाजर का हलवा",
                ingredients: ["लाल गाजर — 1 किलो", "देसी घी — 4 बड़े चम्मच"],
                steps: ["धीमी आँच पर गाजर भूनें"],
                secret_tip: "खोया अलग से भूनें, फिर इलायची डालें।",
                attribution: "",
              },
              annotations: {
                dish_name: {
                  confidence: 0.99,
                  sources: [
                    {
                      page_num: 1,
                      bbox_norm: [0.15, 0.12, 0.66, 0.18],
                    },
                  ],
                },
                // Array of per-item annotation leaves
                ingredients: [
                  {
                    confidence: 0.97,
                    sources: [
                      {
                        page_num: 1,
                        bbox_norm: [0.17, 0.27, 0.57, 0.31],
                      },
                    ],
                  },
                  {
                    confidence: 0.95,
                    sources: [
                      {
                        page_num: 1,
                        // region_norm fallback when bbox_norm is absent!
                        region_norm: [0.17, 0.32, 0.49, 0.36],
                      },
                    ],
                  },
                ],
                // Single annotation object covering an array field
                steps: {
                  confidence: 0.93,
                  sources: [
                    {
                      page_num: 1,
                      bbox_norm: [0.18, 0.54, 0.76, 0.58],
                    },
                  ],
                },
                secret_tip: {
                  confidence: 0.98,
                  sources: [
                    {
                      page_num: 1,
                      region_norm: [0.17, 0.69, 0.88, 0.85],
                    },
                  ],
                },
                // Missing sources must be skipped without crashing
                attribution: {
                  confidence: 0,
                },
              },
            }),
            { status: 200 },
          ),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              job_id: "job_ext_empty_02",
              type: "extract",
              status: "completed",
              result: {
                dish_name: "",
                ingredients: [],
                steps: [],
                secret_tip: null,
              },
              annotations: {
                dish_name: { confidence: 0 },
                ingredients: [],
              },
            }),
            { status: 200 },
          ),
        );
      globalThis.fetch = fetchMock;

      const rich = await fetchExtractResults("job_ext_recipe_01", "recipe");
      expect(rich.isSparse).toBe(false);
      expect(rich.plainText).toContain("बुआ जी का गाजर का हलवा");
      expect(rich.plainText).toContain("खोया अलग से भूनें");
      expect(rich.annotations).toHaveLength(5);

      for (const ann of rich.annotations) {
        expect(() => NormalizedAnnotationSchema.parse(ann)).not.toThrow();
        expect(ann.bboxNorm).toBeDefined();
      }

      const byGroup = rich.annotations.map((a) => a.highlightGroup);
      expect(byGroup).toContain("general");
      expect(byGroup).toContain("ingredient");
      expect(byGroup).toContain("step");
      expect(byGroup).toContain("tip");

      const secondIngredient = rich.annotations.find((a) =>
        a.value.includes("देसी घी"),
      );
      expect(secondIngredient?.bboxNorm).toEqual([0.17, 0.32, 0.49, 0.36]);
      expect(secondIngredient?.regionNorm).toEqual([0.17, 0.32, 0.49, 0.36]);

      const sparse = await fetchExtractResults("job_ext_empty_02", "recipe");
      expect(sparse.isSparse).toBe(true);
      expect(sparse.annotations).toEqual([]);
      expect(sparse.plainText.trim()).toBe("");

      globalThis.fetch = vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            job_id: "job_ext_rx_03",
            type: "extract",
            status: "completed",
            result: {
              doctor_or_clinic: "Dr. A. Deshmukh, Pune",
              medications: ["Tab Telma 40mg — 1-0-0"],
              follow_up_date: "15 Jan 2027",
            },
            annotations: {
              doctor_or_clinic: {
                confidence: 0.99,
                sources: [{ page_num: 0, bbox_norm: [0.25, 0.19, 0.76, 0.26] }],
              },
              medications: [
                {
                  confidence: 0.98,
                  sources: [{ page_num: 0, bbox_norm: [0.2, 0.45, 0.85, 0.49] }],
                },
              ],
              follow_up_date: {
                confidence: 0.97,
                sources: [
                  { page_num: 0, region_norm: [0.2, 0.63, 0.5, 0.67] },
                ],
              },
            },
          }),
          { status: 200 },
        ),
      );

      const rx = await fetchExtractResults("job_ext_rx_03", "prescription");
      expect(rx.isSparse).toBe(false);
      expect(rx.annotations.map((a) => a.highlightGroup)).toEqual([
        "date",
        "med",
        "date",
      ]);
    });

    it("fetchParseResults sorts blocks by reading_order, joins plainText, and maps block bbox_norm into NormalizedAnnotation[]", async () => {
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            job_id: "job_parse_01",
            type: "digitise",
            status: "completed",
            documents: [
              {
                filename: "old-letter.jpg",
                pages: [
                  {
                    page_num: 1,
                    blocks: [
                      {
                        block_id: "blk_2",
                        reading_order: 2,
                        layout_tag: "paragraph",
                        text: "आशा है तुम स्वस्थ हो और समय पर खाना खा रहे हो।",
                        bbox_norm: [0.12, 0.3, 0.88, 0.45],
                      },
                      {
                        block_id: "blk_1",
                        reading_order: 1,
                        layout_tag: "header",
                        text: "प्रिय बेटा,",
                        bbox_norm: [0.12, 0.14, 0.42, 0.2],
                      },
                    ],
                  },
                ],
              },
            ],
          }),
          { status: 200 },
        ),
      );

      const parsed = await fetchParseResults("job_parse_01");
      expect(parsed.plainText).toBe(
        "प्रिय बेटा,\nआशा है तुम स्वस्थ हो और समय पर खाना खा रहे हो।",
      );
      expect(parsed.annotations).toHaveLength(2);
      expect(parsed.annotations[0].value).toBe("प्रिय बेटा,");
      expect(parsed.annotations[0].bboxNorm).toEqual([0.12, 0.14, 0.42, 0.2]);
      expect(parsed.annotations[1].value).toContain("आशा है तुम स्वस्थ हो");
      for (const ann of parsed.annotations) {
        expect(() => NormalizedAnnotationSchema.parse(ann)).not.toThrow();
      }
    });
  });
});
