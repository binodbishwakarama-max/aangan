# Aangan (आँगन) — Top 0.1% Win Playbook (Dec 23–30, 2026)

**Deadline (Verified Dec 25):** Dec 25, 12:00 AM IST → **Dec 30, 12:00 AM IST** (**Dec 29 night is the final full day!**).  
**Official Wall Hashtag:** `#SarvamYearEndHackathon` (use in every social post alongside `@SarvamAI` & `@SarvamForDevs`).  
**Hackathon Credits (Verified):** **1,000 credits** on Indus (`dashboard.sarvam.ai`).  

Companion operational, marketing, teammate, demo-video, and forensic API playbook for [2026-12-23-aangan-design.md](file:///Users/binod/survamaihackthon/docs/superpowers/specs/2026-12-23-aangan-design.md) and [2026-12-25-aangan-prep-kit.md](file:///Users/binod/survamaihackthon/docs/superpowers/specs/2026-12-25-aangan-prep-kit.md).

---

## 1. Pre-Sprint Checklist (Dec 23–24 — Zero Code Committed Yet!)

Keep Dec 23–24 strictly for local planning, registration, and authentic sample gathering so the public GitHub repository opens cleanly on **Dec 25** for an airtight 5-day build streak.

### A. Accounts & Registration Hygiene (MUST Finish Before Dec 25)
- [ ] **Luma Team Registration:** Binod + every teammate (max 4 total) registers individually on Luma using the **exact same spelling & casing** for Team Name (e.g., `Team Aangan`).
- [ ] **Sarvam Discord:** Every teammate joins Sarvam's official Discord and generates a Track 06 (*Call Family More*) pass/card from the **Sarvam Year-End Hackathon Studio**.
- [ ] **Indus API Key & Credit Check:** Binod logs into `indus.sarvam.ai` / `dashboard.sarvam.ai`, creates `SARVAM_API_KEY`, and checks exact credit balance (**₹100 standard free floor vs. ₹1,000 promo** → determines `DAILY_LIVE_CALL_LIMIT=12` vs `120`).
- [ ] **Vercel Hobby Storage:** Create an empty Vercel project and attach **Upstash Redis** + **Vercel Blob** from Vercel Storage (2 minutes) so `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, and `BLOB_READ_WRITE_TOKEN` are ready for Dec 25.
- [ ] **Git Author Check:** Confirm `git config user.email` on Binod's machine matches the exact GitHub email tied to Luma registration before the very first commit on Dec 25.

### B. Authentic Teammate Asset Pack (Deliver by Dec 24, 6:00 PM IST)
*Real Indian voices and real handwritten ink beat synthetic samples 100× over. Strictly ZERO real medical PII!*
- [ ] **Audio #1 — Ma's Hindi/Hinglish Voice Note (`18–24s`, `.wav`/`.m4a`, natural home acoustics):**
  - Warm mother/aunt voice saying: *"Koi baat nahi beta, tu office mein busy hoga... aaj thand badh gayi thi toh maine Bua ji wala gajar halwa banaya. Papa ka Telma-40 khatam hone wala hai, aur haan, Dhanbad se chachi ka phone aaya tha. Jab time mile call karna."*
  - *Why this exact script wins:* Simultaneously proves **`saaras:v4` `keyterms`** (`Bua ji`, `gajar halwa`, `Telma-40`, `Dhanbad`) + **`sarvam-prism` `unspoken_longing`** + **`subtle_health_watch`** + **`call_today`**!
- [ ] **Audio #2 — Appa or Dadi's Tamil / Bengali / Marathi Voice Note (`18–24s`):**
  - Warm regional story or kitchen memory with 2–3 distinct regional terms (proves true pan-Indian multilingual mastery beyond Hindi).
- [ ] **Image #1 — Real Handwritten Indian Recipe Page (`artifact-recipe-hi.jpg`):**
  - Handwrite a clean 1-page family recipe (*Winter Gajar Halwa* or *Aam Achar*) in dark blue/black ballpoint pen on lined paper: clear heading, 4–5 ingredients, 3 short steps, and a starred margin **"★ Secret Tip"**. Photograph flat top-down in bright daylight so `Sarvam Extract` `bbox_norm` boxes snap with razor precision.
- [ ] **Image #2 — Fictional Indian Clinic Slip / Care Note (`artifact-rx-en-hi.jpg`, NO real PII!):**
  - Handwrite a realistic *fictional* prescription: Patient *"Ramesh Sharma"*, Doctor *"Dr. Deshmukh"*, Meds *"Tab Telma 40mg — 1-0-0"*, *"Cap Vit D3 60K — Weekly Sun"*, *"Follow-up: Jan 15"*.
- [ ] **11-Language Ghar UI Audit:** Native-speaking teammates/friends review the ~15 short elder-facing labels across `hi-IN`, `ta-IN`, `te-IN`, `bn-IN`, `mr-IN`, `kn-IN`, `ml-IN`, `gu-IN`, `pa-IN`, `od-IN`, `en-IN`.

---

## 2. 100/100 Live Leaderboard Guarantee Matrix (Dec 25–30)

*Live Leaderboard = 10% of Final Score (mandatory table stakes + early organizer visibility); Judges' Manual Review = 90%.*

| Category | Max Pts | Exact Playbook & Traps to Avoid |
| :--- | :---: | :--- |
| **Progress** | **25** | • **Dec 25 (5 pts):** Fresh public GitHub repo with live working Sarvam API calls.<br>• **Dec 27 (15 pts):** Live Vercel Hobby URL with Voice + Extract + Ghar Link working.<br>• **Dec 29–30 (25 pts):** Submit ≥4 hours before deadline with public repo, 3-step `README.md`, live URL (`?judge=<TOKEN>` ONLY in private submission form!), and 90s demo video. |
| **Build with Sarvam** | **30** | • **10 pts × 3 products** verified via public repo scan.<br>• Keep **6 explicit literal Sarvam modules** under `src/lib/sarvam/` (`saaras.ts`, `prism.ts`, `llm.ts`, `mayura.ts`, `bulbul.ts`, `doc-ai.ts`) with un-obfuscated `https://api.sarvam.ai/...` URLs and model IDs + top-of-README **"Sarvam Stack Verification Table"** linking directly to each file. |
| **Build Streak** | **15** | • **3 pts/day × 5 days.** Push ≥2 real commits between **10:00 AM and 10:00 PM IST** every single day from **Dec 25 through Dec 30** (covers both IST and UTC boundaries safely!). |
| **Social Sharing** | **20** | • **10 pts × 2 posts** tagging `@SarvamAI`, `@SarvamForDevs`, and **`#SarvamYearEndHackathon`** (appears on official wall!).<br>• **CRITICAL:** Submit BOTH post URLs into Sarvam's official social tracking form within 10 minutes of posting! |
| **Discord Community** | **10** | • **5 pts × 2 organizer recognitions:** Day 2–3 peer helper snippet + Day 4 engineer-grade Sarvam stack field report (templates below). |

---

## 3. Viral Social Posts & Discord Playbook

### Post #1 — Day 3 (Dec 27, 6:30 PM IST): *"25s Tech + Heart Teaser"*
- **Assets:** Native 25s screen clip (sound ON, captions burned in: `bbox_norm` ink glow → 3-Script Slider → live 48ms `sarvam-prism` Subtext Pulse racing ahead of `sarvam-105b`) + Track 06 **Hackathon Studio** card.
- **Draft Copy:**
  > Most calls home collapse into 45 seconds of *"Khana khaya? Sab theek?"*
  >
  > For the @SarvamAI Year-End Hackathon (Track 06: Call Family More), I'm building **Aangan (आँगन)** — turning parents' regional voice notes & handwritten recipe notebooks into living bilingual heirlooms.
  >
  > What @SarvamForDevs's stack just unlocked in 25 seconds:
  > • `Sarvam Extract` `bbox_norm` glowing over Ma's exact handwritten Hindi ink
  > • `mayura:v1` 3-script bridge (Native ↔ Hinglish ↔ Warm English)
  > • `sarvam-prism` sensing unspoken longing in **~48ms** before `sarvam-105b` finishes writing Call Sparks
  >
  > Zero login for parents—just one WhatsApp link in 11 Indian languages. Day 3 preview: [public Vercel URL] 👇

### Post #2 — Day 5 (Dec 29 evening / Dec 30 AM): *"90s Launch + Fridge-Scannable Postcard"*
- **Assets:** Full 90s demo video + **high-res Aangan Living Postcard PNG** (in reply/carousel) with a real scannable QR code playing Ma's voice on `/p/[token]`.
- **Draft Copy:**
  > Indian parents almost never say *"I miss you, please call me."*
  > They say *"Koi baat nahi beta, tu busy hoga… bas gajar halwa banaya tha."*
  >
  > We shipped **Aangan (आँगन)** for @SarvamAI's Year-End Hackathon (Track 06 · Call Family More).
  >
  > Never AI calling your parents *for* you — sovereign Indian AI pulling you back into real calls:
  > 1. Zero-login vernacular "Ghar Link" in 11 Indian languages (`bulbul:v4-flash`)
  > 2. `saaras:v4` + Family Dictionary `keyterms` (actually gets dishes, meds & nicknames right)
  > 3. ~48ms `sarvam-prism` Subtext Pulse catching unspoken longing & care cues ahead of `sarvam-105b` Call Sparks
  > 4. `Sarvam Extract` Living Ink (`bbox_norm`) + `mayura:v1` 3-Script Generational Bridge
  > 5. **Try it:** Scan the QR on Ma's recipe postcard below to hear her voice 🎙️
  >
  > Live Courtyard: [public Vercel URL] | Open-source: [GitHub URL]
  > Built with @SarvamForDevs 🪔

### Discord Community Plan (10/10 Pts + Engineer Mindshare)
1. **Day 2–3 (Peer Unblocker):** Share a concise TypeScript gist in Discord dev chat covering (a) Vercel Hobby async start-and-poll wrapper + `bbox_norm` React overlay math for `Sarvam Extract`, and (b) Indic-punctuation sentence chunker (`/([।॥.?!\n]+)/`) for `mayura:v1`'s 1,000-char limit. Help 2–3 builders debug live issues.
2. **Day 4 (Engineer Field Report):** Post `[Track 06 Field Report] Real-world latency & accuracy notes from chaining sarvam-prism + saaras:v4 keyterms + Sarvam Extract bbox_norm` citing measured numbers from Binod's actual live runs:
   - `sarvam-prism` System-1 (~48ms) vs `sarvam-105b` System-2 latency delta on implicit Hinglish parental understatement, plus DX suggestion for per-question latency metadata.
   - `saaras:v4` before/after `keyterms` accuracy on regional dishes/meds (`gajar halwa`, `Telma-40`, `Bua ji`), asking whether matched-keyterm token spans are planned natively.
   - `Sarvam Extract` `bbox_norm` vs `region_norm` accuracy on real ballpoint Devanagari notebook pages + how `Sarvam Parse` fallback rescued freeform notes, suggesting an optional fast sync single-page path for mobile consumer apps.

---

## 4. Second-by-Second 90-Second Demo Video Storyboard

*Audio mix: Warm solo acoustic/tanpura drone at `-24 LUFS`, VO at `-14 LUFS`, dipping to `-32 LUFS` whenever Mom's real voice or `bulbul:v4-flash` plays. Shoot desktop at `1440×900` (`?judge=<TOKEN>` URL, bookmarks hidden) + real phone capture for Ghar Link & Postcard QR scan.*

| Time | Visual / Action | Voiceover & Live Audio |
| :--- | :--- | :--- |
| **0:00–0:06** | Cotton-paper title fade + soft phone ringback wave. | **[SFX: 1 soft ring] Mom (warm Hindi):** *"Beta, khana khaya?"* **VO:** *"Every Indian away from home knows the 45-second 'Khana khaya?' trap—we run out of threads while our parents' stories stay locked in regional speech and fading paper."* |
| **0:06–0:14** | Crossfade to **Aangan (`/c/[code]`)**. Glide across Ma (हिन्दी), Appa (தமிழ்), Dadi (বাংলা). Ma's terracotta brass ring gives one quiet heartbeat pulse. | **VO:** *"Meet **Aangan** — a multilingual Family Call Companion powered by all 6 Sarvam AI engines. Never AI calling your mom for you—sovereign AI pulling you back to real calls."* |
| **0:14–0:25** | Split-screen: real phone on **Ma's Ghar Link** (`/ghar/ma`, 100% Hindi, giant 80px AAA buttons). Tap giant neem **सुनिए** → hear `bulbul:v4-flash` Hindi prompt → tap giant terracotta **बोलिए** (or run live Hindi voice sample). | **[LIVE `bulbul:v4-flash`]:** *"माँ, सर्दियों वाले गाजर के हलवे का खास टिप बताइए?"* **VO:** *"Zero login, zero app install. Ma hears your Sunday prompt via **Bulbul v4-flash** and replies naturally in Hindi."* |
| **0:25–0:33** | Watch progressive NDJSON stream live! `saaras:v4` highlights `"Bua ji"` & `"Telma-40"`; **`sarvam-prism` snaps in ~48ms** (`Unspoken Longing: 91%`, `Call Tonight`) *before* `sarvam-105b` finishes! Slide **3-Script Bridge**: `हिन्दी` → `Hinglish` → `English`. | **VO:** *"**Saaras v4** nails family keyterms. **Sarvam Prism** catches unspoken longing in under 100 milliseconds—before **Sarvam-105B** finishes writing sparks. **Mayura** bridges native script, Hinglish, and English."* |
| **0:33–0:53** | Click **Scan Handwritten Recipe** in Studio → watch 4-step brass progress (`2×` subtle ramp w/ real `7.4s` badge). **HERO SHOT:** Hover extracted Ingredients & ★ Secret Tip → haldi/kumkum **`bbox_norm` boxes glow directly over Ma's handwritten Hindi ink**! Switch to Tamil + play 2.5s `bulbul:v4-flash`. | **VO:** *"**Sarvam Extract** grounds every ingredient and secret tip directly on Ma's handwritten ink via normalized bounding boxes—and translates or narrates it across all 11 Indian languages."* **[2.5s LIVE Tamil `bulbul:v4-flash`]** |
| **0:53–1:12** | Click **`Call Ma Now`** → Call Companion Drawer shows 3 `sarvam-105b` Sparks + Neem care note. Check off 2 sparks → record 10s Hinglish debrief → Ma's warmth ring turns calm golden-neem with 3 fresh sparks! | **VO:** *"Everything leads to **Call Ma Now**. **Sarvam-105B** gives you real conversation threads—hang up, drop a 15-second Hinglish debrief, and next Sunday's sparks are ready."* |
| **1:12–1:20** | Click **`🖨️ Living Postcard`** → museum-grade Dak Postcard opens → point real phone camera at QR code on screen → `/p/[token]` opens and plays Ma's voice! | **VO:** *"Every recipe becomes a printable **Living Postcard**—scan the QR off your kitchen fridge to hear Ma's voice forever."* |
| **1:20–1:30** | Dissolve to full sunlit Courtyard (all 3 brass rings calm golden-neem) → end card **`Aangan · आँगन`** + all 6 Sarvam engines + Live URL. | **[Quiet Mom audio]:** *"चलो, फिर रविवार को बात करते हैं, बेटा..."* *(1.5s pause)* **VO:** *"Aangan. Because 'khana khaya?' should only be the beginning."* |

---

## 5. Forensic Sarvam Dec 2026 API Reference & Day-1 Smoke-Test Cheat-Sheet

| Endpoint | Verified Details & Critical Gotchas |
| :--- | :--- |
| **Auth Header** | **`api-subscription-key: ${SARVAM_API_KEY}`** universally across all 6 endpoints (`Bearer` is rejected on STT/TTS/Translate/Doc-AI). |
| **`saaras:v4`** (`POST /speech-to-text`) | `multipart/form-data`: `file` (16kHz mono `.wav`, max **29.5s** safety cap), `model="saaras:v4"`, `mode="transcribe"`, **`language_code="unknown"`** (required to return `language_probability`), `keyterms=JSON.stringify([...])` (<=50 items, <=64 chars). Rate: **₹0.49/min**. |
| **`sarvam-prism`** (`POST /v2/systemone`) | Sync JSON: `{ model: "sarvam-prism", state, questions }` (`choice`, `score`, `noul`). Verify on Day 1 whether `score.probabilities` keys are `"0".."4"` or label strings. Rate: **₹4/1M in (~₹0.002/call)**. |
| **`sarvam-105b`** (`POST /v2/chat/completions`) | Use **`reasoning_effort: null`** + **`max_tokens: 1500`** (NOT `max_completion_tokens`) + `response_format: { type: "json_schema", strict: true }`. Rate: **₹10/1M in, ₹25/1M out (~₹0.02/call)**. |
| **`mayura:v1`** (`POST /translate`) | Max **1,000 chars** (chunk on `/([।॥.?!\n]+)/` <=900 chars). Params: `mode: "modern-colloquial"`, `output_script: null \| "roman" \| "spoken-form-in-native"`, `speaker_gender: "Female" \| "Male"`. **Omit `enable_preprocessing`.** Odia = **`"od-IN"`**. Rate: **₹2.00/1k chars**. |
| **`bulbul:v4-flash`** (`POST /text-to-speech`) | **Must pass `model: "bulbul:v4-flash"`** + **`output_audio_codec: "mp3"`**. Smoke-test REST keys (`text`/`language_code` vs legacy `inputs`/`target_language_code`) + send `"speaker":"__list__"` once on Day 1 to dump the live 11-language persona catalog. Verified warm IDs: `roopa_hi_companion`, `kavya_hi_conversational`, `anand_hi_documentary`, `ishita_hi_devotional`, `simran_en_customer`, `shubh_enhi_ads`. Rate: **₹2.00/1k chars**. |
| **`Sarvam Extract` / `Parse`** (`/doc-ai/v1/job/*`) | Always upload `.jpg` (`<=1.2 MB`) or `.pdf` (`<=3.5 MB`) — **`.webp`/`.gif` rejected**. Always `mode="basic"` (**₹1.00/page**; Parse fallback **₹0.50/page**). Treat `"partially_completed"` as usable. Guard boxes with `source?.bbox_norm ?? source?.region_norm`. |

### Credit Budget Table (Check `dashboard.sarvam.ai` on Dec 25 Morning!)
- **Weighted Units:** Voice Memory / Debrief = `1` (~₹0.93) · TTS / Translation / Prompt = `1` (~₹0.50–0.70) · Artifact Scan = `2` (~₹2.03).
- **If Balance = ₹100 (Standard Free):** Set `DAILY_LIVE_CALL_LIMIT=12`, `IP_HOURLY_LIMIT=3` (reserves ₹35+ for `?judge=<TOKEN>` & QA!).
- **If Balance = ₹1,000 (Promo / Top-Up):** Set `DAILY_LIVE_CALL_LIMIT=120`, `IP_HOURLY_LIMIT=10`.
