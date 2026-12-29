# Aangan (आँगन) — Indian Family Call Companion & Living Heirloom Bridge

> **Sarvam AI Year-End Hackathon · Track 06: Call Family More**  
> Aangan never puts an AI bot on the phone with your parents. It pulls you *into* real human phone calls—turning your parents' regional-language voice notes and handwritten recipes, letters, and clinic slips into warm, beyond-*"Khana khaya?"* Call Sparks, interactive Living Ink heirlooms, and printable Living Postcards with scannable voice QR codes.

---

## Sarvam AI 6-Engine Stack Verification

Every single engine below runs live through verified `sarvamai@1.1.25` / REST wire contracts, surfaced transparently in the in-app **Sarvam X-Ray Drawer**:

| # | Sarvam AI Engine | Wire Endpoint / Model | Role in Aangan | Source Module |
|---|---|---|---|---|
| 1 | **Speech-to-Text** | `saaras:v4` (`/speech-to-text`, `mode: "transcribe"`) | Transcribes code-switched regional family voice notes (`<=29.5s` 16kHz PCM WAV) boosted by the editable **Family Dictionary (`keyterms`)** | [`src/lib/sarvam/saaras.ts`](src/lib/sarvam/saaras.ts) |
| 2 | **System-1 Subtext Classifier** | `sarvam-prism` (`/v2/systemone`) | Streams ~48ms emotional subtext (`unspoken_longing`, `subtle_health_watch`, `call_urgency`, `category`) via NDJSON *before* the LLM finishes | [`src/lib/sarvam/prism.ts`](src/lib/sarvam/prism.ts) |
| 3 | **System-2 Reasoning LLM** | `sarvam-105b` (`/v1/chat/completions`) | Synthesizes 3 specific **Beyond "Khana Khaya?" Call Sparks**, warm heirloom summaries, and structured recipes/care cards | [`src/lib/sarvam/llm.ts`](src/lib/sarvam/llm.ts) |
| 4 | **3-Script Generational Translation** | `mayura:v1` (`/translate`) | Bridges Native Script ↔ **Romanized Hinglish/Tanglish/Benglish (`output_script: "roman"`)** ↔ Warm Colloquial English across all 11 Indian languages | [`src/lib/sarvam/mayura.ts`](src/lib/sarvam/mayura.ts) |
| 5 | **Expressive Regional TTS** | `bulbul:v4-flash` (`/text-to-speech`) | Reads Sunday Story Prompts aloud on elders' Ghar Links, narrates heirloom cards, and powers **"Hear Ink Read Aloud"** in 22 regional voices | [`src/lib/sarvam/bulbul.ts`](src/lib/sarvam/bulbul.ts) |
| 6 | **Document Intelligence** | `Sarvam Extract` (`sarvam-vision-v1`) + `Sarvam Parse` fallback | Digitizes handwritten Indian recipes, old letters, and clinic slips with normalized **`bbox_norm` Living Ink overlays** | [`src/lib/sarvam/doc-ai.ts`](src/lib/sarvam/doc-ai.ts) |

---

## Signature Experiences

1. **Live NDJSON System-1 vs System-2 Race:** Record or click a 1-click sample (`Hindi` or `Tamil`) and watch `saaras:v4` transcribe → `sarvam-prism` snap emotional subtext in ~48ms → `sarvam-105b` stream warm Call Sparks.
2. **Living Ink (`bbox_norm`) Recipe & Care Digitizer:** Hover any extracted ingredient, secret tip, or medication to highlight the exact handwritten ink region on the scanned page, and tap **Hear Ink Read Aloud** (`bulbul:v4-flash`).
3. **3-Script Generational Bridge:** Slide any heirloom between **Native Script**, **Romanized (`output_script: "roman"`)** for kids who speak Hindi/Tamil/Bengali but don't read native script fluently, and **Colloquial English** (plus on-demand translation into all 11 Indian languages).
4. **Zero-Login Elder Ghar Link (`/c/[code]/ghar/[memberSlug]`):** 100% localized 11-language mobile experience (`hi-IN`, `ta-IN`, `te-IN`, `bn-IN`, `mr-IN`, `kn-IN`, `ml-IN`, `gu-IN`, `pa-IN`, `od-IN`, `en-IN`) with AAA contrast and 3 giant buttons: **Listen**, **Tap to Speak**, and **Snap a Photo**.
5. **Living Postcard QR (`/p/[token]`):** Printable A5 + downloadable PNG heirloom postcard with a scannable QR code playing your parent's voice. **Privacy Guardrail:** Health & prescription cards are strictly blocked from public postcard minting (`403 HEALTH_CARD_PRIVATE`).

---

## 3-Step Local Setup (Zero-Config Local Mode)

```bash
# 1. Install dependencies
npm install

# 2. Add your Sarvam API key (local JSON + local media storage work automatically without Redis/Blob)
echo "SARVAM_API_KEY=your_sarvam_api_key_here" > .env.local

# 3. Run the app
npm run dev
```

Open `http://localhost:3000` — you are automatically bootstrapped into an isolated, pre-seeded Family Courtyard ready for live voice, scan, Ghar Link, and Living Postcard testing.

### Optional Production Environment Variables (Vercel Hobby · `bom1` Mumbai)

- `SARVAM_API_KEY` — Required for live Sarvam AI calls.
- `KV_REST_API_URL` & `KV_REST_API_TOKEN` (or `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN`) — Upstash Redis persistence.
- `BLOB_READ_WRITE_TOKEN` — Vercel Blob public media storage.
- `JUDGE_BYPASS_TOKEN` — Secret token for `?judge=<TOKEN>` (sets HttpOnly HMAC cookie & scrubs URL via 302 redirect in `src/proxy.ts`).

---

## Verification & Tests

```bash
npx vitest run      # Unit + API integration + privacy guardrail tests
npx tsc --noEmit    # Strict TypeScript check
npm run build       # Production Next.js 16 build
```

## Sample Asset Attribution

All bundled voice and document samples in `public/samples/` are openly licensed (CC BY-SA 4.0) or freshly synthesized fictional demo assets containing zero real PII. Full provenance is documented in [`public/samples/SOURCES.md`](public/samples/SOURCES.md).
