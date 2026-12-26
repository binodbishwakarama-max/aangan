import { z } from "zod";

export const PrismNoulSignalSchema = z.object({
  score: z.number().min(0).max(1),
  triggered: z.boolean(),
});

export type PrismNoulSignal = z.infer<typeof PrismNoulSignalSchema>;

export const PrismResultSchema = z.object({
  category: z.enum(["story", "recipe", "health_care", "everyday_checkin"]),
  categoryProbabilities: z.record(z.string(), z.number()),
  callUrgency: z.enum([
    "relaxed",
    "warm_soon",
    "this_week",
    "call_today",
    "urgent_care",
  ]),
  callUrgencyScore: z.number().nonnegative(),
  callUrgencyProbabilities: z.record(z.string(), z.number()),
  unspokenLonging: PrismNoulSignalSchema,
  subtleHealthWatch: PrismNoulSignalSchema,
  latencyMs: z.number().nonnegative(),
});

export type PrismResult = z.infer<typeof PrismResultSchema>;

export const SarvamStepTelemetrySchema = z.object({
  product: z.string().min(1),
  model: z.string().min(1),
  endpoint: z.string().min(1),
  latencyMs: z.number().nonnegative(),
  requestId: z.string().optional(),
  fallbackUsed: z.boolean().optional(),
  meta: z.record(z.string(), z.unknown()).optional(),
});

export type SarvamStepTelemetry = z.infer<typeof SarvamStepTelemetrySchema>;

export const SarvamTelemetrySchema = z.object({
  steps: z.array(SarvamStepTelemetrySchema),
  detectedLanguage: z.string().optional(),
  languageProbability: z.number().min(0).max(1).nullable().optional(),
  matchedKeyterms: z.array(z.string()).optional(),
  extractJobId: z.string().optional(),
  extractMode: z.enum(["extract", "parse"]).optional(),
  llmFallbackUsed: z.boolean().optional(),
  totalLatencyMs: z.number().nonnegative().optional(),
});

export type SarvamTelemetry = z.infer<typeof SarvamTelemetrySchema>;

export const QuotaStatusSchema = z.object({
  mode: z.enum(["live", "cached_showcase"]),
  judgeBypassActive: z.boolean(),
  dailyUsed: z.number().nonnegative(),
  dailyLimit: z.number().positive(),
  remaining: z.number().nonnegative(),
});

export type QuotaStatus = z.infer<typeof QuotaStatusSchema>;
