import { SarvamAIClient } from "sarvamai";
import { getServerEnv } from "@/lib/env";
import { SARVAM_BASE_URL } from "@/lib/sarvam/models";
import { SarvamApiError, isRetryableHttpStatus } from "@/lib/sarvam/errors";

const DEFAULT_TIMEOUT_MS = 10_000;
const ERROR_PREVIEW_LIMIT = 500;

let cachedSdkClient: SarvamAIClient | null = null;
let cachedSdkKey: string | null = null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function getRequiredSarvamApiKey(): string {
  const apiKey = getServerEnv().sarvamApiKey;
  if (!apiKey) {
    throw new SarvamApiError(
      500,
      "SARVAM_API_KEY is missing in server environment",
      {
        endpoint: SARVAM_BASE_URL,
        retryable: false,
      },
    );
  }
  return apiKey;
}

export function getSarvamSdkClient(): SarvamAIClient {
  const apiKey = getRequiredSarvamApiKey();
  if (cachedSdkClient && cachedSdkKey === apiKey) {
    return cachedSdkClient;
  }
  cachedSdkClient = new SarvamAIClient({
    apiSubscriptionKey: apiKey,
  });
  cachedSdkKey = apiKey;
  return cachedSdkClient;
}

function extractErrorMessage(
  status: number,
  parsed: unknown,
  rawText: string,
): string {
  if (isRecord(parsed)) {
    if (isRecord(parsed.error) && typeof parsed.error.message === "string") {
      return parsed.error.message;
    }
    if (typeof parsed.message === "string" && parsed.message.trim()) {
      return parsed.message;
    }
    if (typeof parsed.detail === "string" && parsed.detail.trim()) {
      return parsed.detail;
    }
    if (parsed.detail !== undefined) {
      return JSON.stringify(parsed.detail).slice(0, 300);
    }
  }
  const trimmed = rawText.trim();
  if (trimmed) {
    return trimmed.slice(0, 240);
  }
  return `Sarvam API request failed with HTTP ${status}`;
}

async function executeSarvamFetch(
  url: string,
  init: RequestInit,
): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (err) {
    if (err instanceof SarvamApiError) {
      throw err;
    }
    const isTimeout =
      err instanceof Error &&
      (err.name === "TimeoutError" || err.name === "AbortError");
    const status = isTimeout ? 504 : 503;
    const message =
      err instanceof Error
        ? `Sarvam network request failed: ${err.message}`
        : "Sarvam network request failed";
    throw new SarvamApiError(status, message, {
      endpoint: url,
      retryable: true,
      cause: err,
    });
  }
}

async function parseSarvamJsonResponse<T>(
  url: string,
  response: Response,
): Promise<{ data: T; requestId?: string }> {
  const rawText = await response.text();
  const headerRequestId =
    response.headers.get("x-request-id")?.trim() ||
    response.headers.get("request-id")?.trim() ||
    undefined;

  let parsed: unknown;
  let parseFailed = false;
  if (rawText.trim().length > 0) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parseFailed = true;
    }
  }

  const bodyRequestId =
    isRecord(parsed) &&
    typeof parsed.request_id === "string" &&
    parsed.request_id.trim()
      ? parsed.request_id.trim()
      : undefined;
  const requestId = bodyRequestId ?? headerRequestId;

  if (!response.ok) {
    const bodyPreview = rawText ? rawText.slice(0, ERROR_PREVIEW_LIMIT) : undefined;
    const message = extractErrorMessage(response.status, parsed, rawText);
    throw new SarvamApiError(response.status, message, {
      endpoint: url,
      requestId,
      retryable: isRetryableHttpStatus(response.status),
      bodyPreview,
    });
  }

  if (parseFailed) {
    throw new SarvamApiError(502, "Sarvam API returned malformed JSON", {
      endpoint: url,
      requestId,
      retryable: true,
      bodyPreview: rawText.slice(0, ERROR_PREVIEW_LIMIT),
    });
  }

  return {
    data: (parsed ?? ({} as unknown)) as T,
    ...(requestId !== undefined ? { requestId } : {}),
  };
}

export async function sarvamFetchJson<T>(
  url: string,
  init: {
    method?: "GET" | "POST";
    body?: unknown;
    headers?: Record<string, string>;
    timeoutMs?: number;
  } = {},
): Promise<{ data: T; requestId?: string }> {
  const apiKey = getRequiredSarvamApiKey();
  const method = init.method ?? (init.body !== undefined ? "POST" : "GET");

  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  let hasContentType = false;

  if (init.headers) {
    for (const [key, value] of Object.entries(init.headers)) {
      const lower = key.toLowerCase();
      if (lower === "authorization" || lower === "api-subscription-key") {
        continue;
      }
      if (lower === "content-type") {
        hasContentType = true;
      }
      headers[key] = value;
    }
  }

  if (init.body !== undefined && !hasContentType) {
    headers["Content-Type"] = "application/json";
  }
  headers["api-subscription-key"] = apiKey;

  const response = await executeSarvamFetch(url, {
    method,
    headers,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(init.timeoutMs ?? DEFAULT_TIMEOUT_MS),
  });

  return parseSarvamJsonResponse<T>(url, response);
}

export async function sarvamFetchForm<T>(
  url: string,
  formData: FormData,
  opts?: {
    headers?: Record<string, string>;
    timeoutMs?: number;
  },
): Promise<{ data: T; requestId?: string }> {
  const apiKey = getRequiredSarvamApiKey();
  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  if (opts?.headers) {
    for (const [key, value] of Object.entries(opts.headers)) {
      const lower = key.toLowerCase();
      // Never set manual multipart Content-Type or Authorization headers
      if (
        lower === "content-type" ||
        lower === "authorization" ||
        lower === "api-subscription-key"
      ) {
        continue;
      }
      headers[key] = value;
    }
  }

  headers["api-subscription-key"] = apiKey;

  const response = await executeSarvamFetch(url, {
    method: "POST",
    headers,
    body: formData,
    signal: AbortSignal.timeout(opts?.timeoutMs ?? DEFAULT_TIMEOUT_MS),
  });

  return parseSarvamJsonResponse<T>(url, response);
}
