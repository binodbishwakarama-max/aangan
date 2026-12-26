import { getServerEnv } from "@/lib/env";
import { LocalBlobAdapter } from "@/lib/store/local-blob-adapter";
import { LocalFileStorageAdapter } from "@/lib/store/local-file-adapter";
import type { BlobAdapter, StorageAdapter } from "@/lib/store/types";
import { UpstashStorageAdapter } from "@/lib/store/upstash-adapter";
import { VercelBlobAdapter } from "@/lib/store/vercel-blob-adapter";

let storageSingleton: StorageAdapter | null = null;
let blobSingleton: BlobAdapter | null = null;

export function getStorage(): StorageAdapter {
  if (storageSingleton) return storageSingleton;

  const env = getServerEnv();
  if (env.hasRedis && env.redisRestUrl && env.redisRestToken) {
    storageSingleton = new UpstashStorageAdapter(
      env.redisRestUrl,
      env.redisRestToken,
    );
    return storageSingleton;
  }

  if (env.isVercel) {
    throw new Error(
      "Missing Upstash Redis configuration on Vercel: set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN (or Vercel Marketplace KV_REST_API_URL and KV_REST_API_TOKEN). Local file storage is disabled on Vercel.",
    );
  }

  storageSingleton = new LocalFileStorageAdapter();
  return storageSingleton;
}

export function getBlobStorage(): BlobAdapter {
  if (blobSingleton) return blobSingleton;

  const env = getServerEnv();
  if (env.hasBlob && env.blobToken) {
    blobSingleton = new VercelBlobAdapter(env.blobToken);
    return blobSingleton;
  }

  if (env.isVercel) {
    throw new Error(
      "Missing Vercel Blob configuration on Vercel: set BLOB_READ_WRITE_TOKEN. Local blob storage is disabled on Vercel.",
    );
  }

  blobSingleton = new LocalBlobAdapter();
  return blobSingleton;
}

export function resetStoreSingletonsForTests(): void {
  storageSingleton = null;
  blobSingleton = null;
}

export type { BlobAdapter, StorageAdapter } from "@/lib/store/types";
