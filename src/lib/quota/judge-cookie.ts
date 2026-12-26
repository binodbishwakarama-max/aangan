import crypto from "node:crypto";

export const JUDGE_COOKIE_NAME = "aangan_judge";
export const COURTYARD_COOKIE_NAME = "aangan_courtyard";

const JUDGE_COOKIE_VERSION = "1";
const JUDGE_HMAC_DOMAIN = "aangan:judge:v1";
const JUDGE_COOKIE_PATTERN = /^1\.[0-9a-f]{64}$/;

function sha256Digest(input: string): Buffer {
  return crypto.createHash("sha256").update(input, "utf8").digest();
}

function constantTimeStringEqual(a: string, b: string): boolean {
  return crypto.timingSafeEqual(sha256Digest(a), sha256Digest(b));
}

export function signJudgeCookie(token: string): string {
  const cleaned = token.trim();
  if (!cleaned) {
    throw new Error("Cannot sign judge cookie with an empty token.");
  }
  const mac = crypto
    .createHmac("sha256", cleaned)
    .update(JUDGE_HMAC_DOMAIN, "utf8")
    .digest("hex");
  return `${JUDGE_COOKIE_VERSION}.${mac}`;
}

export function verifyJudgeToken(
  candidate: string | null | undefined,
  expectedToken: string | undefined,
): boolean {
  const actual = candidate?.trim();
  const expected = expectedToken?.trim();
  if (!actual || !expected) return false;
  return constantTimeStringEqual(actual, expected);
}

export function verifyJudgeCookie(
  cookieVal: string | null | undefined,
  expectedToken: string | undefined,
): boolean {
  const actual = cookieVal?.trim();
  const expected = expectedToken?.trim();
  if (!actual || !expected) return false;
  if (!JUDGE_COOKIE_PATTERN.test(actual)) return false;

  const expectedCookie = signJudgeCookie(expected);
  return constantTimeStringEqual(actual, expectedCookie);
}

export function extractCookieValue(
  cookieHeader: string | null | undefined,
  name: string,
): string | null {
  if (!cookieHeader || !name) return null;
  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const eqIndex = pair.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = pair.slice(0, eqIndex).trim();
    if (key !== name) continue;
    const rawVal = pair.slice(eqIndex + 1).trim();
    if (!rawVal) return null;
    try {
      return decodeURIComponent(rawVal);
    } catch {
      return rawVal;
    }
  }
  return null;
}
