import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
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

interface ExpiringEntry<T> {
  value: T;
  expiresAt: number;
}

interface LocalStoreSnapshot {
  courtyards: Record<string, ExpiringEntry<Courtyard>>;
  locks: Record<string, { expiresAt: number }>;
  counters: Record<string, ExpiringEntry<number>>;
  ttsCache: Record<string, ExpiringEntry<string>>;
  postcards: Record<string, ExpiringEntry<LivingPostcard>>;
}

const FILE_QUEUES = new Map<string, Promise<unknown>>();

function emptySnapshot(): LocalStoreSnapshot {
  return {
    courtyards: {},
    locks: {},
    counters: {},
    ttsCache: {},
    postcards: {},
  };
}

function pruneExpired(snapshot: LocalStoreSnapshot, now: number): void {
  for (const [k, v] of Object.entries(snapshot.courtyards)) {
    if (v.expiresAt <= now) delete snapshot.courtyards[k];
  }
  for (const [k, v] of Object.entries(snapshot.locks)) {
    if (v.expiresAt <= now) delete snapshot.locks[k];
  }
  for (const [k, v] of Object.entries(snapshot.counters)) {
    if (v.expiresAt <= now) delete snapshot.counters[k];
  }
  for (const [k, v] of Object.entries(snapshot.ttsCache)) {
    if (v.expiresAt <= now) delete snapshot.ttsCache[k];
  }
  for (const [k, v] of Object.entries(snapshot.postcards)) {
    if (v.expiresAt <= now) delete snapshot.postcards[k];
  }
}

export class LocalFileStorageAdapter implements StorageAdapter {
  private readonly filePath: string;

  constructor(filePath?: string) {
    const resolved =
      filePath ??
      process.env.AANGAN_LOCAL_STORE_PATH ??
      path.join(process.cwd(), ".data", "aangan-store.json");
    this.filePath = path.resolve(/*turbopackIgnore: true*/ resolved);
  }

  private runSerialized<T>(fn: () => Promise<T>): Promise<T> {
    const prior = FILE_QUEUES.get(this.filePath) ?? Promise.resolve();
    const next = prior.catch(() => undefined).then(fn);
    const settled = next.then(
      () => undefined,
      () => undefined,
    );
    FILE_QUEUES.set(this.filePath, settled);
    return next;
  }

  private async readSnapshot(): Promise<LocalStoreSnapshot> {
    try {
      const content = await fs.readFile(this.filePath, "utf8");
      const parsed = JSON.parse(content) as Partial<LocalStoreSnapshot>;
      const snapshot: LocalStoreSnapshot = {
        courtyards: parsed.courtyards ?? {},
        locks: parsed.locks ?? {},
        counters: parsed.counters ?? {},
        ttsCache: parsed.ttsCache ?? {},
        postcards: parsed.postcards ?? {},
      };
      pruneExpired(snapshot, Date.now());
      return snapshot;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === "ENOENT") {
        return emptySnapshot();
      }
      throw error;
    }
  }

  private async writeSnapshot(snapshot: LocalStoreSnapshot): Promise<void> {
    pruneExpired(snapshot, Date.now());
    const dir = path.dirname(this.filePath);
    await fs.mkdir(dir, { recursive: true });
    const tmpPath = `${this.filePath}.${process.pid}.${crypto.randomBytes(6).toString("hex")}.tmp`;
    await fs.writeFile(tmpPath, JSON.stringify(snapshot, null, 2), "utf8");
    await fs.rename(tmpPath, this.filePath);
  }

  async getCourtyard(code: string): Promise<Courtyard | null> {
    return this.runSerialized(async () => {
      const snapshot = await this.readSnapshot();
      const entry = snapshot.courtyards[code];
      if (!entry || entry.expiresAt <= Date.now()) return null;
      return CourtyardSchema.parse(structuredClone(entry.value));
    });
  }

  async saveCourtyard(
    courtyard: Courtyard,
    ttlSeconds: number = DEFAULT_COURTYARD_TTL_SECONDS,
  ): Promise<void> {
    const validated = CourtyardSchema.parse(courtyard);
    await this.runSerialized(async () => {
      const snapshot = await this.readSnapshot();
      snapshot.courtyards[validated.id] = {
        value: structuredClone(validated),
        expiresAt: Date.now() + Math.max(1, ttlSeconds) * 1000,
      };
      await this.writeSnapshot(snapshot);
    });
  }

  async updateCourtyardAtomic(
    code: string,
    mutator: (current: Courtyard) => Courtyard,
  ): Promise<Courtyard> {
    return this.runSerialized(async () => {
      const snapshot = await this.readSnapshot();
      const entry = snapshot.courtyards[code];
      if (!entry || entry.expiresAt <= Date.now()) {
        throw new Error(`Courtyard not found: ${code}`);
      }
      const current = CourtyardSchema.parse(structuredClone(entry.value));
      const mutated = mutator(structuredClone(current));
      const updated = CourtyardSchema.parse({
        ...mutated,
        id: code,
        updatedAt:
          mutated.updatedAt && mutated.updatedAt !== current.updatedAt
            ? mutated.updatedAt
            : new Date().toISOString(),
      });
      snapshot.courtyards[code] = {
        value: structuredClone(updated),
        expiresAt: Date.now() + DEFAULT_COURTYARD_TTL_SECONDS * 1000,
      };
      await this.writeSnapshot(snapshot);
      return updated;
    });
  }

  async acquireLock(key: string, ttlSeconds: number): Promise<boolean> {
    return this.runSerialized(async () => {
      const now = Date.now();
      const snapshot = await this.readSnapshot();
      const existing = snapshot.locks[key];
      if (existing && existing.expiresAt > now) {
        return false;
      }
      snapshot.locks[key] = {
        expiresAt: now + Math.max(1, ttlSeconds) * 1000,
      };
      await this.writeSnapshot(snapshot);
      return true;
    });
  }

  async releaseLock(key: string): Promise<void> {
    await this.runSerialized(async () => {
      const snapshot = await this.readSnapshot();
      if (key in snapshot.locks) {
        delete snapshot.locks[key];
        await this.writeSnapshot(snapshot);
      }
    });
  }

  async incrCounterWithTtl(
    key: string,
    incrementBy: number,
    ttlSeconds: number,
  ): Promise<number> {
    return this.runSerialized(async () => {
      const now = Date.now();
      const snapshot = await this.readSnapshot();
      const existing = snapshot.counters[key];
      const delta = Math.trunc(incrementBy);

      let nextValue: number;
      let expiresAt: number;
      if (!existing || existing.expiresAt <= now) {
        nextValue = Math.max(0, delta);
        expiresAt = now + Math.max(1, ttlSeconds) * 1000;
      } else {
        nextValue = Math.max(0, existing.value + delta);
        expiresAt = existing.expiresAt;
      }

      snapshot.counters[key] = { value: nextValue, expiresAt };
      await this.writeSnapshot(snapshot);
      return nextValue;
    });
  }

  async getCounter(key: string): Promise<number> {
    return this.runSerialized(async () => {
      const snapshot = await this.readSnapshot();
      const entry = snapshot.counters[key];
      if (!entry || entry.expiresAt <= Date.now()) return 0;
      return Math.max(0, entry.value);
    });
  }

  async getTtsCache(cacheKey: string): Promise<string | null> {
    return this.runSerialized(async () => {
      const snapshot = await this.readSnapshot();
      const entry = snapshot.ttsCache[cacheKey];
      if (!entry || entry.expiresAt <= Date.now()) return null;
      return entry.value;
    });
  }

  async setTtsCache(
    cacheKey: string,
    audioUrl: string,
    ttlSeconds: number = DEFAULT_TTS_CACHE_TTL_SECONDS,
  ): Promise<void> {
    await this.runSerialized(async () => {
      const snapshot = await this.readSnapshot();
      snapshot.ttsCache[cacheKey] = {
        value: audioUrl,
        expiresAt: Date.now() + Math.max(1, ttlSeconds) * 1000,
      };
      await this.writeSnapshot(snapshot);
    });
  }

  async savePostcard(
    card: LivingPostcard,
    ttlSeconds: number = DEFAULT_POSTCARD_TTL_SECONDS,
  ): Promise<void> {
    const validated = LivingPostcardSchema.parse(card);
    await this.runSerialized(async () => {
      const snapshot = await this.readSnapshot();
      snapshot.postcards[validated.token] = {
        value: structuredClone(validated),
        expiresAt: Date.now() + Math.max(1, ttlSeconds) * 1000,
      };
      await this.writeSnapshot(snapshot);
    });
  }

  async getPostcard(token: string): Promise<LivingPostcard | null> {
    return this.runSerialized(async () => {
      const snapshot = await this.readSnapshot();
      const entry = snapshot.postcards[token];
      if (!entry || entry.expiresAt <= Date.now()) return null;
      return LivingPostcardSchema.parse(structuredClone(entry.value));
    });
  }
}
