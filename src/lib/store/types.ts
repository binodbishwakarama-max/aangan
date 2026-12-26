import type { Courtyard, LivingPostcard } from "@/types/domain";

export const DEFAULT_COURTYARD_TTL_SECONDS = 604_800; // 7 days
export const DEFAULT_TTS_CACHE_TTL_SECONDS = 604_800; // 7 days
export const DEFAULT_POSTCARD_TTL_SECONDS = 2_592_000; // 30 days

export interface StorageAdapter {
  getCourtyard(code: string): Promise<Courtyard | null>;
  saveCourtyard(courtyard: Courtyard, ttlSeconds?: number): Promise<void>;
  updateCourtyardAtomic(
    code: string,
    mutator: (current: Courtyard) => Courtyard,
  ): Promise<Courtyard>;
  acquireLock(key: string, ttlSeconds: number): Promise<boolean>;
  releaseLock(key: string): Promise<void>;
  incrCounterWithTtl(
    key: string,
    incrementBy: number,
    ttlSeconds: number,
  ): Promise<number>;
  getCounter(key: string): Promise<number>;
  getTtsCache(cacheKey: string): Promise<string | null>;
  setTtsCache(
    cacheKey: string,
    audioUrl: string,
    ttlSeconds?: number,
  ): Promise<void>;
  savePostcard(card: LivingPostcard, ttlSeconds?: number): Promise<void>;
  getPostcard(token: string): Promise<LivingPostcard | null>;
}

export interface BlobAdapter {
  putMedia(
    pathname: string,
    data: Buffer | Uint8Array,
    contentType: string,
  ): Promise<{ url: string; pathname: string }>;
  getMediaBytes(
    urlOrPathname: string,
  ): Promise<{ buffer: Buffer; contentType: string }>;
}
