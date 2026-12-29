import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as createPostcardRoute } from "@/app/api/courtyards/[code]/memories/[id]/postcard/route";
import { getStorage, resetStoreSingletonsForTests } from "@/lib/store";
import { createSeedCourtyard } from "@/lib/store/seed";

describe("Living Postcard privacy & snapshot isolation", () => {
  let tmpDir: string;
  const origEnv = { ...process.env };

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "aangan-postcard-"));
    process.env.AANGAN_LOCAL_DATA_DIR = tmpDir;
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    delete process.env.KV_REST_API_URL;
    delete process.env.KV_REST_API_TOKEN;
    delete process.env.VERCEL;
    resetStoreSingletonsForTests();
  });

  afterEach(async () => {
    process.env = { ...origEnv };
    resetStoreSingletonsForTests();
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("creates an isolated 30-day postcard snapshot for recipe memories without leaking courtyardId", async () => {
    const storage = getStorage();
    const seeded = createSeedCourtyard("cy123456");
    await storage.saveCourtyard(seeded);
    const recipeMem = seeded.memories.find(
      (m) => m.structuredData?.kind === "recipe",
    );
    expect(recipeMem).toBeDefined();

    const req = new Request(
      `http://localhost:3000/api/courtyards/cy123456/memories/${recipeMem!.id}/postcard`,
      { method: "POST" },
    );
    const res = await createPostcardRoute(req, {
      params: Promise.resolve({ code: "cy123456", id: recipeMem!.id }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.token).toBeTruthy();
    expect(body.publicUrl).toContain(`/p/${body.token}`);
    expect(body.postcard.courtyardId).toBeUndefined();
    expect(body.postcard.members).toBeUndefined();

    const saved = await storage.getPostcard(body.token);
    expect(saved?.title).toBe(recipeMem!.title);
  });

  it("strictly blocks health_care / prescription memories with HTTP 403 HEALTH_CARD_PRIVATE", async () => {
    const storage = getStorage();
    const seeded = createSeedCourtyard("cy999999");
    await storage.saveCourtyard(seeded);
    const rxMem = seeded.memories.find(
      (m) =>
        m.prismResult?.category === "health_care" ||
        m.structuredData?.kind === "prescription",
    );
    expect(rxMem).toBeDefined();

    const req = new Request(
      `http://localhost:3000/api/courtyards/cy999999/memories/${rxMem!.id}/postcard`,
      { method: "POST" },
    );
    const res = await createPostcardRoute(req, {
      params: Promise.resolve({ code: "cy999999", id: rxMem!.id }),
    });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe("HEALTH_CARD_PRIVATE");
  });
});
