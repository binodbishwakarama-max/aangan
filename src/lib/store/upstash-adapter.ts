import { Redis } from "@upstash/redis";
import {
  CourtyardSchema,
  LivingPostcardSchema,
  type Courtyard,
  type LivingPostcard,
} from "@/types/domain";
import {
  DEFAULT_COURTYARD_TTL_SECONDS,
  DEFAULT_POSTCARD_TTL_SECONDS,
  DEFAULT_TTS_CACHE_TTL_SECONDS,
  type StorageAdapter,
} from "@/lib/store/types";

const INCR_WITH_TTL_LUA = `
local val = redis.call('INCRBY', KEYS[1], tonumber(ARGV[1]))
if val < 0 then
  redis.call('SET', KEYS[1], 0)
  val = 0
end
if redis.call('TTL', KEYS[1]) < 0 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[2]))
end
return val
`;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function courtyardKey(code: string): string {
  return `aangan:courtyard:${code}`;
}

function lockKey(key: string): string {
  return `aangan:lock:${key}`;
}

function ttsCacheKey(cacheKey: string): string {
  return `aangan:tts:${cacheKey}`;
}

function postcardKey(token: string): string {
  return `aangan:postcard:${token}`;
}

export class UpstashStorageAdapter implements StorageAdapter {
  private client: Redis | null = null;

  constructor(
    private readonly url: string,
    private readonly token: string,
  ) {}

  private getClient(): Redis {
    if (!this.client) {
      this.client = new Redis({
        url: this.url,
        token: this.token,
      });
    }
    return this.client;
  }

  async getCourtyard(code: string): Promise<Courtyard | null> {
    const raw = await this.getClient().get<unknown>(courtyardKey(code));
    if (raw == null) return null;
    const parsedJson = typeof raw === "string" ? JSON.parse(raw) : raw;
    return CourtyardSchema.parse(parsedJson);
  }

  async saveCourtyard(
    courtyard: Courtyard,
    ttlSeconds: number = DEFAULT_COURTYARD_TTL_SECONDS,
  ): Promise<void> {
    const validated = CourtyardSchema.parse(courtyard);
    await this.getClient().set(courtyardKey(validated.id), JSON.stringify(validated), {
      ex: Math.max(1, Math.ceil(ttlSeconds)),
    });
  }

  async updateCourtyardAtomic(
    code: string,
    mutator: (current: Courtyard) => Courtyard,
  ): Promise<Courtyard> {
    const updateLock = `courtyard-write:${code}`;
    const maxAttempts = 40;
    let locked = false;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      locked = await this.acquireLock(updateLock, 10);
      if (locked) break;
      await sleep(25 + Math.floor(Math.random() * 50));
    }

    if (!locked) {
      throw new Error(
        `Timed out acquiring atomic write lock for courtyard "${code}"`,
      );
    }

    try {
      const current = await this.getCourtyard(code);
      if (!current) {
        throw new Error(`Courtyard not found: ${code}`);
      }
      const next = mutator(structuredClone(current));
      const updated = CourtyardSchema.parse({
        ...next,
        id: code,
        updatedAt:
          next.updatedAt && next.updatedAt !== current.updatedAt
            ? next.updatedAt
            : new Date().toISOString(),
      });
      await this.saveCourtyard(updated, DEFAULT_COURTYARD_TTL_SECONDS);
      return updated;
    } finally {
      await this.releaseLock(updateLock);
    }
  }

  async acquireLock(key: string, ttlSeconds: number): Promise<boolean> {
    const result = await this.getClient().set(lockKey(key), "1", {
      nx: true,
      ex: Math.max(1, Math.ceil(ttlSeconds)),
    });
    return result === "OK";
  }

  async releaseLock(key: string): Promise<void> {
    await this.getClient().del(lockKey(key));
  }

  async incrCounterWithTtl(
    key: string,
    incrementBy: number,
    ttlSeconds: number,
  ): Promise<number> {
    const result = await this.getClient().eval<
      [number, number],
      number | string
    >(INCR_WITH_TTL_LUA, [key], [
      Math.trunc(incrementBy),
      Math.max(1, Math.ceil(ttlSeconds)),
    ]);
    const numeric = Number(result);
    return Number.isFinite(numeric) ? numeric : 0;
  }

  async getCounter(key: string): Promise<number> {
    const raw = await this.getClient().get<number | string>(key);
    if (raw == null) return 0;
    const numeric = Number(raw);
    return Number.isFinite(numeric) && numeric > 0 ? numeric : 0;
  }

  async getTtsCache(cacheKey: string): Promise<string | null> {
    const value = await this.getClient().get<string>(ttsCacheKey(cacheKey));
    return typeof value === "string" && value.length > 0 ? value : null;
  }

  async setTtsCache(
    cacheKey: string,
    audioUrl: string,
    ttlSeconds: number = DEFAULT_TTS_CACHE_TTL_SECONDS,
  ): Promise<void> {
    await this.getClient().set(ttsCacheKey(cacheKey), audioUrl, {
      ex: Math.max(1, Math.ceil(ttlSeconds)),
    });
  }

  async savePostcard(
    card: LivingPostcard,
    ttlSeconds: number = DEFAULT_POSTCARD_TTL_SECONDS,
  ): Promise<void> {
    const validated = LivingPostcardSchema.parse(card);
    await this.getClient().set(
      postcardKey(validated.token),
      JSON.stringify(validated),
      {
        ex: Math.max(1, Math.ceil(ttlSeconds)),
      },
    );
  }

  async getPostcard(token: string): Promise<LivingPostcard | null> {
    const raw = await this.getClient().get<unknown>(postcardKey(token));
    if (raw == null) return null;
    const parsedJson = typeof raw === "string" ? JSON.parse(raw) : raw;
    return LivingPostcardSchema.parse(parsedJson);
  }
}
