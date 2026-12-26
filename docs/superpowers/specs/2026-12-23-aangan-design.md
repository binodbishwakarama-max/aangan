# Aangan (आँगन) — Top 0.1% Design Specification (v2.0)

**Date:** 2026-12-23  
**Hackathon:** Sarvam AI Year-End Hackathon (Dec 25–30, 2026)  
**Track:** Resolution 06 · Call Family More (*"Build something that keeps people close to family and friends"*)  
**Team Structure:** Binod as solo/primary engineer; teammates handle Luma sync, authentic multilingual voice & handwritten sample creation, real-phone QA, social posts, Discord community, and 90s video production.  
**Companion Operational Playbook:** [2026-12-23-aangan-win-playbook.md](file:///Users/binod/survamaihackthon/docs/superpowers/specs/2026-12-23-aangan-win-playbook.md)

---

## 1. Intent & The Why

Most Indians living away from home fail at their New Year resolution to "call family more" for two deeper reasons than simple forgetfulness:

1. **The 45-Second *"Khana Khaya?"* Trap:** Busy weeks erase the small personal threads that make family calls warm, collapsing every call into the same surface script (*"Did you eat? Everything fine?"*).
2. **The Intergenerational Language, Script & Subtext Gap:** Parents and grandparents express love, recipes, and health worries most naturally in spoken regional languages (Hindi, Tamil, Telugu, Bengali, Marathi, Kannada, Malayalam, Gujarati, Punjabi, Odia) and stained handwritten paper—often downplaying longing (*"Koi baat nahi beta, tu busy hoga..."*)—while their children live in English/Hinglish digital apps and often cannot read native script fluently.

**Aangan** (*courtyard*, the heart of an Indian home) is a multilingual, voice-first **Family Call Companion & Living Heirloom Bridge**. Never an AI bot that calls your family *for* you—Aangan uses **all 6 Sarvam AI capabilities** (`saaras:v4`, `sarvam-prism`, `sarvam-105b`, `mayura:v1`, `bulbul:v4-flash`, and `Sarvam Extract` / `Sarvam Parse`) to decode spoken family warmth and handwritten Indian heirlooms, surface unspoken subtext in ~48ms, and pull you back into real 25-minute phone calls.

---

## 2. Four "Stop-Everything" Top-0.1% Differentiators

Every upgrade below uses verified native Sarvam Dec 2026 capabilities that <1% of hackathon builders showcase:

1. **Live-Streamed "What Ma Actually Meant" Subtext Pulse (`sarvam-prism` `/v2/systemone` vs. `sarvam-105b`):**
   - Sends 4 typed questions in a single ~44–90ms zero-output-token System-1 forward pass (`category`, `call_urgency`, `unspoken_longing`, `subtle_health_watch`).
   - Streams NDJSON frames from `POST .../voice` so judges **physically watch `sarvam-prism` (~48ms ⚡) snap `Unspoken Longing: 91%` and `Call Tonight` onto screen ~1.4 seconds BEFORE `sarvam-105b` finishes writing Call Sparks**, with matched `saaras:v4` Family Dictionary `keyterms` highlighted inline in the transcript.
2. **"Living Ink" Interactive `bbox_norm` Handwriting Grounding (`Sarvam Extract` / `sarvam-vision-v1`):**
   - Renders photographed handwritten Indian recipes and fictional clinic slips full-size beside structured extracted fields (Ingredients, Steps, **★ Secret Tip** / Medications, Dosage, Follow-Up Date).
   - Hovering or tapping any extracted item **lights up Mom's exact handwritten ink stroke on the scan** using normalized `annotations.*.sources[].bbox_norm` (with `region_norm` fallback) + displays Sarvam confidence (`98%`) and lets you tap **"Hear Ink Read Aloud (`bulbul:v4-flash`)"**.
3. **"3-Script Generational Bridge" (`mayura:v1` `output_script` + `mode` + `speaker_gender`):**
   - Every heirloom carries a 3-position script slider: **(1) Native Script** (`fully-native`), **(2) Phonetic Hinglish / Tanglish / Benglish** (`output_script: "roman"`, `mode: "modern-colloquial"`) for metro/NRI kids who speak their mother tongue but struggle reading script fast, and **(3) Warm Colloquial English** (`target: "en-IN"`, `mode: "modern-colloquial"`), plus on-demand translation across all 11 supported languages.
   - Kid-to-parent Sunday Story Prompts use `output_script: "spoken-form-in-native"` + member `speaker_gender` (`Male`/`Female`) so parents receive warm natural speech rather than stiff textbook phrasing.
4. **The Aangan Living Postcard (स्मृति पत्र) with Real Scannable Voice QR (`/p/[postcardToken]`):**
   - Opt-in printable A5 keepsake + client-rendered PNG (native browser HarfBuzz Indic shaping via `html-to-image`, never Satori!) pairing Mom's handwritten crop (with highlighted Secret Tip) or audio waveform, bilingual quote, and a **real scannable QR code** pointing to a zero-login `/p/[postcardToken]` voice player so scanning a recipe printed on your kitchen fridge replays Mom's voice immediately.
   - **Privacy Guardrail:** Health/prescription memories disable public Postcard export with an explicit note (*"Care & prescription notes stay private inside your family courtyard"*).

---

## 3. Sacred Audio Hierarchy & Non-Goals / Anti-Goals

### Sacred Audio Hierarchy
- **Mom/Appa/Dadi's actual recorded voice is ALWAYS the primary audio track** on voice memories.
- **`bulbul:v4-flash` is used strictly where synthetic expressive Indian voice is irreplaceable:** (a) reading your Sunday Story Prompt aloud to elders on the Ghar Link, (b) bringing silent handwritten recipe/letter scans to life, and (c) playing cross-language translated heirlooms for siblings, spouses, or grandkids.

### Goals
- **Win Track 06 (90% Judges' Review)** + **Max Out Live Leaderboard (100/100 pts = full 10%)** via 6 distinct Sarvam APIs (`src/lib/sarvam/*.ts`), 5+ daily commits (Dec 25–30), 2 logged social posts, and 2 Discord community/engineering recognitions.
- **Zero-Friction 30-Second Judge Proof:** Instant isolated courtyard with pre-seeded authentic heirlooms, 4 bundled live Studio samples, live mic & scan upload, and archival indigo **Sarvam Engine X-Ray** drawer.
- **Elder-Accessible Zero-Login Parent Link (`/c/[code]/ghar/[memberSlug]`):** 100% localized in all 11 Indian languages, WCAG AAA (`>= 7.8:1`) contrast, `64px–84px` touch targets, zero menus or typing.

### Non-Goals & Anti-Goals
- **No** password-based SaaS auth, PSTN/WhatsApp Cloud API bot infrastructure, or live phone-call wiretapping.
- **Never** impersonate the user or automate away calling parents.
- **Never** build a generic dark-mode SaaS chatbot UI or fake/mock-only API showcase.
- **Never** let public social-media traffic on Dec 27–29 exhaust free Indus credits before judges evaluate after Dec 30.

---

## 4. Verified Platform Constraints, Hosting & Credit Economics

- **Runtime & Hosting (Confirmed):** Next.js App Router (default **Node.js runtime on Fluid Compute** — never Edge) deployed on **Vercel Hobby** (hard **4.5 MB** request payload cap; every serverless invocation engineered to finish in **<= 8–10s** for Indian 4G/5G reliability).
- **Persistence (Confirmed & Provisioned on Vercel `aangan` — `bom1` Mumbai):**
  - **Production:** **Upstash Redis (`@upstash/redis`)** (`aangan-redis`, `bom1`) + **Vercel Blob (`@vercel/blob`)** (`aangan-media`, `bom1`), lazily initialized inside getters (`getRedis()`, `getBlob()`) reading `UPSTASH_REDIS_REST_URL ?? KV_REST_API_URL` and `UPSTASH_REDIS_REST_TOKEN ?? KV_REST_API_TOKEN` (Vercel's Marketplace Upstash integration injects `KV_REST_API_URL` / `KV_REST_API_TOKEN` by default!), with a fail-loud guard if `VERCEL === "1"` and storage env vars are missing.
  - **Local Dev Fallback:** Zero-config atomic JSON file store (`.data/aangan-store.json`) + local blob route (`/api/local-blob/[...path]`, 404 on Vercel) so `npm run dev` runs cleanly with **only `SARVAM_API_KEY`**.
- **Auto-Isolated Per-Visitor Courtyards (`/c/[code]` + `/c/[code]/ghar/[memberSlug]`):** *(Architect's Call)*
  - `src/app/page.tsx` checks `aangan_courtyard` cookie; if absent, redirects to `GET /api/session/bootstrap` (Route Handler) which clones the 3-member seeded demo into a fresh 8-char URL-safe courtyard code (7-day Redis TTL), sets the `HttpOnly` cookie, and redirects to `/c/[code]`.
  - Concurrent judges never overwrite each other, real uploaded recipes/prescriptions never leak to strangers, and `"Reset My Demo"` resets only that visitor's courtyard.
- **Editable Members & All 11 Languages (Confirmed):**
  - Editable 3 pre-seeded members (**Ma** `hi-IN`, **Appa** `ta-IN`, **Dadi** `bn-IN`) + **Add/Edit Member** across all 11 end-to-end Sarvam languages (`hi-IN`, `ta-IN`, `te-IN`, `bn-IN`, `mr-IN`, `kn-IN`, `ml-IN`, `gu-IN`, `pa-IN`, `od-IN`, `en-IN` — note Odia is **`od-IN`**, NOT `or-IN`).
  - Editable Courtyard Name, Owner Name, and optional Owner Phone/WhatsApp (used on the parent Ghar Link confirmation screen's *"Call directly"* button).
- **Indus Credit Protection & Exact Cost Math (Confirmed — Free Signup Floor = ₹100):**
  - Verified PAYG rates: `saaras:v4` ₹0.49/min (~₹0.20/25s); `sarvam-prism` ₹4/1M in (~₹0.002/call); `sarvam-105b` ₹10/1M in + ₹25/1M out (~₹0.02/call); `Sarvam Extract` `mode: "basic"` ₹1.00/page (`Parse` fallback ₹0.50/page); **`mayura:v1` ₹2.00/1k chars**; **`bulbul:v4-flash` ₹2.00/1k chars**.
  - Per-action cost: Voice Memory **~₹0.93** (`1` unit), Artifact Scan **~₹2.03** (`2` units), Uncached TTS / Translation / Prompt **~₹0.50–0.70** (`1` unit).
  - **Weighted Atomic Redis Quota (`quota:daily:{YYYY-MM-DD}`, TTL 48h + `quota:ip:{sha256}:{hour}`, TTL 2h):** Defaults to **`DAILY_LIVE_CALL_LIMIT=12`** units/day + **`IP_HOURLY_LIMIT=3`** units/hr on a ₹100 free balance (reserving ₹35+ for judging!), env-bumpable to `120` / `10` if ₹1,000 credits are active on Day 1.
  - **Zero-Leak Secret Judge Bypass (`?judge=<JUDGE_BYPASS_TOKEN>`):** Verified in `src/proxy.ts` (or `src/middleware.ts`) via constant-time `crypto.timingSafeEqual`, sets HMAC-signed `HttpOnly; Secure; SameSite=Lax` cookie `aangan_judge`, and immediately `302`-redirects with `?judge=` scrubbed from the URL. Bypasses daily & IP caps cleanly.
  - **Cached Showcase Fallback Mode:** If public daily cap triggers for non-judge traffic, displays a warm parchment notice while keeping all pre-seeded heirlooms, cached `bulbul` audio, X-Ray telemetry, Call Companion, and recorded Studio previews 100% interactive.
- **Append-Only Live Studio Samples vs. Seeded Vault Cards:** *(Architect's Call)*
  - The 3 pre-seeded Heirloom Vault cards hold authentic pre-run Sarvam outputs + full `bbox_norm` & X-Ray telemetry; all live Sarvam executions run append-only via the **4 bundled authentic Studio samples** (2 regional voice clips <=25s + 2 handwritten recipe/prescription `.jpg` scans) plus any live mic/camera input.

---

## 5. Visual Design System ("Sunlit Indian Courtyard / Heirloom Dak Journal")

- **Palette:** Handmade cotton paper canvas `#F6F0E4`, sunlit lime-plaster cards `#FBF7EE`, recessed trays `#EFE6D4`, deep indigo ink `#1A2238` (13.7:1 AAA), kiln terracotta `#B84326` (elder AAA `#942F17`, 7.8:1), turmeric marigold `#C98617` (`#8C5606` text), neem sage `#2B6249` (elder AAA `#1D543C`, 8.7:1), brass structural hairlines `#C8B08A`, archival indigo lithograph X-Ray drawer `#161D30` (`#F4EDE0` chalk text, `#E5A93C` latency, `#6FD3A6` calibrated probability bars).
- **Interactive `bbox_norm` Ink-Glow Colors:** Haldi `#B6740A` (ingredients), Terracotta `#B84326` (steps), Kumkum `#A82B4A` (★ Secret Tip), Neem `#21543D` (medicines/dosage), Indigo `#1A2238` (dates/doctor).
- **Typography:** `Newsreader` (editorial serif display) + `Plus Jakarta Sans` (UI sans) + `JetBrains Mono` (X-Ray telemetry) + **Tiro Indic / Noto Serif Indic** (literary heirloom quotes & postcards) + **Noto Sans Indic** (all 9 Indic scripts for elder-legible Ghar UI). Bundled via `next/font/google` for Latin + Devanagari/Tamil/Bengali; lazy `<link>` injection for the other 7 Indic scripts. Mandatory `[data-script="indic"] { line-height: 1.8; font-size: 1.06em; letter-spacing: 0; }` rule prevents clipped matras.
- **Signature Tactile Motifs:** Subtle cotton-paper fractal noise + warm morning light gradient; perforated Indian Dak postage-stamp language badges (`हिन्दी · HI`); Brass-Line Heartbeat Warmth Rings around Family Circle medallions (steady neem-gold = warm, breathing dashed brass = gentle drift, calm double-pulse terracotta = missing you / call today); Brass-Radio dual-track audio player (`[🎙️ Ma's Voice | ✨ Bulbul Narration]`).

---

## 6. Screen Architecture & Flows

1. **Family Courtyard (`/c/[code]`):**
   - Sticky 56px Courtyard Header (Brand + editable Family/Owner settings + `[● Judge Mode]` indicator when active + `[⚡ Sarvam X-Ray]` toggle) + 42px **1-Click Judge Try Strip** (*Hindi Voice Sample*, *Scan Handwritten Recipe*, *Ma's Ghar Link*, *Reset Courtyard*).
   - **Family Circle Grid (Above the Fold):** Editable cards for Ma, Appa, Dadi (+ Add Member) with Brass Warmth Rings, 3 *"Beyond Khana Khaya"* Call Sparks, `Call Now`, `Ghar Link / QR`, and `Sunday Story Prompt`.
   - **1-Click Live Studio:** Voice Memory tab (29.5s live mic + 2 bundled audio samples + editable Family Dictionary `keyterms` bar up to 50 terms) & Scan Physical Artifact tab (live camera/file upload + 2 bundled handwritten scans + 4-step brass progress bar).
   - **Living Heirloom Vault:** Filterable by Member & `sarvam-prism` category. Features **Living Ink split `bbox_norm` viewer** on scanned artifacts, **3-Script Generational Slider** (`Native` ↔ `Romanized` ↔ `English / 11 langs`), **Brass-Radio Audio Player** (original voice primary; `bulbul:v4-flash` for silent scans/translations), **`🖨️ Living Postcard`** button (disabled on health/Rx), and **`Inspect X-Ray ↗`** link.
   - **Collapsible Sarvam Engine X-Ray Drawer (420px right sheet):** Pipeline latency waterfall, `sarvam-prism` calibrated probability gauges (`category`, `call_urgency`, `unspoken_longing`, `subtle_health_watch`), `saaras:v4` `language_probability` + inline matched `keyterms`, `Sarvam Extract` `job_id` + `extract`/`parse` mode + interactive `bbox_norm` coordinate list.
2. **Parent Zero-Login Ghar Link (`/c/[code]/ghar/[memberSlug]`):**
   - Mobile-first (`360–430px`), zero menus, 100% localized in member's native script across all 11 languages.
   - Top sunlit **Sunday Story Prompt Card** with 64px AAA deep-neem **`Listen` (`bulbul:v4-flash`)** button.
   - Only **two giant AAA buttons**: 84px terracotta **`Tap to Speak`** (up to 29.5s live WAV recorder) and 76px indigo **`Snap a Photo`** (`accept="image/*" capture="environment"`).
   - Warm localized Confirmation Screen with 68px **`Call [OwnerName]`** (`tel:` / `wa.me`) + **`Send Another`**.
3. **Call Companion & 30s Post-Call Debrief Drawer:**
   - Slide-over showing 3 checkable *"Beyond Khana Khaya"* sparks, Neem care reminders (non-medical disclaimer), `tel:` / `wa.me` dial row, and 30s Hinglish/regional voice debrief recorder (plus quick text fallback) that resets drift to `Today` and refreshes next week's sparks.
4. **Living Heirloom Postcard Modal & Public Voice-Card Page (`/p/[postcardToken]`):**
   - Renders letterpress A5 postcard in DOM (HarfBuzz Indic shaping), exports PNG via `html-to-image`, supports `@media print`, WhatsApp share (`wa.me/?text=...`), and embeds a QR code to `/p/[postcardToken]` (30-day Redis snapshot, zero courtyard leakage, instant mobile audio playback).

---

## 7. Verified Sarvam AI Contracts & Hardening Rules

**Universal Auth Header:** Send `api-subscription-key: ${process.env.SARVAM_API_KEY}` across all 6 endpoints. Every module lives under `src/lib/sarvam/` with explicit literal URLs and model IDs for clean code readability and automated hackathon detection.

| Module | Endpoint & Model | Verified Key Parameters & Hardening Rules |
|---|---|---|
| `saaras.ts` | `POST https://api.sarvam.ai/speech-to-text`<br>`model: "saaras:v4"` | Multipart `file` (pure-JS 16kHz mono PCM `.wav` <=29.5s, ~944 KB, zero FFmpeg; `track.stop()` in `finally` prevents iOS earpiece bug), `mode: "transcribe"`, **`language_code: "unknown"`** (unlocks `language_probability`), `keyterms: JSON.stringify(terms)` (<=50 items, <=64 chars). |
| `prism.ts` | `POST https://api.sarvam.ai/v2/systemone`<br>`model: "sarvam-prism"` | Single synchronous call with 4 questions: `category` (`choice`), `call_urgency` (`score` 5-level), `unspoken_longing` (`noul`), `subtle_health_watch` (`noul`). Streamed immediately as Frame 2 ahead of LLM! |
| `mayura.ts` | `POST https://api.sarvam.ai/translate`<br>`model: "mayura:v1"` | JSON `input` (Indic sentence-chunked `/([।॥.?!\n]+)/` <=900 chars), `mode: "modern-colloquial"`, `output_script: null \| "roman" \| "spoken-form-in-native"`, `speaker_gender: "Female" \| "Male"`. **Omit `enable_preprocessing`.** Odia = `"od-IN"`. Cache outputs per `(memoryId, lang, script)`. |
| `bulbul.ts` | `POST https://api.sarvam.ai/text-to-speech`<br>`model: "bulbul:v4-flash"` | **Always pass `model: "bulbul:v4-flash"`** (avoids 50% pricier `v3` default) + **`output_audio_codec: "mp3"`** (8× smaller Blob!). Chunk <=2,500 chars. Verified warm personas (`roopa_hi_companion`, `anand_hi_documentary`, `ishita_hi_devotional`, `simran_en_customer`, plus Day-1 regional speaker map in `voices.ts` with safe fallback). Cache in Redis + Vercel Blob. |
| `doc-ai.ts` | `POST /doc-ai/v1/job/extract` & `/parse`<br>`sarvam-vision-v1` | **Always export `.jpg` (`<=1.2 MB`, `1800px`, EXIF-aware)** — `.webp`/`.gif` rejected! PDFs `<=3.5 MB`. Always `mode: "basic"` (₹1/page) + `Idempotency-Key`. Hobby-safe single-step state machine (`extracting` → optional `parsing_fallback` on sparse/failed → `synthesizing` w/ Redis NX lock → `ready` \| `failed`, 60s ceiling). Guard bounding boxes with `source?.bbox_norm ?? source?.region_norm`. |
| `llm.ts` + `json-repair.ts` | `POST https://api.sarvam.ai/v2/chat/completions`<br>`model: "sarvam-105b"` | **`reasoning_effort: null`** + **`max_tokens: 1500`** (never `max_completion_tokens`!) + `response_format: { type: "json_schema", strict: true }`. 5-stage `json-repair.ts` rescues empty/fenced output with one retry + deterministic fallback so malformed JSON **never** returns HTTP 500. |

### Approaches Summary
We evaluated **Approach A (Web Courtyard + Zero-Install Ghar Link)** vs. **Approach B (Outbound Telephony via Samvaad)** vs. **Approach C (WhatsApp Cloud API Bot)**. Binod selected **Approach A** for maximum solo-dev polish, zero third-party approval blockers, and instant 30-second live browser judging.

---

## 8. What's Left to the Builder

- Exact component implementation details, micro-animation timing curves, and Tailwind v4 utility composition following Section 5 tokens.
- Day-1 live verification (`scripts/smoke-sarvam.ts`) confirming exact `bulbul:v4-flash` REST field keys (`text`/`language_code` vs `inputs`/`target_language_code`), live 11-language persona IDs, and `sarvam-prism` `score`/`legend` response shape before locking `src/lib/sarvam/*`.
- Exact prompt phrasing for `sarvam-105b` JSON schema generation and `Sarvam Extract` recipe/prescription/letter schemas.
- Unit & integration tests (Vitest) covering every deterministic pipeline module and failure mode.
