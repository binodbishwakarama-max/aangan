export type SarvamReasoningEffortSetting = "none" | "low" | "medium" | "high";

export interface ServerEnv {
  sarvamApiKey: string | undefined;
  redisRestUrl: string | undefined;
  redisRestToken: string | undefined;
  blobToken: string | undefined;
  judgeBypassToken: string | undefined;
  dailyLiveCallLimit: number;
  ipHourlyLimit: number;
  sarvamReasoningEffort: SarvamReasoningEffortSetting;
  isVercel: boolean;
  hasRedis: boolean;
  hasBlob: boolean;
}

const VALID_REASONING_EFFORTS = new Set<SarvamReasoningEffortSetting>([
  "none",
  "low",
  "medium",
  "high",
]);

function nonEmpty(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const cleaned = nonEmpty(raw);
  if (!cleaned) return fallback;
  const parsed = Number.parseInt(cleaned, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function parseReasoningEffort(
  raw: string | undefined,
): SarvamReasoningEffortSetting {
  const cleaned = nonEmpty(raw)?.toLowerCase() as
    | SarvamReasoningEffortSetting
    | undefined;
  if (cleaned && VALID_REASONING_EFFORTS.has(cleaned)) {
    return cleaned;
  }
  return "none";
}

/**
 * Lazy server-side environment loader.
 * Never throws at module import time or when optional local dev credentials are unset.
 */
export function getServerEnv(
  rawEnv: NodeJS.ProcessEnv = process.env,
): ServerEnv {
  const redisRestUrl =
    nonEmpty(rawEnv.UPSTASH_REDIS_REST_URL) ?? nonEmpty(rawEnv.KV_REST_API_URL);
  const redisRestToken =
    nonEmpty(rawEnv.UPSTASH_REDIS_REST_TOKEN) ??
    nonEmpty(rawEnv.KV_REST_API_TOKEN);
  const blobToken = nonEmpty(rawEnv.BLOB_READ_WRITE_TOKEN);
  const sarvamApiKey = nonEmpty(rawEnv.SARVAM_API_KEY);
  const judgeBypassToken = nonEmpty(rawEnv.JUDGE_BYPASS_TOKEN);

  return {
    sarvamApiKey,
    redisRestUrl,
    redisRestToken,
    blobToken,
    judgeBypassToken,
    dailyLiveCallLimit: parsePositiveInt(rawEnv.DAILY_LIVE_CALL_LIMIT, 12),
    ipHourlyLimit: parsePositiveInt(rawEnv.IP_HOURLY_LIMIT, 3),
    sarvamReasoningEffort: parseReasoningEffort(
      rawEnv.SARVAM_REASONING_EFFORT,
    ),
    isVercel: rawEnv.VERCEL === "1",
    hasRedis: Boolean(redisRestUrl && redisRestToken),
    hasBlob: Boolean(blobToken),
  };
}
