import crypto from "node:crypto";
import { getServerEnv } from "@/lib/env";
import {
  JUDGE_COOKIE_NAME,
  extractCookieValue,
  verifyJudgeCookie,
} from "@/lib/quota/judge-cookie";
import { getStorage, type StorageAdapter } from "@/lib/store";
import type { QuotaStatus } from "@/types/telemetry";

const IP_HOURLY_TTL_SECONDS = 7_200; // 2 hours
const DAILY_QUOTA_TTL_SECONDS = 172_800; // 48 hours

export type QuotaDecision =
  | {
      allowed: true;
      judgeBypassActive: boolean;
      status: QuotaStatus;
    }
  | {
      allowed: false;
      code: "IP_RATE_LIMITED" | "PUBLIC_QUOTA_EXCEEDED";
      fallbackMode: boolean;
      resetsAtUtc: string;
      status: QuotaStatus;
    };

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function getUtcDateKey(now: Date): string {
  return `${now.getUTCFullYear()}-${pad2(now.getUTCMonth() + 1)}-${pad2(now.getUTCDate())}`;
}

function getUtcHourKey(now: Date): string {
  return `${now.getUTCFullYear()}${pad2(now.getUTCMonth() + 1)}${pad2(now.getUTCDate())}${pad2(now.getUTCHours())}`;
}

function getNextUtcHourIso(now: Date): string {
  const next = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate(),
      now.getUTCHours() + 1,
      0,
      0,
      0,
    ),
  );
  return next.toISOString();
}

function getNextUtcMidnightIso(now: Date): string {
  const next = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + 1,
      0,
      0,
      0,
      0,
    ),
  );
  return next.toISOString();
}

function hashClientIp(req: Request, salt: string): string {
  const forwarded = req.headers.get("x-forwarded-for");
  const firstHop = forwarded?.split(",")[0]?.trim();
  const realIp = req.headers.get("x-real-ip")?.trim();
  const clientIp = firstHop || realIp || "local";

  return crypto
    .createHash("sha256")
    .update(`${salt}:${clientIp}`, "utf8")
    .digest("hex")
    .slice(0, 32);
}

function hasValidJudgeCookie(
  req: Request,
  expectedToken: string | undefined,
): boolean {
  const cookieHeader = req.headers.get("cookie");
  const cookieVal = extractCookieValue(cookieHeader, JUDGE_COOKIE_NAME);
  return verifyJudgeCookie(cookieVal, expectedToken);
}

function buildQuotaStatus(
  dailyUsed: number,
  dailyLimit: number,
  judgeBypassActive: boolean,
): QuotaStatus {
  const safeUsed = Math.max(0, dailyUsed);
  const remaining = Math.max(0, dailyLimit - safeUsed);
  const mode = judgeBypassActive || remaining > 0 ? "live" : "cached_showcase";

  return {
    mode,
    judgeBypassActive,
    dailyUsed: safeUsed,
    dailyLimit,
    remaining,
  };
}

export async function getQuotaStatus(
  req: Request,
  storage?: StorageAdapter,
): Promise<QuotaStatus> {
  const env = getServerEnv();
  const store = storage ?? getStorage();
  const now = new Date();
  const judgeBypassActive = hasValidJudgeCookie(req, env.judgeBypassToken);
  const dailyKey = `quota:daily:${getUtcDateKey(now)}`;
  const dailyUsed = await store.getCounter(dailyKey);

  return buildQuotaStatus(dailyUsed, env.dailyLiveCallLimit, judgeBypassActive);
}

export async function enforceLiveQuota(
  req: Request,
  weight: 1 | 2,
  storage?: StorageAdapter,
): Promise<QuotaDecision> {
  const env = getServerEnv();
  const store = storage ?? getStorage();
  const now = new Date();
  const dailyKey = `quota:daily:${getUtcDateKey(now)}`;

  if (hasValidJudgeCookie(req, env.judgeBypassToken)) {
    const dailyUsed = await store.getCounter(dailyKey);
    return {
      allowed: true,
      judgeBypassActive: true,
      status: buildQuotaStatus(dailyUsed, env.dailyLiveCallLimit, true),
    };
  }

  const salt =
    env.judgeBypassToken ?? env.redisRestToken ?? "aangan-ip-salt-v1";
  const ipHash = hashClientIp(req, salt);
  const ipKey = `quota:ip:${ipHash}:${getUtcHourKey(now)}`;

  const ipAfter = await store.incrCounterWithTtl(
    ipKey,
    weight,
    IP_HOURLY_TTL_SECONDS,
  );
  if (ipAfter > env.ipHourlyLimit) {
    await store.incrCounterWithTtl(ipKey, -weight, IP_HOURLY_TTL_SECONDS);
    const dailyUsed = await store.getCounter(dailyKey);
    return {
      allowed: false,
      code: "IP_RATE_LIMITED",
      fallbackMode: false,
      resetsAtUtc: getNextUtcHourIso(now),
      status: buildQuotaStatus(dailyUsed, env.dailyLiveCallLimit, false),
    };
  }

  const dailyAfter = await store.incrCounterWithTtl(
    dailyKey,
    weight,
    DAILY_QUOTA_TTL_SECONDS,
  );
  if (dailyAfter > env.dailyLiveCallLimit) {
    await store.incrCounterWithTtl(dailyKey, -weight, DAILY_QUOTA_TTL_SECONDS);
    await store.incrCounterWithTtl(ipKey, -weight, IP_HOURLY_TTL_SECONDS);
    const actualDaily = Math.max(0, dailyAfter - weight);
    return {
      allowed: false,
      code: "PUBLIC_QUOTA_EXCEEDED",
      fallbackMode: true,
      resetsAtUtc: getNextUtcMidnightIso(now),
      status: buildQuotaStatus(actualDaily, env.dailyLiveCallLimit, false),
    };
  }

  return {
    allowed: true,
    judgeBypassActive: false,
    status: buildQuotaStatus(dailyAfter, env.dailyLiveCallLimit, false),
  };
}
