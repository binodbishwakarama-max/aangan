import type { SarvamStepTelemetry } from "@/types/telemetry";
import { SARVAM_BASE_URL } from "@/lib/sarvam/models";

export interface SarvamApiErrorOptions {
  endpoint?: string;
  requestId?: string;
  retryable?: boolean;
  bodyPreview?: string;
  cause?: unknown;
}

export function isRetryableHttpStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

export class SarvamApiError extends Error {
  readonly status: number;
  readonly endpoint: string;
  readonly requestId?: string;
  readonly retryable: boolean;
  readonly bodyPreview?: string;

  constructor(
    status: number,
    message: string,
    options: SarvamApiErrorOptions = {},
  ) {
    super(
      message,
      options.cause !== undefined ? { cause: options.cause } : undefined,
    );
    this.name = "SarvamApiError";
    this.status = status;
    this.endpoint = options.endpoint ?? SARVAM_BASE_URL;
    this.requestId = options.requestId;
    this.retryable = options.retryable ?? isRetryableHttpStatus(status);
    this.bodyPreview = options.bodyPreview;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export interface SarvamStepMeta {
  product: string;
  model: string;
  endpoint: string;
}

export interface MeasuredSarvamStepOutcome<T> {
  data: T;
  requestId?: string;
  fallbackUsed?: boolean;
  extraMeta?: Record<string, unknown>;
}

export async function measureSarvamStep<T>(
  meta: SarvamStepMeta,
  fn: () => Promise<MeasuredSarvamStepOutcome<T>>,
): Promise<{ data: T; telemetry: SarvamStepTelemetry }> {
  const startedAt = performance.now();
  const outcome = await fn();
  const latencyMs = Math.max(0, Math.round(performance.now() - startedAt));

  const telemetry: SarvamStepTelemetry = {
    product: meta.product,
    model: meta.model,
    endpoint: meta.endpoint,
    latencyMs,
    ...(outcome.requestId !== undefined
      ? { requestId: outcome.requestId }
      : {}),
    ...(outcome.fallbackUsed !== undefined
      ? { fallbackUsed: outcome.fallbackUsed }
      : {}),
    ...(outcome.extraMeta !== undefined ? { meta: outcome.extraMeta } : {}),
  };

  return {
    data: outcome.data,
    telemetry,
  };
}
