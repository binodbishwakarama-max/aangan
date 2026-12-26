import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CourtyardSchema, LivingPostcardSchema } from "@/types/domain";
import { LocalFileStorageAdapter } from "@/lib/store/local-file-adapter";
import { LocalBlobAdapter } from "@/lib/store/local-blob-adapter";
import { createSeedCourtyard } from "@/lib/store/seed";
import {
  getBlobStorage,
  getStorage,
  resetStoreSingletonsForTests,
} from "@/lib/store";
import {
  COURTYARD_COOKIE_NAME,
  JUDGE_COOKIE_NAME,
  extractCookieValue,
  signJudgeCookie,
  verifyJudgeCookie,
  verifyJudgeToken,
} from "@/lib/quota/judge-cookie";
import { enforceLiveQuota, getQuotaStatus } from "@/lib/quota/guard";
import { proxy } from "@/proxy";
import { GET as localBlobGet } from "@/app/api/local-blob/[...path]/route";
import { GET as bootstrapGet } from "@/app/api/session/bootstrap/route";

describe("Storage Adapters, Seed Data, Quota Guard, Judge Bypass & Routes", () => {
  let tempDir: string;
  const originalEnv: Record<string, string | undefined> = {};
  const managedEnvKeys = [
    "VERCEL",
    "UPSTASH_REDIS_REST_URL",
    "UPSTASH_REDIS_REST_TOKEN",
    "KV_REST_API_URL",
    "KV_REST_API_TOKEN",
    "BLOB_READ_WRITE_TOKEN",
    "JUDGE_BYPASS_TOKEN",
    "DAILY_LIVE_CALL_LIMIT",
    "IP_HOURLY_LIMIT",
    "AANGAN_LOCAL_STORE_PATH",
    "AANGAN_LOCAL_BLOB_DIR",
  ];

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "aangan-task2-test-"));
    for (const key of managedEnvKeys) {
      originalEnv[key] = process.env[key];
      delete process.env[key];
    }
    resetStoreSingletonsForTests();
  });

  afterEach(async () => {
    resetStoreSingletonsForTests();
    for (const key of managedEnvKeys) {
      if (originalEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = originalEnv[key];
      }
    }
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  describe("createSeedCourtyard", () => {
    it("creates a schema-valid courtyard with Ma, Appa, Dadi, 3 authentic vault cards, and 10 keyterms", () => {
      const courtyard = createSeedCourtyard("demo1234");
      const parsed = CourtyardSchema.parse(courtyard);

      expect(parsed.id).toBe("demo1234");
      expect(parsed.members.map((m) => m.slug)).toEqual(["ma", "appa", "dadi"]);
      expect(parsed.members.map((m) => m.preferredLanguage)).toEqual([
        "hi-IN",
        "ta-IN",
        "bn-IN",
      ]);

      const [ma, appa, dadi] = parsed.members;
      expect(ma.driftScore).toBeCloseTo(0.88, 2);
      expect(appa.driftScore).toBeCloseTo(0.56, 2);
      expect(dadi.driftScore).toBeCloseTo(0.22, 2);

      for (const member of parsed.members) {
        expect(member.callSparks).toHaveLength(3);
        expect(member.activeStoryPrompt?.textLocalized.length).toBeGreaterThan(
          5,
        );
      }

      expect(parsed.familyDictionary).toEqual([
        "Bua ji",
        "Gajar Halwa",
        "Telma-40",
        "Dhanbad",
        "Dr. Deshmukh",
        "Khoya",
        "Vitamin D3",
        "Elaichi",
        "Shantiniketan",
        "Panchphoran",
      ]);

      expect(parsed.memories).toHaveLength(3);
      const allMediaRefs = parsed.memories.flatMap((m) =>
        [
          m.artifactImageUrl,
          m.audioUrl,
          ...Object.values(m.narrationAudioUrls),
        ].filter(Boolean),
      );
      expect(allMediaRefs).toContain("/samples/artifact-recipe-hi.jpg");
      expect(allMediaRefs).toContain("/samples/artifact-rx-en-hi.jpg");
      expect(allMediaRefs).toContain("/samples/voice-ma-recipe-hi.wav");
      expect(allMediaRefs).toContain("/samples/voice-appa-story-ta.wav");

      for (const mem of parsed.memories) {
        expect(mem.translations["en-IN"]).toBeTruthy();
        expect(mem.romanizedText).toBeTruthy();
        expect(mem.prismResult).toBeDefined();
        expect(mem.sarvamTelemetry?.steps.length).toBeGreaterThanOrEqual(2);
      }

      const artifactCards = parsed.memories.filter(
        (m) => m.type === "artifact_scan",
      );
      expect(artifactCards).toHaveLength(2);
      for (const card of artifactCards) {
        expect(card.annotations?.length).toBeGreaterThanOrEqual(4);
        for (const ann of card.annotations ?? []) {
          expect(ann.bboxNorm).toBeDefined();
        }
      }
    });
  });

  describe("LocalFileStorageAdapter", () => {
    it("round-trips saveCourtyard and getCourtyard", async () => {
      const store = new LocalFileStorageAdapter(
        path.join(tempDir, "store.json"),
      );
      const seeded = createSeedCourtyard("c1234567");

      expect(await store.getCourtyard("c1234567")).toBeNull();
      await store.saveCourtyard(seeded);

      const loaded = await store.getCourtyard("c1234567");
      expect(loaded).not.toBeNull();
      expect(loaded?.id).toBe("c1234567");
      expect(loaded?.members).toHaveLength(3);
      expect(loaded?.memories).toHaveLength(3);
    });

    it("serializes 5 concurrent updateCourtyardAtomic calls without losing any write", async () => {
      const store = new LocalFileStorageAdapter(
        path.join(tempDir, "atomic.json"),
      );
      await store.saveCourtyard(createSeedCourtyard("atomic01"));

      const additions = ["Nani", "Malpua", "Amla", "Banaras", "Kesar"];
      await Promise.all(
        additions.map((term) =>
          store.updateCourtyardAtomic("atomic01", (current) => ({
            ...current,
            familyDictionary: [...current.familyDictionary, term],
          })),
        ),
      );

      const finalCourtyard = await store.getCourtyard("atomic01");
      expect(finalCourtyard).not.toBeNull();
      for (const term of additions) {
        expect(finalCourtyard?.familyDictionary).toContain(term);
      }
      expect(finalCourtyard?.familyDictionary).toHaveLength(10 + 5);
    });

    it("acquires a lock once, rejects while held, and re-acquires after releaseLock", async () => {
      const store = new LocalFileStorageAdapter(
        path.join(tempDir, "locks.json"),
      );

      expect(await store.acquireLock("synth:mem-1", 30)).toBe(true);
      expect(await store.acquireLock("synth:mem-1", 30)).toBe(false);

      await store.releaseLock("synth:mem-1");
      expect(await store.acquireLock("synth:mem-1", 30)).toBe(true);
    });

    it("round-trips savePostcard, getPostcard, TTS cache, and counters", async () => {
      const store = new LocalFileStorageAdapter(
        path.join(tempDir, "misc.json"),
      );

      const card = LivingPostcardSchema.parse({
        token: "pc_test_123",
        createdAt: new Date().toISOString(),
        memberName: "Ma",
        memberRelation: "Mother",
        languageCode: "hi-IN",
        title: "Bua ji's Winter Gajar Halwa",
        titleNative: "बुआ जी का गाजर का हलवा",
        quoteNative:
          "खोया पहले अलग से हल्का भून लें, फिर इलायची डालें — खुशबू हमेशा टिकती है।",
        quoteRomanized:
          "Khoya pehle alag se halka bhoon lein, phir elaichi daalein — khushboo hamesha tikti hai.",
        quoteEnglish:
          "Lightly roast the khoya separately first, then add cardamom — the aroma always lingers.",
        secretTip: "Roast khoya separately before adding cardamom.",
        callSpark: "Ask Ma about Bua ji's winter halwa.",
        artifactImageUrl: "/samples/artifact-recipe-hi.jpg",
        secretTipBboxNorm: [0.175, 0.695, 0.88, 0.85],
        audioUrl: "/samples/voice-ma-recipe-hi.wav",
        audioSource: "original",
        courtyardName: "Sharma Family Aangan",
      });

      expect(await store.getPostcard("pc_test_123")).toBeNull();
      await store.savePostcard(card);
      const loaded = await store.getPostcard("pc_test_123");
      expect(loaded).toEqual(card);

      expect(await store.getTtsCache("k1")).toBeNull();
      await store.setTtsCache("k1", "/api/local-blob/tts/k1.mp3");
      expect(await store.getTtsCache("k1")).toBe("/api/local-blob/tts/k1.mp3");

      expect(await store.getCounter("quota:daily:test")).toBe(0);
      expect(await store.incrCounterWithTtl("quota:daily:test", 2, 60)).toBe(2);
      expect(await store.incrCounterWithTtl("quota:daily:test", 1, 60)).toBe(3);
      expect(await store.getCounter("quota:daily:test")).toBe(3);
    });
  });

  describe("LocalBlobAdapter", () => {
    it("round-trips putMedia and getMediaBytes by URL and pathname", async () => {
      const blobDir = path.join(tempDir, "blobs");
      const blob = new LocalBlobAdapter(blobDir);
      const bytes = Buffer.from("fake-mp3-audio-payload", "utf8");

      const putResult = await blob.putMedia(
        "tts/ma-prompt.mp3",
        bytes,
        "audio/mpeg",
      );
      expect(putResult.pathname).toBe("tts/ma-prompt.mp3");
      expect(putResult.url).toBe("/api/local-blob/tts/ma-prompt.mp3");

      const byUrl = await blob.getMediaBytes(putResult.url);
      expect(byUrl.buffer.equals(bytes)).toBe(true);
      expect(byUrl.contentType).toBe("audio/mpeg");

      const byPath = await blob.getMediaBytes("tts/ma-prompt.mp3");
      expect(byPath.buffer.equals(bytes)).toBe(true);
      expect(byPath.contentType).toBe("audio/mpeg");
    });

    it("blocks path traversal on putMedia and getMediaBytes", async () => {
      const blob = new LocalBlobAdapter(path.join(tempDir, "blobs-sec"));

      await expect(
        blob.putMedia("../outside.txt", Buffer.from("x"), "text/plain"),
      ).rejects.toThrow();
      await expect(
        blob.putMedia("nested/../../escape.txt", Buffer.from("x"), "text/plain"),
      ).rejects.toThrow();
      await expect(
        blob.putMedia("/etc/passwd", Buffer.from("x"), "text/plain"),
      ).rejects.toThrow();
      await expect(
        blob.getMediaBytes("../../package.json"),
      ).rejects.toThrow();
      await expect(
        blob.getMediaBytes("/api/local-blob/../../package.json"),
      ).rejects.toThrow();
    });
  });

  describe("judge-cookie", () => {
    it("signs and verifies valid tokens and cookies while rejecting tampered or empty inputs", () => {
      const secret = "sarvam-judge-secret-2026";
      const cookieVal = signJudgeCookie(secret);

      expect(cookieVal).toMatch(/^1\.[0-9a-f]{64}$/);
      expect(verifyJudgeToken(secret, secret)).toBe(true);
      expect(verifyJudgeToken("wrong-secret", secret)).toBe(false);
      expect(verifyJudgeToken("short", secret)).toBe(false);
      expect(verifyJudgeToken("", secret)).toBe(false);
      expect(verifyJudgeToken(secret, "")).toBe(false);
      expect(verifyJudgeToken(secret, undefined)).toBe(false);

      expect(verifyJudgeCookie(cookieVal, secret)).toBe(true);
      expect(verifyJudgeCookie(`${cookieVal}0`, secret)).toBe(false);
      expect(
        verifyJudgeCookie(
          `1.${"a".repeat(64)}`,
          secret,
        ),
      ).toBe(false);
      expect(verifyJudgeCookie(cookieVal, "different-secret")).toBe(false);
      expect(verifyJudgeCookie(cookieVal, "")).toBe(false);
      expect(verifyJudgeCookie(null, secret)).toBe(false);

      const header = `foo=bar; ${JUDGE_COOKIE_NAME}=${cookieVal}; theme=warm`;
      expect(extractCookieValue(header, JUDGE_COOKIE_NAME)).toBe(cookieVal);
      expect(extractCookieValue(header, "missing")).toBeNull();
    });
  });

  describe("enforceLiveQuota & getQuotaStatus", () => {
    it("enforces weighted IP hourly limit and daily public quota, and bypasses both for valid judge cookie", async () => {
      process.env.IP_HOURLY_LIMIT = "3";
      process.env.DAILY_LIVE_CALL_LIMIT = "5";
      process.env.JUDGE_BYPASS_TOKEN = "judge-secret-token";

      const store = new LocalFileStorageAdapter(
        path.join(tempDir, "quota.json"),
      );

      const makeReq = (ip: string, cookie?: string) =>
        new Request("https://aangan.example.com/api/test", {
          headers: {
            "x-forwarded-for": ip,
            ...(cookie ? { cookie } : {}),
          },
        });

      // IP 1 uses weight 2 -> allowed (daily 2/5, ip1 2/3)
      const r1 = await enforceLiveQuota(makeReq("203.0.113.10"), 2, store);
      expect(r1.allowed).toBe(true);
      if (r1.allowed) {
        expect(r1.judgeBypassActive).toBe(false);
        expect(r1.status.dailyUsed).toBe(2);
        expect(r1.status.remaining).toBe(3);
      }

      // IP 1 uses weight 1 -> allowed (daily 3/5, ip1 3/3)
      const r2 = await enforceLiveQuota(makeReq("203.0.113.10"), 1, store);
      expect(r2.allowed).toBe(true);
      if (r2.allowed) {
        expect(r2.status.dailyUsed).toBe(3);
      }

      // IP 1 tries weight 1 again -> IP_RATE_LIMITED (daily stays 3/5!)
      const r3 = await enforceLiveQuota(makeReq("203.0.113.10"), 1, store);
      expect(r3.allowed).toBe(false);
      if (!r3.allowed) {
        expect(r3.code).toBe("IP_RATE_LIMITED");
        expect(r3.fallbackMode).toBe(false);
        expect(r3.status.dailyUsed).toBe(3);
      }

      // IP 2 uses weight 2 -> allowed (daily 5/5)
      const r4 = await enforceLiveQuota(makeReq("203.0.113.20"), 2, store);
      expect(r4.allowed).toBe(true);
      if (r4.allowed) {
        expect(r4.status.dailyUsed).toBe(5);
        expect(r4.status.remaining).toBe(0);
      }

      // IP 3 tries weight 1 -> PUBLIC_QUOTA_EXCEEDED with fallbackMode: true
      const r5 = await enforceLiveQuota(makeReq("203.0.113.30"), 1, store);
      expect(r5.allowed).toBe(false);
      if (!r5.allowed) {
        expect(r5.code).toBe("PUBLIC_QUOTA_EXCEEDED");
        expect(r5.fallbackMode).toBe(true);
        expect(r5.status.mode).toBe("cached_showcase");
      }

      const publicStatus = await getQuotaStatus(
        makeReq("203.0.113.30"),
        store,
      );
      expect(publicStatus.mode).toBe("cached_showcase");
      expect(publicStatus.judgeBypassActive).toBe(false);

      // Valid judge cookie on IP 1 (which hit IP cap) AND when daily cap is exhausted -> ALLOWED!
      const judgeCookie = `${JUDGE_COOKIE_NAME}=${signJudgeCookie("judge-secret-token")}`;
      const judgeDecision = await enforceLiveQuota(
        makeReq("203.0.113.10", judgeCookie),
        2,
        store,
      );
      expect(judgeDecision.allowed).toBe(true);
      if (judgeDecision.allowed) {
        expect(judgeDecision.judgeBypassActive).toBe(true);
        expect(judgeDecision.status.mode).toBe("live");
        expect(judgeDecision.status.dailyUsed).toBe(5); // did not increment
      }
    });
  });

  describe("store/index fail-loud Vercel guards", () => {
    it("throws explicit config errors when VERCEL=1 and Redis or Blob env vars are missing", () => {
      process.env.VERCEL = "1";

      expect(() => getStorage()).toThrow(/Redis|UPSTASH_REDIS_REST_URL|KV_REST_API_URL/i);
      expect(() => getBlobStorage()).toThrow(/Blob|BLOB_READ_WRITE_TOKEN/i);
    });

    it("accepts Vercel Marketplace KV_REST_API_* env vars on Vercel", () => {
      process.env.VERCEL = "1";
      process.env.KV_REST_API_URL = "https://example-redis.upstash.io";
      process.env.KV_REST_API_TOKEN = "example-token";
      process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_example";

      expect(() => getStorage()).not.toThrow();
      expect(() => getBlobStorage()).not.toThrow();
    });
  });

  describe("src/proxy.ts judge bypass interception", () => {
    it("returns 302 with ?judge= scrubbed and HttpOnly aangan_judge cookie when token is valid", () => {
      process.env.JUDGE_BYPASS_TOKEN = "top-secret-judge-pass";

      const req = new NextRequest(
        "https://aangan.vercel.app/c/demo1234?judge=top-secret-judge-pass&tab=vault",
      );
      const res = proxy(req);

      expect(res.status).toBe(302);
      expect(res.headers.get("location")).toBe(
        "https://aangan.vercel.app/c/demo1234?tab=vault",
      );

      const setCookie = res.headers.get("set-cookie") ?? "";
      expect(setCookie).toContain(`${JUDGE_COOKIE_NAME}=1.`);
      expect(setCookie.toLowerCase()).toContain("httponly");

      const cookieValue = setCookie.split(";")[0]?.split("=")[1];
      expect(
        verifyJudgeCookie(cookieValue, "top-secret-judge-pass"),
      ).toBe(true);
    });

    it("passes through without setting judge cookie when token is invalid", () => {
      process.env.JUDGE_BYPASS_TOKEN = "top-secret-judge-pass";

      const req = new NextRequest(
        "https://aangan.vercel.app/c/demo1234?judge=wrong-guess",
      );
      const res = proxy(req);

      expect(res.status).toBe(200);
      expect(res.headers.get("location")).toBeNull();
      expect(res.headers.get("set-cookie")).toBeNull();
    });
  });

  describe("API routes: local-blob and session/bootstrap", () => {
    it("local-blob returns 404 immediately when VERCEL=1", async () => {
      process.env.VERCEL = "1";

      const req = new Request("https://aangan.vercel.app/api/local-blob/a.mp3");
      const res = await localBlobGet(req, {
        params: Promise.resolve({ path: ["a.mp3"] }),
      });

      expect(res.status).toBe(404);
    });

    it("local-blob serves stored local media and blocks traversal when not on Vercel", async () => {
      const blobDir = path.join(tempDir, "route-blobs");
      process.env.AANGAN_LOCAL_BLOB_DIR = blobDir;

      const adapter = new LocalBlobAdapter(blobDir);
      await adapter.putMedia(
        "voice/clip.wav",
        Buffer.from("RIFF-wav-bytes"),
        "audio/wav",
      );

      const okRes = await localBlobGet(
        new Request("http://localhost:3000/api/local-blob/voice/clip.wav"),
        { params: Promise.resolve({ path: ["voice", "clip.wav"] }) },
      );
      expect(okRes.status).toBe(200);
      expect(okRes.headers.get("content-type")).toBe("audio/wav");
      expect(okRes.headers.get("accept-ranges")).toBe("bytes");
      expect(Buffer.from(await okRes.arrayBuffer()).toString()).toBe(
        "RIFF-wav-bytes",
      );

      const badRes = await localBlobGet(
        new Request("http://localhost:3000/api/local-blob/../secret.txt"),
        { params: Promise.resolve({ path: ["..", "secret.txt"] }) },
      );
      expect(badRes.status).toBe(400);

      const metaRes = await localBlobGet(
        new Request(
          "http://localhost:3000/api/local-blob/voice/clip.wav.meta.json",
        ),
        { params: Promise.resolve({ path: ["voice", "clip.wav.meta.json"] }) },
      );
      expect(metaRes.status).toBe(404);

      const missingRes = await localBlobGet(
        new Request("http://localhost:3000/api/local-blob/voice/nope.wav"),
        { params: Promise.resolve({ path: ["voice", "nope.wav"] }) },
      );
      expect(missingRes.status).toBe(404);
    });

    it("session/bootstrap creates an 8-char seeded courtyard, sets HttpOnly cookie, and 307-redirects", async () => {
      process.env.AANGAN_LOCAL_STORE_PATH = path.join(
        tempDir,
        "bootstrap-store.json",
      );
      resetStoreSingletonsForTests();

      const req = new NextRequest(
        "http://localhost:3000/api/session/bootstrap",
      );
      const res = await bootstrapGet(req);

      expect(res.status).toBe(307);
      const location = res.headers.get("location") ?? "";
      const match = location.match(/\/c\/([A-Za-z0-9_-]{8})$/);
      expect(match).not.toBeNull();
      const code = match![1];

      const setCookie = res.headers.get("set-cookie") ?? "";
      expect(setCookie).toContain(`${COURTYARD_COOKIE_NAME}=${code}`);
      expect(setCookie.toLowerCase()).toContain("httponly");

      const persisted = await getStorage().getCourtyard(code);
      expect(persisted).not.toBeNull();
      expect(persisted?.id).toBe(code);
      expect(persisted?.members).toHaveLength(3);
    });
  });
});
