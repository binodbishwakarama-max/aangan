# Aangan (आँगन) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. **Do NOT execute until Dec 25 kickoff so every commit builds the 5-day hackathon streak cleanly.**

**Goal:** Build and ship **Aangan (आँगन)** — a multilingual, voice-first Indian Family Call Companion & Living Heirloom Bridge powered by all 6 Sarvam AI capabilities (`saaras:v4`, `sarvam-prism`, `sarvam-105b`, `mayura:v1`, `bulbul:v4-flash`, and `Sarvam Extract` / `Sarvam Parse`) to win Track 06 (*Call Family More*) of the Sarvam AI Year-End Hackathon.

**Architecture:** Next.js App Router (Node.js runtime on Fluid Compute) + TypeScript deployed on Vercel Hobby, backed by Upstash Redis (`@upstash/redis`) and Vercel Blob (`@vercel/blob`) with symmetric zero-config local JSON/file fallback. Each visitor receives an auto-isolated 8-character courtyard (`/c/[code]`) with an elder-accessible zero-login parent screen (`/c/[code]/ghar/[memberSlug]`) localized across 11 languages, progressive NDJSON streaming for ~48ms System-1 `sarvam-prism` Subtext Pulses ahead of `sarvam-105b`, Hobby-safe single-step async polling for `Sarvam Extract` + interactive `bbox_norm` Living Ink overlays, and opt-in Living Postcards (`/p/[postcardToken]`) with scannable voice QR codes.

**Tech Stack:** Next.js 15/16 (App Router, React 19, TypeScript), Tailwind CSS v4, `sarvamai` SDK + typed REST fetchers, `@upstash/redis`, `@vercel/blob`, `zod`, `nanoid`, `qrcode`, `html-to-image`, `lucide-react`, Vitest (unit/integration), Playwright (E2E/mobile QA).

**Spec:** [docs/superpowers/specs/2026-12-23-aangan-design.md](file:///Users/binod/survamaihackthon/docs/superpowers/specs/2026-12-23-aangan-design.md)  
**Operational Playbook:** [docs/superpowers/specs/2026-12-23-aangan-win-playbook.md](file:///Users/binod/survamaihackthon/docs/superpowers/specs/2026-12-23-aangan-win-playbook.md)

## Global Constraints

- Default Node.js runtime on Vercel Hobby Fluid Compute — never `export const runtime = "edge"`; every serverless route finishes in `<= 8–10s`; request payloads stay strictly `< 4.5 MB` (images compressed client-side `<= 1.2 MB` JPEG, PDFs `<= 3.5 MB`, audio `<= 29.5s` 16kHz mono PCM `.wav` ~944 KB).
- Universal Sarvam auth header `api-subscription-key` on server routes only — never expose `SARVAM_API_KEY` or `JUDGE_BYPASS_TOKEN` to the client or commit secrets to git.
- All 6 Sarvam product modules live cleanly under `src/lib/sarvam/` with explicit literal endpoints and model IDs (`saaras:v4`, `sarvam-prism`, `sarvam-105b`, `mayura:v1`, `bulbul:v4-flash`, `sarvam-vision-v1`) — never obfuscated behind dynamic strings.
- All 11 end-to-end languages supported (`hi-IN`, `ta-IN`, `te-IN`, `bn-IN`, `mr-IN`, `kn-IN`, `ml-IN`, `gu-IN`, `pa-IN`, `od-IN`, `en-IN` — Odia is strictly `od-IN`); `mayura:v1` omits `enable_preprocessing`; `bulbul:v4-flash` explicitly passes `model: "bulbul:v4-flash"` and `output_audio_codec: "mp3"`; `sarvam-105b` passes `reasoning_effort: null` and `max_tokens: 1500` (not `max_completion_tokens`).
- Mom/Appa/Dadi's actual recorded voice stays primary on voice cards; `bulbul:v4-flash` powers elder Ghar prompts, silent handwriting narration, and cross-language playback.
- Health/prescription memories strictly disable public Living Postcard export (`403` server-side + disabled UI button).
- Push meaningful commits every IST day (10 AM–10 PM IST) from Dec 25 through Dec 29 under the registered GitHub email (**HARD DEADLINE: Dec 30, 12:00 AM IST** — aim to submit by **Dec 29, 8:00 PM IST**!).

## Review Focus

1. **`sarvam-105b` empty or malformed JSON response (`finish_reason: "length"` or leaked `<think>` tags):** Must retry once cleanly with `reasoning_effort: null` and fall back deterministically to a valid `HeirloomSynthesis` object without ever throwing HTTP 500 — pinned by unit tests in Task 4.
2. **Long Indic text without ASCII periods (`।`, `॥`) exceeding `mayura:v1`'s 1,000-char limit:** Must split cleanly on Devanagari danda / Indic punctuation under 900 chars per chunk and preserve sentence order — pinned by unit tests in Task 3.
3. **Concurrent `GET .../memories/[id]/status` polls from two browser tabs hitting `stage: "synthesizing"` simultaneously:** Must acquire Redis/local NX lock `lock:synth:{memoryId}` so `sarvam-prism` and `sarvam-105b` execute exactly once — pinned by state-machine concurrency test in Task 5.
4. **Silent/pocket-tap (<0.8s or near-zero RMS) or >29.5s browser recordings & non-JPEG/`.webp` artifact uploads:** Browser encoder must clamp PCM frames to `<= 29.5s`, reject silent taps before API call, and server magic-byte validator must reject `.webp`/`.gif`/oversized payloads with clear `400` errors before touching Sarvam or Blob — pinned by unit tests in Task 6.
5. **Public quota exhaustion vs. `?judge=<TOKEN>` bypass & health-prescription Postcard leak attempt:** Non-judge visitors over `DAILY_LIVE_CALL_LIMIT` must get `429` with `fallbackMode: true` while valid HMAC `aangan_judge` cookie bypasses limits and URL scrubs `?judge=`; `POST .../postcard` on a `health_care` memory must be rejected with `403` — pinned by tests in Tasks 2 and 11.

---

## File Map Overview

- **Foundation & Types:** `src/types/domain.ts`, `src/types/telemetry.ts`, `src/lib/env.ts`, `src/lib/i18n/languages.ts`, `src/lib/i18n/ghar-strings.ts`
- **Storage & Quota:** `src/lib/store/{types,index,upstash-adapter,local-file-adapter,vercel-blob-adapter,local-blob-adapter,seed}.ts`, `src/lib/quota/{judge-cookie,guard}.ts`, `src/proxy.ts`
- **Sarvam AI Stack (6 Dedicated Modules):** `src/lib/sarvam/{models,errors,client,saaras,prism,mayura,bulbul,voices,doc-ai,llm,json-repair,pipelines}.ts`, `scripts/smoke-sarvam.ts`
- **Browser Media & Validation:** `src/lib/media/{wav-encoder,browser-recorder,image-compress,magic-bytes}.ts`
- **API Routes:** `src/app/api/session/bootstrap/route.ts`, `src/app/api/local-blob/[...path]/route.ts`, `src/app/api/courtyards/[code]/{route,reset/route,members/route,prompts/route,tts/route,translate/route}.ts`, `src/app/api/courtyards/[code]/memories/{voice/route,artifact/route,[id]/status/route,[id]/postcard/route}.ts`
- **Pages & UI Components:** `src/app/{layout,globals.css,page}.tsx`, `src/app/c/[code]/page.tsx`, `src/app/c/[code]/ghar/[memberSlug]/page.tsx`, `src/app/p/[token]/page.tsx`, `src/components/{courtyard,studio,vault,ghar,postcard}/*`

---

## Day 1 — Dec 25: Repo Bootstrap, Live API Verification, Storage, Quota & Core Sarvam Stack

### Task 1: Project Scaffold, Design Tokens, Domain Schemas & Day-1 Sarvam Smoke Test

**Files:**
- Create: `package.json`, `next.config.ts`, `vitest.config.ts`, `.env.example`, `.gitignore`
- Create: `src/types/domain.ts`, `src/types/telemetry.ts`, `src/lib/env.ts`
- Create: `src/lib/i18n/languages.ts`, `src/lib/i18n/ghar-strings.ts`
- Create: `scripts/smoke-sarvam.ts`
- Test: `tests/domain-and-i18n.test.ts`

**Interfaces:**
- Produces: Zod schemas & TS types (`Courtyard`, `FamilyMember`, `HeirloomMemory`, `CallSpark`, `StoryPrompt`, `LivingPostcard`, `PrismResult`, `SarvamTelemetry`, `SupportedLanguageCode`), `getServerEnv()`, `SUPPORTED_LANGUAGES` (all 11 codes with `od-IN` for Odia), `GHAR_STRINGS[lang]` (~15 elder UI keys across all 11 languages).

- [ ] **Step 1: Initialize fresh public GitHub repo & Next.js App Router scaffold (Dec 25 morning)**
  Verify `git config user.email` matches Luma registration. Run `npx create-next-app@latest . --ts --tailwind --eslint --app --src-dir --import-alias "@/*"` and install `sarvamai @upstash/redis @vercel/blob zod nanoid qrcode lucide-react html-to-image` + dev deps `vitest @vitejs/plugin-react tsx @types/qrcode`. Add `.env.local` and `.data/` to `.gitignore`. Configure `next.config.ts` `images.remotePatterns` for `*.public.blob.vercel-storage.com`.
- [ ] **Step 2: Write the failing test `tests/domain-and-i18n.test.ts`**
  Assert: (a) `SUPPORTED_LANGUAGES` contains exactly the 11 spec codes including `"od-IN"` (and NOT `"or-IN"`); (b) every one of the 11 codes has non-empty localized values for all 15 keys in `GHAR_STRINGS`; (c) `HeirloomMemorySchema` accepts `status: "processing" | "ready" | "failed"` and `bbox_norm` / `region_norm` annotations.
- [ ] **Step 3: Run test to verify it fails**
  Run: `npx vitest run tests/domain-and-i18n.test.ts` — Expected: FAIL (modules not found).
- [ ] **Step 4: Implement `src/types/domain.ts`, `src/types/telemetry.ts`, `src/lib/env.ts`, `src/lib/i18n/languages.ts`, and `src/lib/i18n/ghar-strings.ts`**
  Validate `SARVAM_API_KEY`, Redis REST credentials (`UPSTASH_REDIS_REST_URL ?? KV_REST_API_URL`, `UPSTASH_REDIS_REST_TOKEN ?? KV_REST_API_TOKEN`), `BLOB_READ_WRITE_TOKEN`, `JUDGE_BYPASS_TOKEN`, `DAILY_LIVE_CALL_LIMIT` (default `12`), `IP_HOURLY_LIMIT` (default `3`), and `SARVAM_REASONING_EFFORT` (default `null`) lazily in `getServerEnv()`.
- [ ] **Step 5: Run test to verify it passes**
  Run: `npx vitest run tests/domain-and-i18n.test.ts` — Expected: PASS.
- [ ] **Step 6: Create & execute `scripts/smoke-sarvam.ts` against live `SARVAM_API_KEY`**
  Implement the 6-endpoint live verification script (using `api-subscription-key`, testing `bulbul:v4-flash` REST keys + `speaker: "__list__"` catalog dump, `saaras:v4` + `keyterms` + `language_code: "unknown"`, `mayura:v1` `roman` & `modern-colloquial`, `sarvam-prism` `/v2/systemone`, `sarvam-105b` `reasoning_effort: null` + `json_schema`, and `Sarvam Extract` on a sample `.jpg`). Run: `SARVAM_API_KEY=... npx tsx scripts/smoke-sarvam.ts ./public/samples/artifact-recipe-hi.jpg` and record exact verified field names & 11-language voice IDs.
- [ ] **Step 7: Commit (Build Streak Day 1 — Commit #1)**
  `git add -A && git commit -m "chore: scaffold Aangan Next.js app, domain schemas, 11-lang i18n, and Sarvam smoke test"`

---

### Task 2: Storage Adapters (Upstash Redis + Vercel Blob + Local Fallback), Seed Data & Atomic Quota / Judge Bypass

**Files:**
- Create: `src/lib/store/types.ts`, `src/lib/store/upstash-adapter.ts`, `src/lib/store/local-file-adapter.ts`, `src/lib/store/vercel-blob-adapter.ts`, `src/lib/store/local-blob-adapter.ts`, `src/lib/store/seed.ts`, `src/lib/store/index.ts`
- Create: `src/lib/quota/judge-cookie.ts`, `src/lib/quota/guard.ts`
- Create: `src/proxy.ts` (or `src/middleware.ts` matching installed Next.js version)
- Create: `src/app/api/session/bootstrap/route.ts`, `src/app/api/local-blob/[...path]/route.ts`
- Test: `tests/store-and-quota.test.ts`

**Interfaces:**
- Consumes: `Courtyard`, `LivingPostcard`, `getServerEnv()` from Task 1.
- Produces: `getStorage(): StorageAdapter`, `getBlobStorage(): BlobAdapter`, `createSeedCourtyard(code: string): Courtyard`, `enforceLiveQuota(req: Request, weight: 1 | 2): Promise<QuotaDecision>`, `verifyJudgeCookie(cookieVal?: string): boolean`, `signJudgeCookie(token: string): string`, `savePostcard(card: LivingPostcard): Promise<void>`, `getPostcard(token: string): Promise<LivingPostcard | null>`.

- [ ] **Step 1: Write the failing test `tests/store-and-quota.test.ts`**
  Pin Review Focus #5 & adapter contracts:
  - `local-file-adapter`: `updateCourtyardAtomic` serializes concurrent updates without lost writes; `acquireLock` returns `true` once and `false` while active.
  - `judge-cookie`: valid HMAC cookie verifies true; tampered/wrong token verifies false using constant-time digest check.
  - `enforceLiveQuota`: increments weighted units (`1` for voice/TTS, `2` for artifact); returns `{ allowed: false, code: "IP_RATE_LIMITED" }` past `IP_HOURLY_LIMIT` and `{ allowed: false, code: "PUBLIC_QUOTA_EXCEEDED", fallbackMode: true }` past `DAILY_LIVE_CALL_LIMIT`; bypasses both and returns `{ allowed: true, judgeBypassActive: true }` when valid judge cookie present.
  - `store/index`: throws explicit config error when `VERCEL === "1"` and Upstash/Blob env vars missing.
- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/store-and-quota.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement `StorageAdapter`, `BlobAdapter`, Upstash/Vercel Blob & Local adapters, and `seed.ts`**
  - `upstash-adapter.ts`: lazy `new Redis({ url: env.redisRestUrl, token: env.redisRestToken })` supporting both `KV_REST_API_*` (Vercel Upstash Marketplace default) and `UPSTASH_REDIS_REST_*`, 7-day (`604800s`) courtyard TTL, 30-day (`2592000s`) postcard TTL, single-script atomic `INCRBY` + `EXPIRE` on first hit, `SET NX EX` locks, TTS/translation cache keys.
  - `local-file-adapter.ts`: atomic write (`.tmp` + `rename`) to `.data/aangan-store.json` with in-process mutex.
  - `seed.ts`: builds rich pre-seeded courtyard with **Ma (`hi-IN`, Female, 9d drift, `missing_you` true)**, **Appa (`ta-IN`, Male, 5d drift)**, **Dadi (`bn-IN`, Female, 2d drift)**, 3 authentic pre-run Heirloom Vault cards (including full realistic `bbox_norm` recipe coordinates, 3-script text, and realistic X-Ray telemetry), and initial Family Dictionary `keyterms`.
- [ ] **Step 4: Implement `judge-cookie.ts`, `guard.ts`, `src/proxy.ts` (`?judge=` cookie set + 302 URL scrub), `bootstrap/route.ts`, and dev-only `local-blob/[...path]/route.ts`**
  Ensure `local-blob` returns `404` when `process.env.VERCEL === "1"`.
- [ ] **Step 5: Run test to verify it passes**
  Run: `npx vitest run tests/store-and-quota.test.ts` — Expected: PASS.
- [ ] **Step 6: Commit**
  `git add src/lib/store src/lib/quota src/proxy.ts src/app/api/session src/app/api/local-blob tests/store-and-quota.test.ts && git commit -m "feat: add Upstash/Blob + local storage adapters, isolated courtyard bootstrap, and atomic quota/judge bypass"`

---

### Task 3: Sarvam Speech, Translation & Voice Modules (`saaras:v4`, `mayura:v1`, `bulbul:v4-flash`)

**Files:**
- Create: `src/lib/sarvam/models.ts`, `src/lib/sarvam/errors.ts`, `src/lib/sarvam/client.ts`
- Create: `src/lib/sarvam/saaras.ts`, `src/lib/sarvam/mayura.ts`, `src/lib/sarvam/voices.ts`, `src/lib/sarvam/bulbul.ts`
- Test: `tests/sarvam-speech-translate.test.ts`

**Interfaces:**
- Consumes: `SupportedLanguageCode`, `SarvamStepTelemetry`, `getServerEnv()`.
- Produces:
  - `transcribeVoice(audio: Buffer, filename: string, mimeType: string, keyterms: string[]): Promise<{ transcript: string; languageCode: string; languageProbability: number | null; matchedKeyterms: string[]; telemetry: SarvamStepTelemetry }>`
  - `chunkIndicText(text: string, maxChars: number): string[]`
  - `translateText(opts: { input: string; sourceLang: string; targetLang: string; outputScript?: "roman" | "fully-native" | "spoken-form-in-native" | null; speakerGender?: "Male" | "Female" }): Promise<{ translatedText: string; sourceLanguageCode: string; telemetry: SarvamStepTelemetry }>`
  - `synthesizeSpeech(opts: { text: string; languageCode: SupportedLanguageCode; speaker?: string; gender?: "Male" | "Female"; pace?: number }): Promise<{ audioBuffer: Buffer; contentType: "audio/mpeg"; speakerUsed: string; telemetry: SarvamStepTelemetry }>`

- [ ] **Step 1: Write the failing test `tests/sarvam-speech-translate.test.ts`**
  Pin Review Focus #2 & API contracts (with mocked `fetch`):
  - `saaras.ts`: sanitizes `keyterms` (trims, clamps `<= 64` chars, dedupes, slices `<= 50`), sends `model="saaras:v4"`, `language_code="unknown"`, JSON-encoded `keyterms` array, `api-subscription-key` header, and returns matched keyterms found in transcript.
  - `chunkIndicText`: splits a 1,450-char Hindi text containing only Devanagari dandas `।` (zero ASCII periods) into `<= 900`-char ordered chunks with zero lost characters.
  - `mayura.ts`: sends `model: "mayura:v1"`, `mode: "modern-colloquial"`, omits `enable_preprocessing`, supports `output_script: "roman"` & `"spoken-form-in-native"`, preserves `"od-IN"`.
  - `bulbul.ts`: explicitly passes `model: "bulbul:v4-flash"` and `output_audio_codec: "mp3"`; retries once with default speaker (`shubh_enhi_ads`) if custom persona returns HTTP 400.
- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/sarvam-speech-translate.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement `models.ts`, `errors.ts`, `client.ts` (importing `SarvamAIClient` from `sarvamai`), `saaras.ts`, `mayura.ts`, `voices.ts` (populated from Day-1 smoke catalog), and `bulbul.ts`**
- [ ] **Step 4: Run test to verify it passes**
  Run: `npx vitest run tests/sarvam-speech-translate.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit**
  `git add src/lib/sarvam tests/sarvam-speech-translate.test.ts && git commit -m "feat(sarvam): implement saaras:v4, mayura:v1 Indic chunker, and bulbul:v4-flash modules"`

---

### Task 4: Sarvam Intelligence & Vision Modules (`sarvam-prism`, `sarvam-105b`, `json-repair`, `Sarvam Extract / Parse`)

**Files:**
- Create: `src/lib/sarvam/prism.ts`, `src/lib/sarvam/json-repair.ts`, `src/lib/sarvam/llm.ts`, `src/lib/sarvam/doc-ai.ts`
- Test: `tests/sarvam-intelligence-docai.test.ts`

**Interfaces:**
- Consumes: `sarvamFetch` from `client.ts`, `PrismResult`, `SarvamStepTelemetry`.
- Produces:
  - `evaluateSubtextPrism(opts: { state: string }): Promise<{ prism: PrismResult; telemetry: SarvamStepTelemetry }>` (4 questions in 1 call: `category`, `call_urgency`, `unspoken_longing`, `subtle_health_watch`)
  - `parseAndRepairHeirloomJson(raw: string | null | undefined, fallbackInput: FallbackContext): { data: HeirloomSynthesis; fallbackUsed: boolean }`
  - `synthesizeHeirloom(opts: SynthesisInput): Promise<{ synthesis: HeirloomSynthesis; telemetry: SarvamStepTelemetry }>`
  - `submitExtractJob(file: Buffer, filename: string, mimeType: string, kind: ArtifactKind, idempotencyKey: string): Promise<{ jobId: string; telemetry: SarvamStepTelemetry }>`
  - `submitParseJob(file: Buffer, filename: string, mimeType: string, language?: string): Promise<{ jobId: string; telemetry: SarvamStepTelemetry }>`
  - `pollDocJobStatus(jobId: string): Promise<{ status: DocJobStatus }>`
  - `fetchExtractResults(jobId: string): Promise<{ result: Record<string, unknown>; annotations: NormalizedAnnotation[]; plainText: string; isSparse: boolean }>`
  - `fetchParseResults(jobId: string): Promise<{ plainText: string; annotations: NormalizedAnnotation[] }>`

- [ ] **Step 1: Write the failing test `tests/sarvam-intelligence-docai.test.ts`**
  Pin Review Focus #1 & Document AI contracts:
  - `prism.ts`: sends 4 questions to `POST https://api.sarvam.ai/v2/systemone` (`model: "sarvam-prism"`), parses both numeric-keyed and label-keyed `score.probabilities` cleanly into normalized `PrismResult`.
  - `json-repair.ts`: (a) strips `<think>...</think>` and ` ```json ` fences; (b) repairs trailing commas; (c) clamps `narrationScript <= 500` chars and pads/trims `updatedCallSparks` to exactly 3 items; (d) returns valid deterministic fallback (`fallbackUsed: true`) on `null` or broken JSON.
  - `llm.ts`: sends `model: "sarvam-105b"`, `reasoning_effort: null`, `max_tokens: 1500` (never `max_completion_tokens`); retries once if `content` is empty.
  - `doc-ai.ts`: sends `mode="basic"` on Extract; extracts normalized boxes using `source?.bbox_norm ?? source?.region_norm` and skips missing `sources` safely; flags `isSparse: true` when fields empty and `plainText.length < 40`; treats `"partially_completed"` as usable.
- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/sarvam-intelligence-docai.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement `prism.ts`, `json-repair.ts`, `llm.ts`, and `doc-ai.ts`**
- [ ] **Step 4: Run test to verify it passes**
  Run: `npx vitest run tests/sarvam-intelligence-docai.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit (End of Day 1 — "Started" 5 pts + live Sarvam stack verified!)**
  `git add src/lib/sarvam tests/sarvam-intelligence-docai.test.ts && git commit -m "feat(sarvam): add sarvam-prism subtext evaluator, sarvam-105b JSON repair, and Sarvam Extract bbox parser"`

---

## Day 2 — Dec 26: Streaming & Async Pipelines, Media Engine & Courtyard Foundation

### Task 5: End-to-End Pipelines (NDJSON Progressive Voice Stream + Hobby-Safe Async Artifact State Machine)

**Files:**
- Create: `src/lib/sarvam/pipelines.ts`
- Create: `src/app/api/courtyards/[code]/route.ts`, `src/app/api/courtyards/[code]/reset/route.ts`, `src/app/api/courtyards/[code]/members/route.ts`
- Create: `src/app/api/courtyards/[code]/memories/voice/route.ts`, `src/app/api/courtyards/[code]/memories/artifact/route.ts`, `src/app/api/courtyards/[code]/memories/[id]/status/route.ts`
- Create: `src/app/api/courtyards/[code]/tts/route.ts`, `src/app/api/courtyards/[code]/translate/route.ts`, `src/app/api/courtyards/[code]/prompts/route.ts`
- Test: `tests/pipelines-state-machine.test.ts`

**Interfaces:**
- Consumes: Task 2 (`getStorage`, `getBlobStorage`, `enforceLiveQuota`) + Tasks 3–4 (all 6 Sarvam wrappers) + `validateMediaFile` (Task 6 stub or imported once built—implement `src/lib/media/magic-bytes.ts` inside Task 5 Step 3 so Task 5 is self-contained).
- Produces: Complete REST + NDJSON streaming API surface for Courtyard, Members, Voice Memory/Debrief, Async Artifact Scan, Prompts, Cached TTS, and On-Demand 3-Script/11-Language Translation.

- [ ] **Step 1: Write the failing test `tests/pipelines-state-machine.test.ts`**
  Pin Review Focus #3 & progressive streaming:
  - `voicePipeline`: emits ordered NDJSON frames: (1) `transcript` (`saaras:v4` + `matchedKeyterms`), (2) `prism` (`sarvam-prism` subtext pulse emitted *before* `sarvam-105b` promise resolves!), (3) `complete` (`mayura:v1` + `sarvam-105b` + saved `HeirloomMemory` + refreshed `callSparks`).
  - `advanceArtifactJob`: transitions `extracting` → `parsing_fallback` on sparse Extract → `synthesizing` → `ready`; concurrent calls during `synthesizing` acquire `lock:synth:{id}` so `sarvam-105b` executes **exactly once**; wall-clock `> 60_000ms` transitions safely to retryable `failed` (or forces `synthesizing` if partial text exists).
  - `tts` & `translate` routes: return cached Blob/Redis result with `0` quota burn on cache hit.
- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/pipelines-state-machine.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement `src/lib/media/magic-bytes.ts`, `src/lib/sarvam/pipelines.ts`, and all Courtyard API routes**
  - `voice/route.ts`: supports both uploaded mic `FormData` AND `sampleId` (`voice-ma-recipe-hi` / `voice-appa-story-ta` loaded from `public/samples/`), streams NDJSON (`application/x-ndjson`), resets `lastMeaningfulCallAt` when `source === "kid_debrief"`.
  - `artifact/route.ts`: validates magic bytes (rejects `.webp`/`.gif`, enforces JPEG/PNG `<= 1.5 MB`, PDF `<= 3.5 MB`), supports `sampleId` (`artifact-recipe-hi` / `artifact-rx-en-hi`), uploads to Blob, starts `Sarvam Extract` (`mode="basic"`), returns `202` in `< 3s`.
  - `[id]/status/route.ts`: runs single Hobby-safe step transition (`<= 8s`), locks synthesis via `acquireLock("lock:synth:" + id, 20)`.
- [ ] **Step 4: Run test to verify it passes**
  Run: `npx vitest run tests/pipelines-state-machine.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit (Build Streak Day 2 — Commit #1)**
  `git add src/lib/media/magic-bytes.ts src/lib/sarvam/pipelines.ts src/app/api/courtyards tests/pipelines-state-machine.test.ts && git commit -m "feat(api): add NDJSON voice pipeline, Hobby-safe async Extract state machine, and cached TTS/translate routes"`

---

### Task 6: Zero-FFmpeg Browser Audio Engine (16kHz Mono PCM `.wav`) & EXIF-Aware Image Compressor

**Files:**
- Create: `src/lib/media/wav-encoder.ts`, `src/lib/media/browser-recorder.ts`, `src/lib/media/image-compress.ts`
- Test: `tests/media-pipeline.test.ts`

**Interfaces:**
- Produces:
  - `encodePcm16Wav(samples: Float32Array, sampleRate?: 16000): Uint8Array`
  - `analyzeAudioGuard(samples: Float32Array, sampleRate?: 16000): { ok: true; clamped: Float32Array; durationSec: number } | { ok: false; reason: "too_short" | "silent" }`
  - `createVoiceRecorder(opts: { maxSeconds?: 29.5; onLevel: (rms: number) => void; onTick: (sec: number) => void }): VoiceRecorderController`
  - `compressImageToJpeg(file: File, maxBytes?: 1_200_000, maxDim?: 1800): Promise<Blob>`

- [ ] **Step 1: Write the failing test `tests/media-pipeline.test.ts`**
  Pin Review Focus #4:
  - `encodePcm16Wav`: writes valid 44-byte RIFF/WAVE header (`RIFF`, `WAVE`, `fmt `, PCM=1, channels=1, sampleRate=16000, 16-bit) and clamps out-of-range floats `[-1.5, 1.5]`.
  - `analyzeAudioGuard`: rejects `< 0.8s` (`too_short`), rejects flat/silent buffer RMS `< 0.004` (`silent`), and clamps a `31.0s` buffer strictly to `29.5 * 16000` samples (`<= 944_044` bytes WAV).
  - `magic-bytes`: accepts JPEG/PNG/PDF/WAV headers; rejects `.webp` (`RIFF....WEBP`) and `.gif` (`GIF89a`) with `400`.
- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/media-pipeline.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement `wav-encoder.ts`, `browser-recorder.ts` (synchronous iOS `AudioContext` unlock inside `onClick`, `OfflineAudioContext` 16kHz resample + `AudioWorklet`/PCM fallback, guaranteed `track.stop()` in `finally`, WhatsApp/IG WebView error classifier), and `image-compress.ts` (`createImageBitmap({ imageOrientation: "from-image" })` → iterative JPEG `<= 1.2 MB`)**
- [ ] **Step 4: Run test to verify it passes**
  Run: `npx vitest run tests/media-pipeline.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit**
  `git add src/lib/media tests/media-pipeline.test.ts && git commit -m "feat(media): add zero-FFmpeg 16kHz PCM WAV encoder, iOS-safe recorder, and EXIF JPEG compressor"`

---

### Task 7: Sunlit Indian Courtyard Design System, Family Circle Grid & Living Heirloom Vault (`/` → `/c/[code]`)

**Files:**
- Modify: `src/app/layout.tsx`, `src/app/globals.css`, `src/app/page.tsx`
- Create: `src/app/c/[code]/page.tsx`, `src/lib/i18n/font-loader.ts`
- Create: `src/components/courtyard/CourtyardShell.tsx`, `src/components/courtyard/CourtyardHeader.tsx`, `src/components/courtyard/JudgeQuickTryStrip.tsx`, `src/components/courtyard/FamilyCircleGrid.tsx`, `src/components/courtyard/WarmthRingAvatar.tsx`, `src/components/courtyard/MemberModal.tsx`, `src/components/courtyard/GharLinkQrModal.tsx`
- Create: `src/components/vault/HeirloomVault.tsx`, `src/components/vault/HeirloomCard.tsx`, `src/components/vault/LivingInkOverlay.tsx`, `src/components/vault/ThreeScriptBridge.tsx`, `src/components/vault/BrassRadioPlayer.tsx`, `src/components/vault/SarvamXRayDrawer.tsx`

**Interfaces:**
- Consumes: Courtyard API routes (Task 5), Design tokens & typography from Spec Section 5.
- Produces: Complete sunlit Indian Courtyard desktop & mobile experience with Brass Warmth Rings, **Living Ink `bbox_norm` interactive highlight overlay** (hover/tap sync between structured ingredients/meds and handwritten scan), **3-Script Generational Slider** (`Native` ↔ `Romanized` ↔ `Warm English / 11 langs`), **Brass-Radio Audio Player** (original voice primary; `bulbul:v4-flash` secondary/scan narration), and collapsible archival indigo **Sarvam Engine X-Ray Drawer**.

- [ ] **Step 1: Implement `src/app/layout.tsx`, `src/app/globals.css` (exact CSS variables, cotton-paper noise, `[data-script="indic"]` typography rules, `@media print` hooks), `font-loader.ts` (lazy Google Font `<link>` for the 7 non-preloaded Indic scripts), and `src/app/page.tsx` (cookie check → `/c/[code]` or `/api/session/bootstrap`)**
- [ ] **Step 2: Implement Courtyard Header, Judge Quick-Try Strip, Family Circle Grid (with Brass Heartbeat Warmth Rings, 3 Call Sparks, Add/Edit Member modal across 11 languages, and Ghar Link QR + WhatsApp share modal)**
- [ ] **Step 3: Implement Living Heirloom Vault (`LivingInkOverlay` percentage `bbox_norm`/`region_norm` boxes with Haldi/Kumkum/Neem bidirectional hover highlight + "Hear Ink Read Aloud", `ThreeScriptBridge`, `BrassRadioPlayer`, and archival indigo `SarvamXRayDrawer`)**
- [ ] **Step 4: Run build & typecheck verification**
  Run: `npx tsc --noEmit && npm run build` — Expected: exit code 0, zero TypeScript or Next.js build errors.
- [ ] **Step 5: Commit (End of Day 2)**
  `git add src/app src/components src/lib/i18n/font-loader.ts && git commit -m "feat(ui): build Sunlit Courtyard, Family Circle, Living Ink bbox viewer, 3-Script Bridge, and X-Ray drawer"`

---

## Day 3 — Dec 27: Live Studio (NDJSON Race + Extract Progress), Parent Ghar Link & First Vercel Live Deploy

### Task 8: 1-Click Live Studio (Streaming `sarvam-prism` Subtext Race + 4-Step Extract Progress + Family Dictionary)

**Files:**
- Create: `src/components/studio/AddMemoryStudio.tsx`, `src/components/studio/VoiceRecorderPanel.tsx`, `src/components/studio/ArtifactScannerPanel.tsx`, `src/components/studio/SubtextPulseLiveBanner.tsx`, `src/components/studio/FamilyDictionaryBar.tsx`
- Modify: `src/components/courtyard/CourtyardShell.tsx` (wire Studio + live vault prepend + member spark updates)

**Interfaces:**
- Consumes: `createVoiceRecorder`, `compressImageToJpeg` (Task 6), `/memories/voice` NDJSON stream & `/memories/artifact` + `/status` polling (Task 5).
- Produces: Live 30-second judge-testable Studio with 2 bundled audio samples + 2 bundled handwritten scan samples + live mic & camera upload + live System-1 (`sarvam-prism` ~48ms ⚡) vs System-2 (`sarvam-105b`) race visualization + editable Family Dictionary (`keyterms`, <=50).

- [ ] **Step 1: Implement `SubtextPulseLiveBanner.tsx` & `VoiceRecorderPanel.tsx`**
  Consume NDJSON stream incrementally via `response.body.getReader()`: render Frame 1 (`saaras:v4` transcript w/ inline highlighted `keyterms`), immediately pop Frame 2 (`sarvam-prism` ~48ms calibrated probability bars + live elapsed timer while `sarvam-105b` generates), then lock Frame 3 into the Vault & Family Circle. Gracefully handle `429` public quota fallback mode by switching bundled buttons to *"Preview Recorded Run"*.
- [ ] **Step 2: Implement `ArtifactScannerPanel.tsx` & `FamilyDictionaryBar.tsx`**
  Compress uploaded photos via `compressImageToJpeg` (<=1.2 MB JPEG), cap PDFs at <=3.5 MB, poll `GET .../status` every 2s displaying the 4-step Brass Progress Bar (`Upload → Sarvam Extract → Prism & Mayura → Sarvam-105B Sparks`), with retry button reusing existing Blob URL on failure.
- [ ] **Step 3: Wire Studio into `CourtyardShell.tsx` & verify live voice + scan flows locally**
  Run: `npx tsc --noEmit && npm run build` — Expected: exit code 0.
- [ ] **Step 4: Commit (Build Streak Day 3 — Commit #1)**
  `git add src/components/studio src/components/courtyard/CourtyardShell.tsx && git commit -m "feat(studio): add live NDJSON Subtext Pulse race, async Extract scanner, and Family Dictionary keyterms"`

---

### Task 9: Elder-Accessible Zero-Login Parent Ghar Link (`/c/[code]/ghar/[memberSlug]`) & Vercel Production Deploy

**Files:**
- Create: `src/app/c/[code]/ghar/[memberSlug]/page.tsx`
- Create: `src/components/ghar/GharShell.tsx`, `src/components/ghar/StoryPromptAudioCard.tsx`, `src/components/ghar/GharVoiceCapture.tsx`, `src/components/ghar/GharConfirmScreen.tsx`
- Create: `src/components/courtyard/SundayPromptModal.tsx`
- Modify: `src/components/courtyard/CourtyardShell.tsx` (wire Sunday Prompt modal)

**Interfaces:**
- Consumes: `GHAR_STRINGS` (all 11 languages), `createVoiceRecorder`, `compressImageToJpeg`, `/prompts`, `/memories/voice`, `/memories/artifact`.
- Produces: Mobile-first (`360–430px`) WCAG AAA (`>= 7.8:1`) elder UI with 64px neem Listen prompt button, 84px terracotta Speak button, 76px indigo Camera button, localized WhatsApp WebView recovery banner, and localized Confirmation Screen with owner `tel:` / `wa.me` callback button.

- [ ] **Step 1: Implement `SundayPromptModal.tsx` (Kid types English prompt → `mayura:v1` `spoken-form-in-native` + `bulbul:v4-flash` audio saved to member)**
- [ ] **Step 2: Implement `/c/[code]/ghar/[memberSlug]/page.tsx` and `src/components/ghar/*`**
  Enforce zero English clutter on non-English members, `Noto Sans [Indic]` lazy font loading, `[data-script="indic"]` 1.8 line-height, and fire-and-forget safe upload confirmation on photo capture so parents can close the tab safely after Blob + Extract submit.
- [ ] **Step 3: Deploy live preview to Vercel Hobby (`vercel --prod` or git push)**
  Configure remaining Vercel env vars (`SARVAM_API_KEY`, `JUDGE_BYPASS_TOKEN`, `DAILY_LIVE_CALL_LIMIT`, `IP_HOURLY_LIMIT` — `KV_REST_API_URL`, `KV_REST_API_TOKEN`, and `BLOB_READ_WRITE_TOKEN` are already provisioned on `aangan`!). Smoke-test `?judge=<TOKEN>` URL scrub + real mobile Ghar Link → laptop Courtyard cross-device sync!
- [ ] **Step 4: Commit (Day 3 — "Building" 15 pts + publish Social Post #1 & log URL!)**
  `git add src/app/c src/components/ghar src/components/courtyard/SundayPromptModal.tsx src/components/courtyard/CourtyardShell.tsx && git commit -m "feat(ghar): build 11-language elder-accessible Ghar Link and Sunday Story Prompt flow"`

---

## Day 4 — Dec 28: Call Companion & Debrief Loop, Living Postcard QR & Authentic Teammate Samples

### Task 10: Live Call Companion & 30-Second Post-Call Voice Debrief Drawer

**Files:**
- Create: `src/components/courtyard/CallCompanionDrawer.tsx`
- Create: `src/app/api/courtyards/[code]/members/[memberId]/sparks/route.ts` (PATCH check off discussed spark)
- Modify: `src/components/courtyard/CourtyardShell.tsx`

**Interfaces:**
- Consumes: `createVoiceRecorder`, `/memories/voice` (`source: "kid_debrief"`), `FamilyMember.callSparks`.
- Produces: 480px slide-over drawer displaying 3 checkable *"Beyond Khana Khaya"* sparks, Neem care reminder (with subtle non-medical note), `tel:` + `wa.me` dial buttons, and 30s Hinglish/English voice debrief (+ 1-line text fallback) that resets member warmth ring to `Today` and refreshes next call's sparks.

- [ ] **Step 1: Implement `sparks/route.ts` (PATCH toggle spark `discussed`) and `CallCompanionDrawer.tsx`**
- [ ] **Step 2: Verify full loop (check off spark → 10s voice debrief → warmth ring turns golden-neem & 3 new sparks appear)**
  Run: `npx tsc --noEmit && npm run build` — Expected: PASS.
- [ ] **Step 3: Commit (Build Streak Day 4 — Commit #1)**
  `git add src/components/courtyard/CallCompanionDrawer.tsx src/app/api/courtyards src/components/courtyard/CourtyardShell.tsx && git commit -m "feat(call): add Call Companion drawer, checkable sparks, and 30s post-call voice debrief loop"`

---

### Task 11: The Aangan Living Postcard (स्मृति पत्र) with Real Scannable Voice QR (`/p/[token]`) & Teammate Assets

**Files:**
- Create: `src/app/api/courtyards/[code]/memories/[id]/postcard/route.ts`
- Create: `src/app/p/[token]/page.tsx`
- Create: `src/components/postcard/LivingPostcardModal.tsx`, `src/components/postcard/PostcardCanvas.tsx`, `src/components/postcard/PublicPostcardPlayer.tsx`
- Add: `public/samples/{voice-ma-recipe-hi.wav,voice-appa-story-ta.wav,artifact-recipe-hi.jpg,artifact-rx-en-hi.jpg}` (teammate-delivered authentic assets)
- Modify: `src/lib/store/seed.ts` (update pre-seeded showcase cards with real Day-4 live Sarvam outputs, real `bbox_norm` coords, and real bundled sample media URLs)
- Test: `tests/postcard-privacy.test.ts`

**Interfaces:**
- Consumes: `getStorage().savePostcard` / `getPostcard`, `qrcode`, `html-to-image`.
- Produces: `POST /api/courtyards/[code]/memories/[id]/postcard` (returns `{ token, publicUrl }`; strictly returns `403` for `health_care` / `prescription` memories!), client PNG export (HarfBuzz Indic rendering), `@media print` A5 keepsake CSS, WhatsApp share button, and zero-login mobile voice player at `/p/[token]`.

- [ ] **Step 1: Write the failing test `tests/postcard-privacy.test.ts`**
  Pin Review Focus #5:
  - `POST .../postcard` creates a 30-day immutable `LivingPostcard` snapshot containing ONLY that memory (no `courtyardId` leak, no other members/memories) for `recipe` and `story` memories.
  - `POST .../postcard` returns HTTP `403` with `HEALTH_CARD_PRIVATE` error code for any memory with `prismResult.category === "health_care"` or `structuredData.kind === "prescription"`.
- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/postcard-privacy.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement `postcard/route.ts`, `LivingPostcardModal.tsx`, `PostcardCanvas.tsx` (`qrcode` SVG + `html-to-image` PNG export + `@media print`), and `/p/[token]/page.tsx`**
- [ ] **Step 4: Bundle teammate's 4 real assets in `public/samples/`, run live Sarvam pipeline once on them, and lock real outputs + `bbox_norm` coords into `seed.ts`**
- [ ] **Step 5: Run full Vitest suite**
  Run: `npx vitest run` — Expected: ALL tests PASS.
- [ ] **Step 6: Commit (Day 4 — publish Discord Engineering Field Report!)**
  `git add src/app/api/courtyards src/app/p src/components/postcard public/samples src/lib/store/seed.ts tests/postcard-privacy.test.ts && git commit -m "feat(postcard): add Living Heirloom Postcard with scannable voice QR, privacy lock, and authentic samples"`

---

## Day 5 — Dec 29–30: Mobile/E2E Hardening, Editorial Polish, README, 90s Video & Final Submission

### Task 12: E2E Verification, README Stack Map, Final Polish & Pre-Submission Audit

**Files:**
- Create: `README.md` (with top-of-file **6-Engine Sarvam Stack Verification Table** linking directly to `src/lib/sarvam/*.ts`, architecture diagram, 3-step zero-config local setup, Vercel setup, and demo video link)
- Create: `tests/e2e/courtyard.spec.ts` (Playwright smoke tests covering desktop Courtyard, mobile `390×844` Hindi/Tamil Ghar Link, `bbox_norm` hover highlight, Postcard modal, and quota fallback banner)
- Modify: Any polish fixes discovered during real iOS Safari / Android Chrome teammate QA

- [ ] **Step 1: Write & run Playwright E2E checks across desktop (`1440×900`) and mobile (`390×844`) viewports**
  Run: `npx vitest run && npx playwright test` — Expected: ALL unit + E2E tests PASS.
- [ ] **Step 2: Write crisp `README.md` and run teammate clean-laptop verification**
  Confirm cloning fresh + setting ONLY `SARVAM_API_KEY` + `npm install && npm run dev` works end-to-end with zero Redis/Blob setup required.
- [ ] **Step 3: Run final production build, secret scan (`git log -p | grep -i sarvam_api_key`), and live Vercel verification**
  Run: `npx tsc --noEmit && npm run build` and verify `?judge=<TOKEN>` bypass in incognito + Postcard QR scan on real iOS & Android phones.
- [ ] **Step 4: Commit (Build Streak Day 5 — Final Ship Commit!)**
  `git add -A && git commit -m "docs: finalize README Sarvam Stack Map, E2E tests, and final UI polish"`
- [ ] **Step 5: Shoot 90s Demo Video (per Win Playbook storyboard), publish Social Post #2 + log URL, and submit ≥4h before Dec 30 deadline with `?judge=<TOKEN>` Demo URL!**
