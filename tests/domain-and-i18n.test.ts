import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  CourtyardSchema,
  HeirloomMemorySchema,
  LivingPostcardSchema,
  NormalizedBoxSchema,
  StructuredArtifactDataSchema,
  SupportedLanguageCodeSchema,
} from "@/types/domain";
import {
  PrismResultSchema,
  QuotaStatusSchema,
  SarvamTelemetrySchema,
} from "@/types/telemetry";
import { getServerEnv } from "@/lib/env";
import {
  SUPPORTED_LANGUAGES,
  SUPPORTED_LANGUAGE_CODES,
  isSupportedLanguage,
} from "@/lib/i18n/languages";
import {
  GHAR_STRINGS,
  getGharStrings,
  type GharCopy,
} from "@/lib/i18n/ghar-strings";
import { parseSmokeArgs, runSmokeSarvam } from "../scripts/smoke-sarvam";

const EXPECTED_11_CODES = [
  "hi-IN",
  "ta-IN",
  "te-IN",
  "bn-IN",
  "mr-IN",
  "kn-IN",
  "ml-IN",
  "gu-IN",
  "pa-IN",
  "od-IN",
  "en-IN",
] as const;

const EXPECTED_15_GHAR_KEYS: readonly (keyof GharCopy)[] = [
  "greeting",
  "promptLabel",
  "listen",
  "stop",
  "speakBtn",
  "speakSub",
  "photoBtn",
  "photoSub",
  "listening",
  "stopAndSend",
  "cancel",
  "sending",
  "sentTitle",
  "callNow",
  "sendAnother",
];

describe("11-language registry (src/lib/i18n/languages.ts)", () => {
  it("contains exactly the 11 Sarvam end-to-end language codes including od-IN", () => {
    expect(SUPPORTED_LANGUAGE_CODES).toHaveLength(11);
    expect([...SUPPORTED_LANGUAGE_CODES]).toEqual([...EXPECTED_11_CODES]);
    expect(SUPPORTED_LANGUAGES).toHaveLength(11);
    expect(SUPPORTED_LANGUAGES.map((l) => l.code)).toEqual([...EXPECTED_11_CODES]);
  });

  it("rejects legacy or-IN and maps Odia (od-IN) bulbulLangTag to 'or'", () => {
    expect(isSupportedLanguage("od-IN")).toBe(true);
    expect(isSupportedLanguage("or-IN")).toBe(false);
    expect(isSupportedLanguage("unknown")).toBe(false);
    expect(SupportedLanguageCodeSchema.safeParse("od-IN").success).toBe(true);
    expect(SupportedLanguageCodeSchema.safeParse("or-IN").success).toBe(false);

    const odia = SUPPORTED_LANGUAGES.find((lang) => lang.code === "od-IN");
    expect(odia).toBeDefined();
    expect(odia?.bulbulLangTag).toBe("or");
    expect(odia?.isIndic).toBe(true);
  });

  it("populates complete metadata for all 11 languages", () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      expect(lang.englishName.trim().length).toBeGreaterThan(0);
      expect(lang.nativeName.trim().length).toBeGreaterThan(0);
      expect(lang.shortBadge.trim().length).toBeGreaterThan(0);
      expect(lang.scriptTag.trim().length).toBeGreaterThan(0);
      expect(lang.googleFontFamily.trim().length).toBeGreaterThan(0);
      expect(lang.bulbulLangTag.trim().length).toBeGreaterThan(0);
      expect(lang.isIndic).toBe(lang.code !== "en-IN");
    }
  });
});

describe("11-language Elder Ghar UI strings (src/lib/i18n/ghar-strings.ts)", () => {
  it("provides non-empty localized copy for all 15 keys across all 11 languages", () => {
    expect(Object.keys(GHAR_STRINGS)).toHaveLength(11);

    for (const code of EXPECTED_11_CODES) {
      const copy = GHAR_STRINGS[code];
      expect(copy).toBeDefined();
      expect(Object.keys(copy).sort()).toEqual([...EXPECTED_15_GHAR_KEYS].sort());

      for (const key of EXPECTED_15_GHAR_KEYS) {
        expect(typeof copy[key]).toBe("string");
        expect(copy[key].trim().length).toBeGreaterThan(0);
      }
    }
  });

  it("matches exact native Prep Kit strings and falls back safely to en-IN on unknown code", () => {
    expect(GHAR_STRINGS["hi-IN"].sentTitle).toBe("आँगन में सुरक्षित पहुँच गया!");
    expect(GHAR_STRINGS["ta-IN"].greeting).toBe("வணக்கம்");
    expect(GHAR_STRINGS["bn-IN"].speakBtn).toBe("বলে পাঠান");
    expect(GHAR_STRINGS["od-IN"].listen).toBe("ଶୁଣନ୍ତୁ");
    expect(GHAR_STRINGS["pa-IN"].greeting).toBe("ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ");

    expect(getGharStrings("hi-IN")).toEqual(GHAR_STRINGS["hi-IN"]);
    expect(getGharStrings("unknown")).toEqual(GHAR_STRINGS["en-IN"]);
    expect(getGharStrings("or-IN")).toEqual(GHAR_STRINGS["en-IN"]);
  });
});

describe("Domain & telemetry Zod schemas (src/types/domain.ts & telemetry.ts)", () => {
  const baseMemory = {
    id: "mem_01",
    courtyardId: "cy_demo1234",
    memberId: "mem_ma",
    type: "artifact_scan" as const,
    status: "ready" as const,
    stage: "ready" as const,
    createdAt: "2026-12-26T07:00:00.000Z",
    originalLanguage: "hi-IN" as const,
    originalText: "गाजर 1 किलो, घी 4 चम्मच",
    translations: {
      "en-IN": "1 kg carrots, 4 spoons ghee",
    },
    romanizedText: "Gajar 1 kilo, ghee 4 chammach",
    title: "Bua ji's Winter Gajar Halwa",
    titleNative: "बुआ जी का गाजर हलवा",
    warmSummary:
      "Ma shared Bua ji's handwritten winter halwa card with her slow-roasting ghee note.",
    extractedHighlights: ["Gajar Halwa", "Bua ji", "Cardamom"],
    narrationAudioUrls: {},
  };

  it("accepts processing, ready, and failed statuses on HeirloomMemorySchema", () => {
    for (const status of ["processing", "ready", "failed"] as const) {
      const parsed = HeirloomMemorySchema.safeParse({
        ...baseMemory,
        status,
      });
      expect(parsed.success).toBe(true);
    }
  });

  it("accepts both bboxNorm and regionNorm annotations and rejects coordinates outside 0..1", () => {
    const validWithAnnotations = HeirloomMemorySchema.safeParse({
      ...baseMemory,
      annotations: [
        {
          field: "ingredients[0]",
          label: "Ingredient 1",
          value: "गाजर 1 किलो",
          confidence: 0.98,
          pageNum: 1,
          bboxNorm: [0.12, 0.2, 0.78, 0.28],
          highlightGroup: "ingredient",
        },
        {
          field: "secret_tip",
          label: "Secret Tip",
          value: "खोया अंत में डालें",
          confidence: 0.94,
          pageNum: 1,
          regionNorm: [0.1, 0.72, 0.85, 0.84],
          bboxNorm: [0.11, 0.73, 0.84, 0.83],
          highlightGroup: "tip",
        },
      ],
    });
    expect(validWithAnnotations.success).toBe(true);

    const outOfRangeHigh = HeirloomMemorySchema.safeParse({
      ...baseMemory,
      annotations: [
        {
          field: "ingredients[0]",
          label: "Ingredient 1",
          value: "गाजर 1 किलो",
          confidence: 0.98,
          pageNum: 1,
          bboxNorm: [0.12, 0.2, 1.05, 0.28],
        },
      ],
    });
    expect(outOfRangeHigh.success).toBe(false);

    const outOfRangeNegative = NormalizedBoxSchema.safeParse([-0.01, 0.1, 0.5, 0.6]);
    expect(outOfRangeNegative.success).toBe(false);
  });

  it("validates StructuredArtifactDataSchema discriminated union and CourtyardSchema dictionary limit", () => {
    expect(
      StructuredArtifactDataSchema.safeParse({
        kind: "recipe",
        dishName: "Gajar Halwa",
        ingredients: ["1 kg red carrots"],
        steps: ["Grate and simmer in milk"],
        secretTip: "Add khoya only at the end",
      }).success,
    ).toBe(true);

    expect(
      StructuredArtifactDataSchema.safeParse({
        kind: "prescription",
        doctorOrClinic: "Sharma Clinic",
        medications: ["Tab Amlodipine 5mg (1-0-0)"],
        careAdvice: ["Morning walk 20 mins"],
      }).success,
    ).toBe(true);

    expect(
      StructuredArtifactDataSchema.safeParse({
        kind: "letter",
        salutation: "प्रिय बेटा",
        bodyText: "यहाँ सब कुशल है।",
      }).success,
    ).toBe(true);

    const tooManyTerms = Array.from({ length: 51 }, (_, idx) => `term_${idx}`);
    const courtyardCheck = CourtyardSchema.safeParse({
      id: "cy_demo1234",
      name: "Sharma Aangan",
      ownerName: "Aarav",
      createdAt: "2026-12-26T07:00:00.000Z",
      updatedAt: "2026-12-26T07:00:00.000Z",
      familyDictionary: tooManyTerms,
      members: [],
      memories: [],
    });
    expect(courtyardCheck.success).toBe(false);
  });

  it("parses LivingPostcardSchema cleanly without leaking courtyardId or other members", () => {
    const rawSnapshot = {
      token: "pc_abc123xyz",
      createdAt: "2026-12-26T07:10:00.000Z",
      memberName: "Ma",
      memberRelation: "Mother",
      languageCode: "hi-IN",
      title: "Bua ji's Winter Gajar Halwa",
      titleNative: "बुआ जी का गाजर हलवा",
      quoteNative: "खोया अंत में धीमी आँच पर ही डालना।",
      quoteRomanized: "Khoya ant mein dheemi aanch par hi daalna.",
      quoteEnglish: "Fold in the khoya only at the end over a gentle flame.",
      secretTip: "Roast cashews in the first spoon of ghee.",
      callSpark: "Ask Ma about Bua ji's brass kadhai from Allahabad.",
      artifactImageUrl: "/samples/artifact-recipe-hi.jpg",
      secretTipBboxNorm: [0.1, 0.72, 0.85, 0.84],
      audioUrl: "/samples/voice-ma-recipe-hi.wav",
      audioSource: "original",
      courtyardName: "Sharma Family Aangan",
      courtyardId: "cy_secret_should_not_leak",
      members: [{ name: "Appa" }],
    };

    const parsed = LivingPostcardSchema.parse(rawSnapshot);
    expect(parsed.token).toBe("pc_abc123xyz");
    expect(parsed.audioSource).toBe("original");
    expect("courtyardId" in parsed).toBe(false);
    expect("members" in parsed).toBe(false);
  });

  it("validates PrismResultSchema, SarvamTelemetrySchema, and QuotaStatusSchema", () => {
    const prism = PrismResultSchema.parse({
      category: "story",
      categoryProbabilities: {
        story: 0.81,
        recipe: 0.05,
        health_care: 0.04,
        everyday_checkin: 0.1,
      },
      callUrgency: "call_today",
      callUrgencyScore: 3.12,
      callUrgencyProbabilities: {
        relaxed: 0.02,
        warm_soon: 0.08,
        this_week: 0.14,
        call_today: 0.68,
        urgent_care: 0.08,
      },
      unspokenLonging: { score: 0.91, triggered: true },
      subtleHealthWatch: { score: 0.12, triggered: false },
      latencyMs: 48,
    });
    expect(prism.unspokenLonging.triggered).toBe(true);

    const telemetry = SarvamTelemetrySchema.parse({
      steps: [
        {
          product: "saaras",
          model: "saaras:v4",
          endpoint: "https://api.sarvam.ai/speech-to-text",
          latencyMs: 412,
          requestId: "req_123",
        },
      ],
      detectedLanguage: "hi-IN",
      languageProbability: 0.99,
      matchedKeyterms: ["बुआ जी"],
      totalLatencyMs: 460,
    });
    expect(telemetry.steps).toHaveLength(1);

    const quota = QuotaStatusSchema.parse({
      mode: "live",
      judgeBypassActive: false,
      dailyUsed: 2,
      dailyLimit: 12,
      remaining: 10,
    });
    expect(quota.remaining).toBe(10);
  });
});

describe("Lazy server environment loader (src/lib/env.ts)", () => {
  it("falls back to KV_REST_API_* when UPSTASH_REDIS_REST_* are unset or empty", () => {
    const env = getServerEnv({
      NODE_ENV: "test",
      UPSTASH_REDIS_REST_URL: "",
      KV_REST_API_URL: "https://kv-mumbai.upstash.io",
      KV_REST_API_TOKEN: "kv_secret_token",
    });

    expect(env.redisRestUrl).toBe("https://kv-mumbai.upstash.io");
    expect(env.redisRestToken).toBe("kv_secret_token");
    expect(env.hasRedis).toBe(true);
    expect(env.hasBlob).toBe(false);
  });

  it("prefers UPSTASH_REDIS_REST_* when both UPSTASH_REDIS_REST_* and KV_REST_API_* exist", () => {
    const env = getServerEnv({
      NODE_ENV: "test",
      UPSTASH_REDIS_REST_URL: "https://primary.upstash.io",
      UPSTASH_REDIS_REST_TOKEN: "primary_token",
      KV_REST_API_URL: "https://secondary.upstash.io",
      KV_REST_API_TOKEN: "secondary_token",
      BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_123",
      VERCEL: "1",
    });

    expect(env.redisRestUrl).toBe("https://primary.upstash.io");
    expect(env.redisRestToken).toBe("primary_token");
    expect(env.hasRedis).toBe(true);
    expect(env.hasBlob).toBe(true);
    expect(env.isVercel).toBe(true);
  });

  it("applies safe defaults for dailyLiveCallLimit (12), ipHourlyLimit (3), and sarvamReasoningEffort ('none')", () => {
    const env = getServerEnv({ NODE_ENV: "test" });

    expect(env.sarvamApiKey).toBeUndefined();
    expect(env.dailyLiveCallLimit).toBe(12);
    expect(env.ipHourlyLimit).toBe(3);
    expect(env.sarvamReasoningEffort).toBe("none");
    expect(env.isVercel).toBe(false);
    expect(env.hasRedis).toBe(false);
    expect(env.hasBlob).toBe(false);
  });

  it("parses explicit quota overrides and valid reasoning effort values", () => {
    const env = getServerEnv({
      NODE_ENV: "test",
      SARVAM_API_KEY: "  sk_sarvam_test  ",
      JUDGE_BYPASS_TOKEN: "judge_secret_token",
      DAILY_LIVE_CALL_LIMIT: "120",
      IP_HOURLY_LIMIT: "10",
      SARVAM_REASONING_EFFORT: "medium",
    });

    expect(env.sarvamApiKey).toBe("sk_sarvam_test");
    expect(env.judgeBypassToken).toBe("judge_secret_token");
    expect(env.dailyLiveCallLimit).toBe(120);
    expect(env.ipHourlyLimit).toBe(10);
    expect(env.sarvamReasoningEffort).toBe("medium");
  });
});

describe("Day-1 Sarvam smoke test script (scripts/smoke-sarvam.ts)", () => {
  it("parses --list-voices flag and optional JPEG artifact path cleanly", () => {
    expect(parseSmokeArgs(["--list-voices", "./public/samples/artifact-recipe-hi.jpg"])).toEqual({
      listVoices: true,
      artifactPath: "./public/samples/artifact-recipe-hi.jpg",
    });
    expect(parseSmokeArgs([])).toEqual({
      listVoices: false,
      artifactPath: undefined,
    });
  });

  it("prints a clean error, returns exit code 1, and makes zero network requests when SARVAM_API_KEY is missing", async () => {
    const errors: string[] = [];
    const logs: string[] = [];
    const exitCode = await runSmokeSarvam({
      env: { NODE_ENV: "test" },
      argv: [],
      log: {
        log: (...args: unknown[]) => logs.push(args.map(String).join(" ")),
        error: (...args: unknown[]) => errors.push(args.map(String).join(" ")),
      },
      fetchImpl: async () => {
        throw new Error("Network must never be called when SARVAM_API_KEY is absent");
      },
    });

    expect(exitCode).toBe(1);
    expect(errors.join("\n")).toContain("SARVAM_API_KEY");
  });

  it("loads SARVAM_API_KEY from .env.local fallback and sends verified payloads across all 6 endpoints", async () => {
    const tmpDir = mkdtempSync(path.join(os.tmpdir(), "aangan-smoke-"));
    const dotEnvPath = path.join(tmpDir, ".env.local");
    writeFileSync(dotEnvPath, 'SARVAM_API_KEY="sk_dotenv_live_key"\n', "utf8");

    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      calls.push({ url, init });

      if (url.endsWith("/text-to-speech")) {
        return new Response(
          JSON.stringify({
            request_id: "req_tts",
            audios: [Buffer.from("fake-mp3").toString("base64")],
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/speech-to-text")) {
        return new Response(
          JSON.stringify({
            request_id: "req_stt",
            transcript: "बुआ जी का गाजर हलवा",
            language_code: "hi-IN",
            language_probability: 0.99,
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/translate")) {
        return new Response(
          JSON.stringify({ translated_text: "Translated family note" }),
          { status: 200 },
        );
      }
      if (url.endsWith("/v2/systemone")) {
        return new Response(
          JSON.stringify({
            model: "sarvam-prism",
            answers: {
              category: { type: "choice", choice: "recipe", probabilities: { recipe: 0.9 } },
            },
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/v2/chat/completions")) {
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    heirloomTitle: "Bua ji's Gajar Halwa",
                    heirloomTitleNative: "बुआ जी का गाजर हलवा",
                    warmSummary: "Warm winter recipe.",
                    extractedHighlights: ["Gajar Halwa"],
                    updatedCallSparks: ["Q1", "Q2", "Q3"],
                    narrationScript: "Warm summary.",
                  }),
                },
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/doc-ai/v1/job/extract")) {
        return new Response(
          JSON.stringify({ job_id: "job_extract_1", status: "completed" }),
          { status: 200 },
        );
      }
      if (url.includes("/doc-ai/v1/job/job_extract_1/results")) {
        return new Response(
          JSON.stringify({
            result: { dish_name: "Gajar Halwa" },
            annotations: { dish_name: { confidence: 0.98 } },
          }),
          { status: 200 },
        );
      }
      return new Response("Not found", { status: 404 });
    };

    try {
      const logs: string[] = [];
      const errors: string[] = [];
      const exitCode = await runSmokeSarvam({
        env: { NODE_ENV: "test" },
        dotEnvPath,
        argv: ["./public/samples/artifact-recipe-hi.jpg"],
        fetchImpl: mockFetch,
        log: {
          log: (...args: unknown[]) => logs.push(args.map(String).join(" ")),
          error: (...args: unknown[]) => errors.push(args.map(String).join(" ")),
        },
      });

      expect(exitCode).toBe(0);
      expect(errors).toEqual([]);

      // TTS (1) + STT (1) + Mayura x2 (2) + Prism (1) + 105B (1) + Extract submit (1) + Extract results (1) = 8
      expect(calls).toHaveLength(8);
      for (const call of calls) {
        const headers = new Headers(call.init?.headers);
        expect(headers.get("api-subscription-key")).toBe("sk_dotenv_live_key");
      }

      const ttsBody = JSON.parse(String(calls[0]?.init?.body));
      expect(ttsBody.model).toBe("bulbul:v4-flash");
      expect(ttsBody.output_audio_codec).toBe("mp3");

      const mayuraRomanBody = JSON.parse(String(calls[2]?.init?.body));
      expect(mayuraRomanBody.model).toBe("mayura:v1");
      expect(mayuraRomanBody.output_script).toBe("roman");
      expect("enable_preprocessing" in mayuraRomanBody).toBe(false);

      const prismBody = JSON.parse(String(calls[4]?.init?.body));
      expect(prismBody.model).toBe("sarvam-prism");
      expect(Object.keys(prismBody.questions)).toEqual([
        "category",
        "call_urgency",
        "unspoken_longing",
        "subtle_health_watch",
      ]);

      const llmBody = JSON.parse(String(calls[5]?.init?.body));
      expect(llmBody.model).toBe("sarvam-105b");
      expect(llmBody.reasoning_effort).toBeNull();
      expect(llmBody.max_tokens).toBe(1500);
      expect("max_completion_tokens" in llmBody).toBe(false);
      expect(llmBody.response_format.type).toBe("json_schema");
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

