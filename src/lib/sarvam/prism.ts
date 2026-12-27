import type { CallUrgencyLevel, MemoryCategory } from "@/types/domain";
import type { PrismResult, SarvamStepTelemetry } from "@/types/telemetry";
import { sarvamFetchJson } from "@/lib/sarvam/client";
import { measureSarvamStep } from "@/lib/sarvam/errors";
import { SARVAM_ENDPOINTS, SARVAM_MODELS } from "@/lib/sarvam/models";

const PRISM_ENDPOINT = "https://api.sarvam.ai/v2/systemone";
const PRISM_MODEL = "sarvam-prism";

export const PRISM_NOUL_TRIGGER_THRESHOLD = 0.55;

export const PRISM_CATEGORIES = [
  "story",
  "recipe",
  "health_care",
  "everyday_checkin",
] as const satisfies readonly MemoryCategory[];

export const URGENCY_LEVELS = [
  "relaxed",
  "warm_soon",
  "this_week",
  "call_today",
  "urgent_care",
] as const satisfies readonly CallUrgencyLevel[];

/**
 * Exact 4-question Indian family subtext rubric for `POST /v2/systemone` (`sarvam-prism`).
 * IMPORTANT: Never add unknown keys inside any question or top-level `temperature`/`max_tokens`/`stream`
 * — `sarvam-prism` rejects them with HTTP 422.
 */
export const PRISM_SUBTEXT_QUESTIONS = {
  category: {
    type: "choice",
    instructions:
      "Classify the primary theme of this Indian family voice note, call debrief, or scanned handwritten document.",
    criteria: {
      story:
        "Personal family memory, relative update, childhood anecdote, festival reflection, or letter",
      recipe:
        "Cooking instructions, dish name, ingredients, or kitchen tip",
      health_care:
        "Medicine, prescription, refill, symptom, knee/BP/sugar pain, doctor visit, or follow-up check",
      everyday_checkin:
        "Simple routine greeting, weather update, or short everyday check-in",
    },
  },
  call_urgency: {
    type: "score",
    instructions:
      "Rate how soon the adult child should call this family member back based on emotional warmth, longing, elapsed days since last call, or care cues.",
    criteria: [...URGENCY_LEVELS],
  },
  unspoken_longing: {
    type: "noul",
    instructions:
      "Does the speaker subtly miss their child, feel lonely, or soften a wish to talk/visit (including classic Indian understatement like 'koi baat nahi, tu busy hoga' or 'jab time mile call karna')?",
  },
  subtle_health_watch: {
    type: "noul",
    instructions:
      "Is a health symptom, fatigue, pain, medicine refill, doctor visit, or care reminder tucked casually inside this message?",
  },
} as const;

interface RawChoiceAnswer {
  type?: string;
  choice?: unknown;
  confidence?: unknown;
  probabilities?: Record<string, unknown>;
}

interface RawScoreAnswer {
  type?: string;
  score?: unknown;
  confidence?: unknown;
  legend?: Record<string, unknown>;
  probabilities?: Record<string, unknown>;
}

interface RawNoulAnswer {
  type?: string;
  noul?: unknown;
}

interface SystemOneRawResponse {
  request_id?: string;
  model?: string;
  answers?: {
    category?: RawChoiceAnswer;
    call_urgency?: RawScoreAnswer;
    unspoken_longing?: RawNoulAnswer;
    subtle_health_watch?: RawNoulAnswer;
  };
  usage?: Record<string, unknown>;
}

export interface EvaluateSubtextPrismOptions {
  state: string;
}

export interface EvaluateSubtextPrismResult {
  prism: PrismResult;
  telemetry: SarvamStepTelemetry;
}

const CATEGORY_SET = new Set<string>(PRISM_CATEGORIES);
const URGENCY_SET = new Set<string>(URGENCY_LEVELS);

function isMemoryCategory(value: unknown): value is MemoryCategory {
  return typeof value === "string" && CATEGORY_SET.has(value);
}

function isCallUrgencyLevel(value: unknown): value is CallUrgencyLevel {
  return typeof value === "string" && URGENCY_SET.has(value);
}

function clampUnit(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return 0;
  }
  return Math.min(1, Math.max(0, value));
}

function parseCategoryAnswer(raw: RawChoiceAnswer | undefined): {
  category: MemoryCategory;
  categoryProbabilities: Record<MemoryCategory, number>;
} {
  const categoryProbabilities: Record<MemoryCategory, number> = {
    story: 0,
    recipe: 0,
    health_care: 0,
    everyday_checkin: 0,
  };

  if (raw?.probabilities && typeof raw.probabilities === "object") {
    for (const [key, val] of Object.entries(raw.probabilities)) {
      if (isMemoryCategory(key)) {
        categoryProbabilities[key] = clampUnit(val);
      }
    }
  }

  if (isMemoryCategory(raw?.choice)) {
    return {
      category: raw.choice,
      categoryProbabilities,
    };
  }

  let bestCategory: MemoryCategory = "everyday_checkin";
  let bestProb = 0;
  for (const cat of PRISM_CATEGORIES) {
    if (categoryProbabilities[cat] > bestProb) {
      bestProb = categoryProbabilities[cat];
      bestCategory = cat;
    }
  }

  return {
    category: bestCategory,
    categoryProbabilities,
  };
}

function resolveUrgencyKey(
  rawKey: string,
  legend: Record<string, unknown> | undefined,
): CallUrgencyLevel | undefined {
  if (isCallUrgencyLevel(rawKey)) {
    return rawKey;
  }

  const legendVal = legend?.[rawKey];
  if (isCallUrgencyLevel(legendVal)) {
    return legendVal;
  }

  if (/^[0-4]$/.test(rawKey)) {
    return URGENCY_LEVELS[Number(rawKey)];
  }

  return undefined;
}

function parseCallUrgencyAnswer(raw: RawScoreAnswer | undefined): {
  callUrgency: CallUrgencyLevel;
  callUrgencyScore: number;
  callUrgencyProbabilities: Record<CallUrgencyLevel, number>;
} {
  const callUrgencyProbabilities: Record<CallUrgencyLevel, number> = {
    relaxed: 0,
    warm_soon: 0,
    this_week: 0,
    call_today: 0,
    urgent_care: 0,
  };

  if (raw?.probabilities && typeof raw.probabilities === "object") {
    for (const [rawKey, rawVal] of Object.entries(raw.probabilities)) {
      const resolvedLevel = resolveUrgencyKey(rawKey, raw.legend);
      if (resolvedLevel) {
        callUrgencyProbabilities[resolvedLevel] = clampUnit(rawVal);
      }
    }
  }

  const hasExplicitScore =
    typeof raw?.score === "number" && Number.isFinite(raw.score);
  const expectedFromProbs = URGENCY_LEVELS.reduce(
    (acc, level, idx) => acc + idx * callUrgencyProbabilities[level],
    0,
  );
  const callUrgencyScore = hasExplicitScore
    ? Math.min(4, Math.max(0, raw.score as number))
    : Math.min(4, Math.max(0, expectedFromProbs));

  let bestLevel: CallUrgencyLevel | null = null;
  let bestProb = 0;
  for (const level of URGENCY_LEVELS) {
    const prob = callUrgencyProbabilities[level];
    if (prob > bestProb || (prob === bestProb && prob > 0)) {
      bestProb = prob;
      bestLevel = level;
    }
  }

  const roundedIndex = Math.min(4, Math.max(0, Math.round(callUrgencyScore)));
  const callUrgency = bestLevel ?? URGENCY_LEVELS[roundedIndex];

  return {
    callUrgency,
    callUrgencyScore,
    callUrgencyProbabilities,
  };
}

export async function evaluateSubtextPrism(
  opts: EvaluateSubtextPrismOptions,
): Promise<EvaluateSubtextPrismResult> {
  const { data, telemetry } = await measureSarvamStep(
    {
      product: "Sarvam Prism",
      model: SARVAM_MODELS.prism,
      endpoint: SARVAM_ENDPOINTS.decisions,
    },
    async () => {
      const requestBody = {
        model: PRISM_MODEL,
        state: opts.state,
        questions: PRISM_SUBTEXT_QUESTIONS,
      };

      const response = await sarvamFetchJson<SystemOneRawResponse>(
        PRISM_ENDPOINT,
        {
          method: "POST",
          body: requestBody,
        },
      );

      const answers = response.data.answers;
      const { category, categoryProbabilities } = parseCategoryAnswer(
        answers?.category,
      );
      const { callUrgency, callUrgencyScore, callUrgencyProbabilities } =
        parseCallUrgencyAnswer(answers?.call_urgency);

      const unspokenScore = clampUnit(answers?.unspoken_longing?.noul);
      const healthScore = clampUnit(answers?.subtle_health_watch?.noul);

      return {
        data: {
          category,
          categoryProbabilities,
          callUrgency,
          callUrgencyScore,
          callUrgencyProbabilities,
          unspokenLonging: {
            score: unspokenScore,
            triggered: unspokenScore >= PRISM_NOUL_TRIGGER_THRESHOLD,
          },
          subtleHealthWatch: {
            score: healthScore,
            triggered: healthScore >= PRISM_NOUL_TRIGGER_THRESHOLD,
          },
        },
        requestId: response.requestId,
        extraMeta: {
          category,
          callUrgency,
          unspokenLonging: unspokenScore,
          subtleHealthWatch: healthScore,
        },
      };
    },
  );

  const prism: PrismResult = {
    ...data,
    latencyMs: telemetry.latencyMs,
  };

  return {
    prism,
    telemetry,
  };
}
