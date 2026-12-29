import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CourtyardSchema, HeirloomMemorySchema } from "@/types/domain";
import {
  getQuotaStatus,
} from "@/lib/quota/guard";
import {
  getStorage,
  resetStoreSingletonsForTests,
} from "@/lib/store";
import { LocalBlobAdapter } from "@/lib/store/local-blob-adapter";
import { LocalFileStorageAdapter } from "@/lib/store/local-file-adapter";
import { createSeedCourtyard } from "@/lib/store/seed";
import {
  validateArtifactFile,
  validateAudioFile,
} from "@/lib/media/magic-bytes";
import {
  advanceArtifactJob,
  runVoicePipeline,
  startArtifactJob,
  type VoiceStreamEvent,
} from "@/lib/sarvam/pipelines";
import {
  GET as courtyardGet,
  PATCH as courtyardPatch,
} from "@/app/api/courtyards/[code]/route";
import { POST as courtyardResetPost } from "@/app/api/courtyards/[code]/reset/route";
import {
  PATCH as membersPatch,
  POST as membersPost,
} from "@/app/api/courtyards/[code]/members/route";
import { PATCH as sparksPatch } from "@/app/api/courtyards/[code]/members/[memberId]/sparks/route";
import { POST as voiceMemoryPost } from "@/app/api/courtyards/[code]/memories/voice/route";
import { POST as artifactMemoryPost } from "@/app/api/courtyards/[code]/memories/artifact/route";
import { GET as memoryStatusGet } from "@/app/api/courtyards/[code]/memories/[id]/status/route";
import { POST as ttsPost } from "@/app/api/courtyards/[code]/tts/route";
import { POST as translatePost } from "@/app/api/courtyards/[code]/translate/route";
import { POST as promptsPost } from "@/app/api/courtyards/[code]/prompts/route";

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function makePrismJsonResponse(
  category: "story" | "recipe" | "health_care" | "everyday_checkin" = "recipe",
) {
  return new Response(
    JSON.stringify({
      request_id: "req_prism_t5",
      model: "sarvam-prism",
      answers: {
        category: {
          type: "choice",
          choice: category,
          probabilities: {
            story: category === "story" ? 0.82 : 0.06,
            recipe: category === "recipe" ? 0.82 : 0.06,
            health_care: category === "health_care" ? 0.82 : 0.06,
            everyday_checkin: category === "everyday_checkin" ? 0.82 : 0.06,
          },
        },
        call_urgency: {
          type: "score",
          score: 3.1,
          probabilities: {
            relaxed: 0.02,
            warm_soon: 0.08,
            this_week: 0.14,
            call_today: 0.68,
            urgent_care: 0.08,
          },
        },
        unspoken_longing: {
          type: "noul",
          noul: 0.91,
        },
        subtle_health_watch: {
          type: "noul",
          noul: 0.28,
        },
      },
    }),
    {
      status: 200,
      headers: { "Content-Type": "application/json" },
    },
  );
}

function makeLlmJsonResponse(title = "Bua ji's Winter Gajar Halwa Note") {
  return new Response(
    JSON.stringify({
      id: "chatcmpl_t5_01",
      model: "sarvam-105b",
      choices: [
        {
          index: 0,
          finish_reason: "stop",
          message: {
            role: "assistant",
            content: JSON.stringify({
              heirloomTitle: title,
              heirloomTitleNative: "बुआ जी का गाजर का हलवा",
              warmSummary:
                "Ma shared her winter Gajar Halwa tip while softly hinting she would love an unhurried evening call. Check in warmly on her winter routine.",
              extractedHighlights: [
                "Bua ji",
                "Gajar Halwa",
                "Roast khoya separately",
              ],
              updatedCallSparks: [
                "Ask Ma how long she roasted the khoya before adding cardamom.",
                "Ask Ma which weekend evening works for cooking halwa together on video.",
                "Check in warmly on how cold the mornings in Dhanbad have been.",
              ],
              narrationScript:
                "Ma shared Bua ji's winter gajar halwa secret and tucked a gentle wish for an unhurried call tonight.",
            }),
          },
        },
      ],
    }),
    {
      status: 200,
      headers: { "Content-Type": "application/json" },
    },
  );
}

function makeValidWavBuffer(payloadSize = 64): Buffer {
  const buf = Buffer.alloc(12 + payloadSize, 0);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(4 + payloadSize, 4);
  buf.write("WAVE", 8, "ascii");
  return buf;
}

describe("Task 5: Magic Bytes, Voice NDJSON Pipeline, Hobby-Safe Artifact State Machine & Courtyard API Routes", () => {
  let tempDir: string;
  const originalFetch = globalThis.fetch;
  const originalEnv: Record<string, string | undefined> = {};
  const managedEnvKeys = [
    "SARVAM_API_KEY",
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
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "aangan-task5-test-"));
    for (const key of managedEnvKeys) {
      originalEnv[key] = process.env[key];
      delete process.env[key];
    }
    process.env.SARVAM_API_KEY = "test-sarvam-key-task5";
    process.env.DAILY_LIVE_CALL_LIMIT = "20";
    process.env.IP_HOURLY_LIMIT = "10";
    process.env.AANGAN_LOCAL_STORE_PATH = path.join(tempDir, "store.json");
    process.env.AANGAN_LOCAL_BLOB_DIR = path.join(tempDir, "blobs");
    resetStoreSingletonsForTests();
  });

  afterEach(async () => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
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

  describe("src/lib/media/magic-bytes.ts", () => {
    it("accepts JPEG, PNG, and PDF artifacts and strictly rejects .webp, .gif, empty files, >1.5MB images, and >3.5MB PDFs", async () => {
      const realRecipeJpg = await fs.readFile(
        path.join(process.cwd(), "public", "samples", "artifact-recipe-hi.jpg"),
      );
      expect(validateArtifactFile(realRecipeJpg, "artifact-recipe-hi.jpg")).toEqual({
        ok: true,
        mimeType: "image/jpeg",
        ext: "jpg",
      });

      const validPng = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01,
      ]);
      expect(validateArtifactFile(validPng, "scan.png")).toEqual({
        ok: true,
        mimeType: "image/png",
        ext: "png",
      });

      const validPdf = Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n", "ascii");
      expect(validateArtifactFile(validPdf, "clinic.pdf")).toEqual({
        ok: true,
        mimeType: "application/pdf",
        ext: "pdf",
      });

      // WebP (even disguised with a .jpg filename!) MUST be rejected
      const webpBuf = Buffer.alloc(20, 0);
      webpBuf.write("RIFF", 0, "ascii");
      webpBuf.writeUInt32LE(12, 4);
      webpBuf.write("WEBP", 8, "ascii");
      const webpRes = validateArtifactFile(webpBuf, "disguised.jpg");
      expect(webpRes.ok).toBe(false);
      if (!webpRes.ok) {
        expect(webpRes.code).toBe("UNSUPPORTED_FORMAT");
      }

      // GIF89a and GIF87a MUST be rejected
      for (const header of ["GIF89a", "GIF87a"]) {
        const gifBuf = Buffer.from(`${header}0000`, "ascii");
        const gifRes = validateArtifactFile(gifBuf, "anim.gif");
        expect(gifRes.ok).toBe(false);
        if (!gifRes.ok) {
          expect(gifRes.code).toBe("UNSUPPORTED_FORMAT");
        }
      }

      // Empty file
      const emptyRes = validateArtifactFile(Buffer.alloc(0), "empty.jpg");
      expect(emptyRes.ok).toBe(false);
      if (!emptyRes.ok) {
        expect(emptyRes.code).toBe("EMPTY_FILE");
      }

      // Image > 1.5 MB rejected
      const oversizedJpg = Buffer.alloc(Math.floor(1.5 * 1024 * 1024) + 16, 0);
      oversizedJpg[0] = 0xff;
      oversizedJpg[1] = 0xd8;
      oversizedJpg[2] = 0xff;
      const bigImgRes = validateArtifactFile(oversizedJpg, "huge.jpg");
      expect(bigImgRes.ok).toBe(false);
      if (!bigImgRes.ok) {
        expect(bigImgRes.code).toBe("FILE_TOO_LARGE");
      }

      // PDF > 3.5 MB rejected
      const oversizedPdf = Buffer.alloc(Math.floor(3.5 * 1024 * 1024) + 32, 0x20);
      oversizedPdf.write("%PDF-1.5\n", 0, "ascii");
      const bigPdfRes = validateArtifactFile(oversizedPdf, "huge.pdf");
      expect(bigPdfRes.ok).toBe(false);
      if (!bigPdfRes.ok) {
        expect(bigPdfRes.code).toBe("FILE_TOO_LARGE");
      }
    });

    it("validates WAV, WebM, and MP4 audio while rejecting .webp, .gif, and >3.5MB audio", () => {
      expect(validateAudioFile(makeValidWavBuffer(), "audio/wav")).toEqual({
        ok: true,
        mimeType: "audio/wav",
        ext: "wav",
      });

      const webmBuf = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x93, 0x42, 0x82, 0x84]);
      expect(validateAudioFile(webmBuf, "audio/webm")).toEqual({
        ok: true,
        mimeType: "audio/webm",
        ext: "webm",
      });

      const mp4Buf = Buffer.alloc(16, 0);
      mp4Buf.writeUInt32BE(16, 0);
      mp4Buf.write("ftypM4A ", 4, "ascii");
      expect(validateAudioFile(mp4Buf, "audio/mp4")).toEqual({
        ok: true,
        mimeType: "audio/mp4",
        ext: "m4a",
      });

      const webpBuf = Buffer.alloc(16, 0);
      webpBuf.write("RIFF", 0, "ascii");
      webpBuf.write("WEBP", 8, "ascii");
      const badWebp = validateAudioFile(webpBuf);
      expect(badWebp.ok).toBe(false);
      if (!badWebp.ok) {
        expect(badWebp.code).toBe("UNSUPPORTED_FORMAT");
      }

      const hugeWav = makeValidWavBuffer(Math.floor(3.5 * 1024 * 1024));
      const bigAudio = validateAudioFile(hugeWav);
      expect(bigAudio.ok).toBe(false);
      if (!bigAudio.ok) {
        expect(bigAudio.code).toBe("FILE_TOO_LARGE");
      }
    });
  });

  describe("src/lib/sarvam/pipelines.ts — runVoicePipeline", () => {
    it("emits transcript, then prism strictly BEFORE a deferred synthesizeHeirloom resolves, then complete", async () => {
      const storage = new LocalFileStorageAdapter(path.join(tempDir, "voice-store.json"));
      const blob = new LocalBlobAdapter(path.join(tempDir, "voice-blobs"));
      await storage.saveCourtyard(createSeedCourtyard("court001"));

      const llmStarted = createDeferred<void>();
      const llmGate = createDeferred<Response>();

      globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "https://api.sarvam.ai/speech-to-text") {
          return new Response(
            JSON.stringify({
              request_id: "req_stt_01",
              transcript:
                "बेटा Bua ji वाला Gajar Halwa बनाया था, कोई बात नहीं तू काम में व्यस्त होगा।",
              language_code: "hi-IN",
              language_probability: 0.99,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "https://api.sarvam.ai/v2/systemone") {
          return makePrismJsonResponse("recipe");
        }
        if (url === "https://api.sarvam.ai/translate") {
          return new Response(
            JSON.stringify({
              request_id: "req_tr_01",
              translated_text:
                "Beta, I made Bua ji's Gajar Halwa; no worries, you must be busy with work.",
              source_language_code: "hi-IN",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "https://api.sarvam.ai/v2/chat/completions") {
          llmStarted.resolve();
          return llmGate.promise;
        }
        throw new Error(`Unexpected fetch URL: ${url}`);
      }) as typeof fetch;

      const events: VoiceStreamEvent[] = [];
      const pipelinePromise = runVoicePipeline({
        courtyardCode: "court001",
        memberId: "member-ma",
        audioBuffer: makeValidWavBuffer(),
        filename: "ma-note.wav",
        mimeType: "audio/wav",
        source: "parent_ghar",
        storage,
        blob,
        onEvent: (ev) => events.push(ev),
      });

      // Wait until sarvam-105b has been called and is still suspended on llmGate
      await llmStarted.promise;

      expect(events.map((e) => e.event)).toEqual(["transcript", "prism"]);
      if (events[0]?.event === "transcript") {
        expect(events[0].languageCode).toBe("hi-IN");
        expect(events[0].matchedKeyterms).toEqual(
          expect.arrayContaining(["Bua ji", "Gajar Halwa"]),
        );
      }
      if (events[1]?.event === "prism") {
        expect(events[1].prism.unspokenLonging.triggered).toBe(true);
        expect(events[1].prism.callUrgency).toBe("call_today");
      }

      // Now release sarvam-105b
      llmGate.resolve(makeLlmJsonResponse("Bua ji's Winter Halwa Call"));
      const outcome = await pipelinePromise;

      expect(events.map((e) => e.event)).toEqual([
        "transcript",
        "prism",
        "complete",
      ]);
      expect(() => HeirloomMemorySchema.parse(outcome.memory)).not.toThrow();
      expect(outcome.memory.type).toBe("voice_memory");
      expect(outcome.memory.status).toBe("ready");
      expect(outcome.memory.audioUrl).toMatch(/^\/api\/local-blob\//);
      expect(outcome.member.callSparks).toHaveLength(3);
      // parent_ghar does NOT reset kid call driftScore to 0.05
      expect(outcome.member.driftScore).toBeCloseTo(0.88, 2);
    });

    it("resets member driftScore to 0.05, updates lastMeaningfulCallAt, sets type='call_debrief', and translates English debrief to member's preferred language when source === 'kid_debrief'", async () => {
      const storage = new LocalFileStorageAdapter(path.join(tempDir, "debrief-store.json"));
      const blob = new LocalBlobAdapter(path.join(tempDir, "debrief-blobs"));
      const seeded = createSeedCourtyard("court002");
      const oldCallAt = seeded.members.find((m) => m.id === "member-appa")!.lastMeaningfulCallAt;
      await storage.saveCourtyard(seeded);

      const translateTargets: string[] = [];

      globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url === "https://api.sarvam.ai/speech-to-text") {
          return new Response(
            JSON.stringify({
              transcript:
                "Spoke with Appa for 25 minutes about Dr. Deshmukh follow-up and his jasmine plants.",
              language_code: "en-IN",
              language_probability: 0.98,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "https://api.sarvam.ai/v2/systemone") {
          return makePrismJsonResponse("everyday_checkin");
        }
        if (url === "https://api.sarvam.ai/translate") {
          const body = JSON.parse(String(init?.body)) as { target_language_code: string };
          translateTargets.push(body.target_language_code);
          return new Response(
            JSON.stringify({
              translated_text:
                "அப்பாவுடன் டாக்டர் தேஷ்முக் பரிசோதனை மற்றும் மல்லிகை செடி பற்றி 25 நிமிடம் பேசினேன்.",
              source_language_code: "en-IN",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "https://api.sarvam.ai/v2/chat/completions") {
          return makeLlmJsonResponse("25-Minute Saturday Catch-Up With Appa");
        }
        throw new Error(`Unexpected fetch URL: ${url}`);
      }) as typeof fetch;

      const outcome = await runVoicePipeline({
        courtyardCode: "court002",
        memberId: "member-appa",
        audioBuffer: makeValidWavBuffer(),
        filename: "debrief.wav",
        mimeType: "audio/wav",
        source: "kid_debrief",
        storage,
        blob,
      });

      expect(outcome.memory.type).toBe("call_debrief");
      expect(outcome.member.driftScore).toBe(0.05);
      expect(Date.parse(outcome.member.lastMeaningfulCallAt)).toBeGreaterThan(
        Date.parse(oldCallAt),
      );
      expect(translateTargets).toContain("ta-IN");
      expect(outcome.memory.translations["ta-IN"]).toContain("அப்பாவுடன்");
    });
  });

  describe("src/lib/sarvam/pipelines.ts — startArtifactJob & advanceArtifactJob", () => {
    it("transitions extracting -> parsing_fallback (when sparse) -> synthesizing -> ready, and invokes sarvam-105b EXACTLY ONCE under concurrent polls via lock:synth:{id}", async () => {
      const storage = new LocalFileStorageAdapter(path.join(tempDir, "art-store.json"));
      const blob = new LocalBlobAdapter(path.join(tempDir, "art-blobs"));
      await storage.saveCourtyard(createSeedCourtyard("art00001"));

      const recipeJpg = await fs.readFile(
        path.join(process.cwd(), "public", "samples", "artifact-recipe-hi.jpg"),
      );

      let extractStatus: "running" | "completed" = "running";
      let llmCalls = 0;
      const llmGate = createDeferred<Response>();
      const llmEntered = createDeferred<void>();

      globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "https://api.sarvam.ai/doc-ai/v1/job/extract") {
          return new Response(
            JSON.stringify({ job_id: "job_extract_sparse_1", status: "pending" }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "https://api.sarvam.ai/doc-ai/v1/job/job_extract_sparse_1/status") {
          return new Response(
            JSON.stringify({ job_id: "job_extract_sparse_1", status: extractStatus }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "https://api.sarvam.ai/doc-ai/v1/job/job_extract_sparse_1/results") {
          // Sparse Extract result (<40 chars & 0 populated fields) -> triggers Parse fallback
          return new Response(
            JSON.stringify({
              job_id: "job_extract_sparse_1",
              status: "completed",
              result: {},
              annotations: {},
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "https://api.sarvam.ai/doc-ai/v1/job/parse") {
          return new Response(
            JSON.stringify({ job_id: "job_parse_fb_1", status: "pending" }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "https://api.sarvam.ai/doc-ai/v1/job/job_parse_fb_1/status") {
          return new Response(
            JSON.stringify({ job_id: "job_parse_fb_1", status: "completed" }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "https://api.sarvam.ai/doc-ai/v1/job/job_parse_fb_1/results") {
          return new Response(
            JSON.stringify({
              job_id: "job_parse_fb_1",
              status: "completed",
              documents: [
                {
                  pages: [
                    {
                      page_num: 0,
                      blocks: [
                        {
                          block_id: "b1",
                          text: "बुआ जी का गाजर का हलवा — खोया पहले अलग से हल्का भून लें, फिर इलायची डालें।",
                          reading_order: 1,
                          bbox_norm: [0.15, 0.2, 0.85, 0.45],
                        },
                      ],
                    },
                  ],
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "https://api.sarvam.ai/v2/systemone") {
          return makePrismJsonResponse("recipe");
        }
        if (url === "https://api.sarvam.ai/translate") {
          return new Response(
            JSON.stringify({
              translated_text:
                "Bua ji's Gajar ka Halwa — lightly roast khoya separately first, then add cardamom.",
              source_language_code: "hi-IN",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "https://api.sarvam.ai/v2/chat/completions") {
          llmCalls += 1;
          llmEntered.resolve();
          return llmGate.promise;
        }
        throw new Error(`Unexpected fetch URL: ${url}`);
      }) as typeof fetch;

      const started = await startArtifactJob({
        courtyardCode: "art00001",
        memberId: "member-ma",
        fileBuffer: recipeJpg,
        filename: "recipe.jpg",
        mimeType: "image/jpeg",
        artifactKind: "recipe",
        storage,
        blob,
      });

      expect(started.status).toBe("processing");
      expect(started.stage).toBe("extracting");

      // Poll 1: still running -> remains in extracting
      const poll1 = await advanceArtifactJob({
        courtyardCode: "art00001",
        memoryId: started.memoryId,
        storage,
        blob,
      });
      expect(poll1.memory.stage).toBe("extracting");
      expect(poll1.memory.status).toBe("processing");

      // Poll 2: extract completes sparsely -> transitions to parsing_fallback
      extractStatus = "completed";
      const poll2 = await advanceArtifactJob({
        courtyardCode: "art00001",
        memoryId: started.memoryId,
        storage,
        blob,
      });
      expect(poll2.memory.stage).toBe("parsing_fallback");
      expect(poll2.memory.parseFallbackAttempted).toBe(true);
      expect(poll2.memory.parseJobId).toBe("job_parse_fb_1");

      // Poll 3: parse fallback completes -> saves text & annotations and transitions to synthesizing
      const poll3 = await advanceArtifactJob({
        courtyardCode: "art00001",
        memoryId: started.memoryId,
        storage,
        blob,
      });
      expect(poll3.memory.stage).toBe("synthesizing");
      expect(poll3.memory.rawExtractedText).toContain("गाजर का हलवा");
      expect(poll3.memory.annotations).toHaveLength(1);

      // Poll 4a & 4b: TWO concurrent tab polls during synthesizing!
      const poll4aPromise = advanceArtifactJob({
        courtyardCode: "art00001",
        memoryId: started.memoryId,
        storage,
        blob,
      });
      await llmEntered.promise;

      const poll4bResult = await advanceArtifactJob({
        courtyardCode: "art00001",
        memoryId: started.memoryId,
        storage,
        blob,
      });
      // Concurrent caller that could not acquire lock returns current processing state immediately
      expect(poll4bResult.memory.stage).toBe("synthesizing");
      expect(llmCalls).toBe(1);

      llmGate.resolve(makeLlmJsonResponse("Bua ji's Scanned Gajar Halwa"));
      const poll4aResult = await poll4aPromise;

      expect(llmCalls).toBe(1);
      expect(poll4aResult.memory.status).toBe("ready");
      expect(poll4aResult.memory.stage).toBe("ready");
      expect(poll4aResult.memory.title).toBe("Bua ji's Scanned Gajar Halwa");
      expect(poll4aResult.member?.callSparks).toHaveLength(3);

      // Lock was released in finally
      expect(
        await storage.acquireLock(`lock:synth:${started.memoryId}`, 5),
      ).toBe(true);
    });

    it("transitions cleanly to failed when wall-clock exceeds 60_000ms without extracted text", async () => {
      const storage = new LocalFileStorageAdapter(path.join(tempDir, "timeout-store.json"));
      const blob = new LocalBlobAdapter(path.join(tempDir, "timeout-blobs"));
      await storage.saveCourtyard(createSeedCourtyard("arttime1"));

      const recipeJpg = await fs.readFile(
        path.join(process.cwd(), "public", "samples", "artifact-recipe-hi.jpg"),
      );

      globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "https://api.sarvam.ai/doc-ai/v1/job/extract") {
          return new Response(
            JSON.stringify({ job_id: "job_stuck_01", status: "pending" }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "https://api.sarvam.ai/doc-ai/v1/job/job_stuck_01/status") {
          return new Response(
            JSON.stringify({ job_id: "job_stuck_01", status: "running" }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        throw new Error(`Unexpected fetch URL: ${url}`);
      }) as typeof fetch;

      const started = await startArtifactJob({
        courtyardCode: "arttime1",
        memberId: "member-ma",
        fileBuffer: recipeJpg,
        filename: "recipe.jpg",
        mimeType: "image/jpeg",
        artifactKind: "recipe",
        storage,
        blob,
      });

      const startedMs = Date.parse(started.memory.startedAt!);
      const timedOut = await advanceArtifactJob({
        courtyardCode: "arttime1",
        memoryId: started.memoryId,
        nowMs: startedMs + 60_001,
        storage,
        blob,
      });

      expect(timedOut.memory.status).toBe("failed");
      expect(timedOut.memory.stage).toBe("failed");
      expect(timedOut.memory.errorMessage).toBeTruthy();
    });
  });

  describe("Courtyard REST API Routes", () => {
    it("POST /tts and POST /translate return { cached: true } with ZERO quota increment on cache hit, and burn 1 unit only on cache miss", async () => {
      const storage = getStorage();
      await storage.saveCourtyard(createSeedCourtyard("cache001"));

      let ttsApiCalls = 0;
      let translateApiCalls = 0;

      globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "https://api.sarvam.ai/text-to-speech") {
          ttsApiCalls += 1;
          return new Response(
            JSON.stringify({
              request_id: "req_tts_miss",
              audios: [Buffer.from("fake-mp3-bytes").toString("base64")],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "https://api.sarvam.ai/translate") {
          translateApiCalls += 1;
          return new Response(
            JSON.stringify({
              request_id: "req_tr_miss",
              translated_text: "ବୁଆ ଜୀଙ୍କ ଗାଜର ହାଲୱା",
              source_language_code: "hi-IN",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        throw new Error(`Unexpected fetch URL: ${url}`);
      }) as typeof fetch;

      const baseReq = () =>
        new Request("http://localhost:3000/api/courtyards/cache001", {
          headers: { "x-forwarded-for": "198.51.100.42" },
        });

      expect((await getQuotaStatus(baseReq(), storage)).dailyUsed).toBe(0);

      // 1) Translate cache HIT on pre-seeded English translation AND romanizedText -> 0 quota burn!
      const trHitEn = await translatePost(
        new Request("http://localhost:3000/api/courtyards/cache001/translate", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": "198.51.100.42",
          },
          body: JSON.stringify({
            memoryId: "mem-ma-gajar-halwa",
            targetLang: "en-IN",
          }),
        }),
        { params: Promise.resolve({ code: "cache001" }) },
      );
      expect(trHitEn.status).toBe(200);
      const trHitEnJson = (await trHitEn.json()) as { text: string; cached: boolean };
      expect(trHitEnJson.cached).toBe(true);
      expect(trHitEnJson.text).toContain("Gajar Halwa");

      const trHitRoman = await translatePost(
        new Request("http://localhost:3000/api/courtyards/cache001/translate", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": "198.51.100.42",
          },
          body: JSON.stringify({
            memoryId: "mem-ma-gajar-halwa",
            targetLang: "hi-IN",
            outputScript: "roman",
          }),
        }),
        { params: Promise.resolve({ code: "cache001" }) },
      );
      expect(trHitRoman.status).toBe(200);
      expect(((await trHitRoman.json()) as { cached: boolean }).cached).toBe(true);
      expect(translateApiCalls).toBe(0);
      expect((await getQuotaStatus(baseReq(), storage)).dailyUsed).toBe(0);

      // 2) Translate cache MISS for Odia (od-IN) -> burns 1 unit; second call HITS with 0 extra burn!
      const trMissOd = await translatePost(
        new Request("http://localhost:3000/api/courtyards/cache001/translate", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": "198.51.100.42",
          },
          body: JSON.stringify({
            memoryId: "mem-ma-gajar-halwa",
            targetLang: "od-IN",
          }),
        }),
        { params: Promise.resolve({ code: "cache001" }) },
      );
      expect(trMissOd.status).toBe(200);
      const trMissOdJson = (await trMissOd.json()) as { text: string; cached: boolean };
      expect(trMissOdJson.cached).toBe(false);
      expect(trMissOdJson.text).toBe("ବୁଆ ଜୀଙ୍କ ଗାଜର ହାଲୱା");
      expect(translateApiCalls).toBe(1);
      expect((await getQuotaStatus(baseReq(), storage)).dailyUsed).toBe(1);

      const trSecondHitOd = await translatePost(
        new Request("http://localhost:3000/api/courtyards/cache001/translate", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": "198.51.100.42",
          },
          body: JSON.stringify({
            memoryId: "mem-ma-gajar-halwa",
            targetLang: "od-IN",
          }),
        }),
        { params: Promise.resolve({ code: "cache001" }) },
      );
      expect(trSecondHitOd.status).toBe(200);
      expect(((await trSecondHitOd.json()) as { cached: boolean }).cached).toBe(true);
      expect(translateApiCalls).toBe(1);
      expect((await getQuotaStatus(baseReq(), storage)).dailyUsed).toBe(1);

      // 3) TTS cache MISS on mem-appa-clinic-rx -> burns 1 unit; second call HITS storage.getTtsCache with 0 extra burn!
      const ttsMiss = await ttsPost(
        new Request("http://localhost:3000/api/courtyards/cache001/tts", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": "198.51.100.42",
          },
          body: JSON.stringify({
            memoryId: "mem-appa-clinic-rx",
            languageCode: "ta-IN",
          }),
        }),
        { params: Promise.resolve({ code: "cache001" }) },
      );
      expect(ttsMiss.status).toBe(200);
      const ttsMissJson = (await ttsMiss.json()) as { audioUrl: string; cached: boolean };
      expect(ttsMissJson.cached).toBe(false);
      expect(ttsMissJson.audioUrl).toMatch(/^\/api\/local-blob\//);
      expect(ttsApiCalls).toBe(1);
      expect((await getQuotaStatus(baseReq(), storage)).dailyUsed).toBe(2);

      const ttsHit = await ttsPost(
        new Request("http://localhost:3000/api/courtyards/cache001/tts", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": "198.51.100.42",
          },
          body: JSON.stringify({
            memoryId: "mem-appa-clinic-rx",
            languageCode: "ta-IN",
          }),
        }),
        { params: Promise.resolve({ code: "cache001" }) },
      );
      expect(ttsHit.status).toBe(200);
      const ttsHitJson = (await ttsHit.json()) as { audioUrl: string; cached: boolean };
      expect(ttsHitJson.cached).toBe(true);
      expect(ttsHitJson.audioUrl).toBe(ttsMissJson.audioUrl);
      expect(ttsApiCalls).toBe(1);
      expect((await getQuotaStatus(baseReq(), storage)).dailyUsed).toBe(2);
    });

    it("handles courtyard GET/PATCH/reset, members POST/PATCH across 11 languages, sparks PATCH, prompts POST, voice NDJSON POST, and artifact 202/400/status routes", async () => {
      const storage = getStorage();
      await storage.saveCourtyard(createSeedCourtyard("main0001"));
      await storage.saveCourtyard(createSeedCourtyard("other002"));

      // Missing courtyard -> 404
      const missingRes = await courtyardGet(
        new Request("http://localhost:3000/api/courtyards/nope9999"),
        { params: Promise.resolve({ code: "nope9999" }) },
      );
      expect(missingRes.status).toBe(404);

      // Existing courtyard -> 200 { courtyard, quota }
      const getRes = await courtyardGet(
        new Request("http://localhost:3000/api/courtyards/main0001"),
        { params: Promise.resolve({ code: "main0001" }) },
      );
      expect(getRes.status).toBe(200);
      const getJson = (await getRes.json()) as {
        courtyard: { id: string };
        quota: { mode: string };
      };
      expect(getJson.courtyard.id).toBe("main0001");
      expect(getJson.quota.mode).toBe("live");

      // PATCH courtyard settings & sanitized <=50 keyterms
      const sixtyTerms = Array.from({ length: 60 }, (_, i) => `  Term-${i + 1}  `);
      const patchRes = await courtyardPatch(
        new Request("http://localhost:3000/api/courtyards/main0001", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: "Verma Family Courtyard",
            ownerName: "Meera",
            ownerPhone: "+919876543210",
            familyDictionary: ["Term-1", "term-1", ...sixtyTerms],
          }),
        }),
        { params: Promise.resolve({ code: "main0001" }) },
      );
      expect(patchRes.status).toBe(200);
      const patchedCourtyard = ((await patchRes.json()) as { courtyard: unknown }).courtyard;
      const parsedPatched = CourtyardSchema.parse(patchedCourtyard);
      expect(parsedPatched.name).toBe("Verma Family Courtyard");
      expect(parsedPatched.ownerName).toBe("Meera");
      expect(parsedPatched.familyDictionary).toHaveLength(50);

      // POST & PATCH members (including Odia od-IN and collision-free slug generation)
      const addMember1 = await membersPost(
        new Request("http://localhost:3000/api/courtyards/main0001/members", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: "Ma",
            relation: "Maternal Aunt",
            preferredLanguage: "od-IN",
            speakerGender: "Female",
          }),
        }),
        { params: Promise.resolve({ code: "main0001" }) },
      );
      expect(addMember1.status).toBe(201);
      const added1Json = (await addMember1.json()) as {
        member: { id: string; slug: string; preferredLanguage: string };
      };
      expect(added1Json.member.slug).toBe("ma-2");
      expect(added1Json.member.preferredLanguage).toBe("od-IN");

      const editMemberRes = await membersPatch(
        new Request("http://localhost:3000/api/courtyards/main0001/members", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            memberId: added1Json.member.id,
            name: "Mausi Ji",
            preferredLanguage: "gu-IN",
          }),
        }),
        { params: Promise.resolve({ code: "main0001" }) },
      );
      expect(editMemberRes.status).toBe(200);
      expect(
        ((await editMemberRes.json()) as { member: { preferredLanguage: string } }).member
          .preferredLanguage,
      ).toBe("gu-IN");

      // PATCH sparks toggle
      const sparkRes = await sparksPatch(
        new Request(
          "http://localhost:3000/api/courtyards/main0001/members/member-ma/sparks",
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sparkId: "spark-ma-1", discussed: true }),
          },
        ),
        { params: Promise.resolve({ code: "main0001", memberId: "member-ma" }) },
      );
      expect(sparkRes.status).toBe(200);
      expect(
        ((await sparkRes.json()) as { spark: { discussed: boolean } }).spark
          .discussed,
      ).toBe(true);

      // Mock Sarvam upstream for prompts, voice text debrief NDJSON, and artifact upload
      let promptTranslatePayload: Record<string, unknown> | null = null;
      globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url === "https://api.sarvam.ai/translate") {
          promptTranslatePayload = JSON.parse(String(init?.body)) as Record<string, unknown>;
          return new Response(
            JSON.stringify({
              translated_text: "माँ, इस रविवार बचपन की होली की कहानी सुनाओ न।",
              source_language_code: "en-IN",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "https://api.sarvam.ai/text-to-speech") {
          return new Response(
            JSON.stringify({
              audios: [Buffer.from("prompt-mp3").toString("base64")],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "https://api.sarvam.ai/v2/systemone") {
          return makePrismJsonResponse("everyday_checkin");
        }
        if (url === "https://api.sarvam.ai/v2/chat/completions") {
          return makeLlmJsonResponse("Quick Call Debrief Note");
        }
        if (url === "https://api.sarvam.ai/doc-ai/v1/job/extract") {
          return new Response(
            JSON.stringify({ job_id: "job_route_ext_1", status: "pending" }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url === "https://api.sarvam.ai/doc-ai/v1/job/job_route_ext_1/status") {
          return new Response(
            JSON.stringify({ job_id: "job_route_ext_1", status: "running" }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        throw new Error(`Unexpected fetch URL: ${url}`);
      }) as typeof fetch;

      // POST /prompts -> spoken-form-in-native + speakerGender + bulbul MP3
      const promptRes = await promptsPost(
        new Request("http://localhost:3000/api/courtyards/main0001/prompts", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": "198.51.100.55",
          },
          body: JSON.stringify({
            memberId: "member-ma",
            textOriginal: "Ma, tell me your childhood Holi story this Sunday.",
          }),
        }),
        { params: Promise.resolve({ code: "main0001" }) },
      );
      expect(promptRes.status).toBe(200);
      expect(promptTranslatePayload).toMatchObject({
        target_language_code: "hi-IN",
        output_script: "spoken-form-in-native",
        speaker_gender: "Female",
      });
      const promptJson = (await promptRes.json()) as {
        prompt: { audioUrl?: string; textLocalized: string };
      };
      expect(promptJson.prompt.audioUrl).toMatch(/^\/api\/local-blob\//);

      // POST /memories/voice JSON textNote debrief fallback -> streams NDJSON frames
      const voiceRes = await voiceMemoryPost(
        new Request(
          "http://localhost:3000/api/courtyards/main0001/memories/voice",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-forwarded-for": "198.51.100.56",
            },
            body: JSON.stringify({
              memberId: "member-ma",
              textNote: "Talked with Ma about Holi train tickets to Dhanbad.",
              source: "kid_debrief",
            }),
          },
        ),
        { params: Promise.resolve({ code: "main0001" }) },
      );
      expect(voiceRes.status).toBe(200);
      expect(voiceRes.headers.get("content-type")).toContain(
        "application/x-ndjson",
      );
      const rawNdjson = await voiceRes.text();
      const frames = rawNdjson
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line) as VoiceStreamEvent);
      expect(frames.map((f) => f.event)).toEqual([
        "transcript",
        "prism",
        "complete",
      ]);

      // POST /memories/artifact rejects .webp with 400 and accepts sampleId with 202
      const webpBuf = Buffer.alloc(16, 0);
      webpBuf.write("RIFF", 0, "ascii");
      webpBuf.write("WEBP", 8, "ascii");
      const badForm = new FormData();
      badForm.append("memberId", "member-ma");
      badForm.append(
        "file",
        new Blob([webpBuf], { type: "image/webp" }),
        "bad.webp",
      );
      const badArtRes = await artifactMemoryPost(
        new Request(
          "http://localhost:3000/api/courtyards/main0001/memories/artifact",
          {
            method: "POST",
            headers: { "x-forwarded-for": "198.51.100.57" },
            body: badForm,
          },
        ),
        { params: Promise.resolve({ code: "main0001" }) },
      );
      expect(badArtRes.status).toBe(400);

      const goodForm = new FormData();
      goodForm.append("memberId", "member-ma");
      goodForm.append("sampleId", "artifact-recipe-hi");
      goodForm.append("artifactKind", "recipe");
      const goodArtRes = await artifactMemoryPost(
        new Request(
          "http://localhost:3000/api/courtyards/main0001/memories/artifact",
          {
            method: "POST",
            headers: { "x-forwarded-for": "198.51.100.57" },
            body: goodForm,
          },
        ),
        { params: Promise.resolve({ code: "main0001" }) },
      );
      expect(goodArtRes.status).toBe(202);
      const goodArtJson = (await goodArtRes.json()) as {
        memoryId: string;
        stage: string;
      };
      expect(goodArtJson.stage).toBe("extracting");

      // GET /memories/[id]/status
      const statusRes = await memoryStatusGet(
        new Request(
          `http://localhost:3000/api/courtyards/main0001/memories/${goodArtJson.memoryId}/status`,
        ),
        {
          params: Promise.resolve({
            code: "main0001",
            id: goodArtJson.memoryId,
          }),
        },
      );
      expect(statusRes.status).toBe(200);
      expect(
        ((await statusRes.json()) as { memory: { stage: string } }).memory.stage,
      ).toBe("extracting");

      // POST /reset resets ONLY main0001 back to Sharma Family Aangan without affecting other002
      await storage.updateCourtyardAtomic("other002", (c) => ({
        ...c,
        name: "Untouched Neighbor Courtyard",
      }));
      const resetRes = await courtyardResetPost(
        new Request("http://localhost:3000/api/courtyards/main0001/reset", {
          method: "POST",
        }),
        { params: Promise.resolve({ code: "main0001" }) },
      );
      expect(resetRes.status).toBe(200);
      const afterMain = await storage.getCourtyard("main0001");
      const afterOther = await storage.getCourtyard("other002");
      expect(afterMain?.name).toBe("Sharma Family Aangan");
      expect(afterMain?.members).toHaveLength(3);
      expect(afterOther?.name).toBe("Untouched Neighbor Courtyard");
    });
  });
});
