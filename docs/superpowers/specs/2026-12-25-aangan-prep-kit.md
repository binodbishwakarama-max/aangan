# Aangan (आँगन) — Day-1 Research & Ready-to-Build Prep Kit (Dec 25, 2026)

> **Status:** Planning & prep only — zero product code written yet. Every prompt, schema, copy string, and schedule adjustment below is locked and ready so coding flies at 3× speed the moment you say **"Start Day 1"**.

---

## 1. Critical Dec 25 Live Research Updates (Caught Before Coding!)

| Finding | Impact on Our Build & Win Strategy |
| :--- | :--- |
| **🚨 REAL DEADLINE: Dec 30, 12:00 AM IST** | **Dec 29 (11:59 PM IST) is the FINAL night to submit** — not Dec 30 evening! Hard feature freeze moves to **Dec 29, 3:00 PM IST**, final submit by **Dec 29, 8:00 PM IST** (4-hour safety buffer). |
| **🎉 1,000 Hackathon Credits Verified** | Registered hackathon participants get **1,000 credits** on Indus (`dashboard.sarvam.ai`). Confirm exact balance in your dashboard: at 1,000 credits we set `DAILY_LIVE_CALL_LIMIT=120`, `IP_HOURLY_LIMIT=10` (still reserving ₹200+ for `?judge=`!). |
| **🏷️ Official Wall Hashtag: `#SarvamYearEndHackathon`** | Adding **`#SarvamYearEndHackathon`** alongside `@SarvamAI` and `@SarvamForDevs` puts our posts directly on Sarvam's official hackathon wall! |
| **🚨 Odia `bulbul:v4-flash` Tag Quirk** | `language_code` is **`od-IN`**, while Odia persona speaker IDs embed **`_or_`** (not `_od_`). Verified `v4-flash` catalog coverage: Telugu (`te-IN`: 13 voices), Kannada (`kn-IN`: 10), Tamil (`ta-IN`: 9), Marathi (`mr-IN`: 8), Bengali (`bn-IN`: 3), plus Hindi, English, Gujarati, Punjabi, Malayalam, Odia. |
| **Local Machine Readiness Check (Verified)** | `node v26.13.1` · `npm 11.20.0` · **`/opt/homebrew/bin/ffmpeg` installed** (ready to normalize teammate phone memos to crisp 16kHz mono `.wav`) · Git author: `Binod Bishwakarma <binodbishwakarama@gmail.com>` (confirm this email matches GitHub & Luma!). |
| **Missing Item Before UI Polish** | `/Users/binod/survamaihackthon/raw-samples/` does not exist yet — teammates must drop the 4 authentic assets there before Day 3/4. |

---

## 2. Adjusted 4.5-Day Master Schedule (Ends Dec 29, 8:00 PM IST!)

| Window (IST) | Engineering Target | Leaderboard & Ops Target |
| :--- | :--- | :--- |
| **Day 1 — Dec 25 (Afternoon–Night)** | Create fresh public GitHub repo → scaffold Next.js + `sarvamai` → run `scripts/smoke-sarvam.ts` (capture live `bulbul:v4-flash` 11-lang speaker IDs + verify `prism` / `Extract` shapes) → build **Tasks 1–4** (Storage, Quota, Judge Bypass, all 6 Sarvam wrappers + unit tests) | Checkpoint 1 submitted ✅ · **Build Streak #1** · **"Started" 5 pts** (public repo calling real Sarvam APIs) |
| **Day 2 — Dec 26** | Build **Tasks 5–7**: NDJSON Voice Stream (`prism` ~48ms race!) + Async `Extract` State Machine + Zero-FFmpeg WAV Recorder + Sunlit Courtyard UI, Family Circle, **Living Ink `bbox_norm`**, **3-Script Bridge**, Brass-Radio Player, Indigo X-Ray Drawer | **Build Streak #2** · Drop teammate iOS/Android test note · Post **Discord Peer Helper Gist** (#1 of 2) |
| **Day 3 — Dec 27** | Build **Tasks 8–9**: 1-Click Live Studio + 4-Step Extract Progress + Family Dictionary (`keyterms`) + **11-Language Elder Ghar Link** + Sunday Story Prompt modal → **Deploy Live on Vercel (`bom1`)** | **Build Streak #3** · **"Building" 15 pts** · **Social Post #1 (10 pts)** w/ `#SarvamYearEndHackathon` + log URL! · Real parent phone test |
| **Day 4 — Dec 28** | Build **Tasks 10–11**: Call Companion & 30s Post-Call Debrief Drawer + **Living Postcard QR (`/p/[token]`)** w/ health privacy lock + process teammate's 4 real assets into `public/samples/` & `seed.ts` | **Build Streak #4** · **Discord Field Report** (#2 of 2 = **10/10 pts**) · Teammate clean-laptop README & QR scan audit |
| **Day 5 — Dec 29 (HARD CUTOFF 11:59 PM IST!)** | **9:00 AM–2:00 PM:** Task 12 Playwright E2E + mobile Indic QA + secret scan + final `README.md` Stack Table<br>**3:00 PM:** Feature freeze!<br>**3:00–6:30 PM:** Record/edit **90s Demo Video**<br>**7:00–8:00 PM:** Final submit (`?judge=<TOKEN>` Demo URL) + **Social Post #2** + log URL! | **Build Streak #5 (15/15)** · **"Shipped" (25/25)** · **Social (20/20)** · **Build w/ Sarvam (30/30)** · **100/100 Locked 4h Early!** |

---

## 3. Exact `Sarvam Extract` JSON Schemas (Drop-In Ready for `src/lib/sarvam/doc-ai.ts`)

Always submit with **`mode: "basic"`** (₹1.00/page) and **`output_format: "json"`**. Keep schemas flat and descriptive so `annotations.*.sources[].bbox_norm` maps cleanly to individual handwritten lines!

### A. Handwritten Recipe Schema (`artifactKind: "recipe"`)
```json
{
  "type": "object",
  "properties": {
    "dish_name": { "type": "string", "description": "Title or name of the dish exactly as written" },
    "ingredients": {
      "type": "array",
      "description": "Each ingredient line with quantity as written",
      "items": { "type": "string" }
    },
    "steps": {
      "type": "array",
      "description": "Cooking steps or method in reading order",
      "items": { "type": "string" }
    },
    "secret_tip": { "type": "string", "description": "Any starred tip, special note, margin hint, or family trick" },
    "attribution": { "type": "string", "description": "Whose recipe this is if mentioned, e.g. Bua ji or Nani" }
  }
}
```

### B. Fictional Care Note / Prescription Schema (`artifactKind: "prescription"`)
```json
{
  "type": "object",
  "properties": {
    "doctor_or_clinic": { "type": "string", "description": "Doctor name and/or clinic name" },
    "date": { "type": "string", "description": "Date written on the note" },
    "medications": {
      "type": "array",
      "description": "Each prescribed medicine line including strength, dosage pattern (e.g. 1-0-0), and timing",
      "items": { "type": "string" }
    },
    "care_advice": {
      "type": "array",
      "description": "Non-medicine lifestyle or home-care instructions",
      "items": { "type": "string" }
    },
    "follow_up_date": { "type": "string", "description": "Next follow-up visit date or test reminder" }
  }
}
```

### C. Family Letter / Old Note Schema (`artifactKind: "letter"`)
```json
{
  "type": "object",
  "properties": {
    "salutation": { "type": "string", "description": "Opening greeting or recipient name" },
    "date_or_place": { "type": "string", "description": "Date, year, or city/village written on the letter" },
    "body_text": { "type": "string", "description": "Main handwritten text in original language" },
    "people_and_places": {
      "type": "array",
      "description": "Names of relatives, friends, or hometown places mentioned",
      "items": { "type": "string" }
    },
    "signed_by": { "type": "string", "description": "Closing name or signature" }
  }
}
```

---

## 4. Exact `sarvam-prism` 4-Question Subtext Rubric (`POST /v2/systemone`)

Evaluates **Indian parental understatement** in a single ~44–90ms zero-output-token pass:

```json
{
  "model": "sarvam-prism",
  "questions": {
    "category": {
      "type": "choice",
      "instructions": "Classify the primary theme of this Indian family voice note, call debrief, or scanned handwritten document.",
      "criteria": {
        "story": "Personal family memory, relative update, childhood anecdote, festival reflection, or letter",
        "recipe": "Cooking instructions, dish name, ingredients, or kitchen tip",
        "health_care": "Medicine, prescription, refill, symptom, knee/BP/sugar pain, doctor visit, or follow-up check",
        "everyday_checkin": "Simple routine greeting, weather update, or short everyday check-in"
      }
    },
    "call_urgency": {
      "type": "score",
      "instructions": "Rate how soon the adult child should call this family member back based on emotional warmth, longing, elapsed days since last call, or care cues.",
      "criteria": ["relaxed", "warm_soon", "this_week", "call_today", "urgent_care"]
    },
    "unspoken_longing": {
      "type": "noul",
      "instructions": "Does the speaker subtly miss their child, feel lonely, or soften a wish to talk/visit (including classic Indian understatement like 'koi baat nahi, tu busy hoga' or 'jab time mile call karna')?"
    },
    "subtle_health_watch": {
      "type": "noul",
      "instructions": "Is a health symptom, fatigue, pain, medicine refill, doctor visit, or care reminder tucked casually inside this message?"
    }
  }
}
```

---

## 5. Exact `sarvam-105b` System Prompt Pack (`src/lib/sarvam/llm.ts`)

Use **`reasoning_effort: null`**, **`max_tokens: 1500`**, **`temperature: 0.4`**, and **`response_format: { type: "json_schema", strict: true, ... }`**:

> **System Prompt:**
> You are **Aangan**, a deeply empathetic, culturally fluent Indian family memory archivist. You help adult children living away from home move beyond the repetitive 45-second *"Khana khaya? Sab theek?"* call into warm, specific, loving conversations.
>
> Given a family member's profile, their recent voice note or scanned handwritten artifact (original + English translation), `sarvam-prism` emotional subtext scores, and up to 3 previous memories, return **strict JSON** with:
> - `heirloomTitle`: warm, evocative English title (<= 7 words, e.g. *"Bua ji's Winter Gajar Halwa"*)
> - `heirloomTitleNative`: warm title in the member's native script (or same if English)
> - `warmSummary`: 2 concise, tender sentences preserving emotional nuance — never clinical or robotic. Never give medical advice; if medicines appear, frame them strictly as friendly family check-ins (*"check if Papa picked up his refill"*).
> - `extractedHighlights`: 3–5 short pills naming real people, dishes, places, dates, or care items.
> - `updatedCallSparks`: **EXACTLY 3** specific, open-ended *"Beyond Khana Khaya?"* questions for the next phone call — each tied directly to a concrete detail from this memory or past threads (never generic like *"Ask how their week was"*).
> - `narrationScript`: heartfelt spoken summary (`<= 450` chars) written naturally to be read aloud by `bulbul:v4-flash`.

---

## 6. Complete 11-Language Elder Ghar Link Copy Sheet (Ready for Native QA!)

All 15 short UI strings for `/c/[code]/ghar/[memberSlug]` — **zero English clutter** on parent phones! *(Have native-speaking friends glance over any language you demo live.)*

| Key | `en-IN` | `hi-IN` (Hindi) | `ta-IN` (Tamil) | `bn-IN` (Bengali) |
| :--- | :--- | :--- | :--- | :--- |
| `greeting` | Hello | नमस्ते | வணக்கம் | নমস্কার |
| `promptLabel` | Sunday Question | रविवार का सवाल | ஞாயிறு கேள்வி | রবিবারের প্রশ্ন |
| `listen` | Listen | सुनिए | கேளுங்கள் | শুনুন |
| `stop` | Stop | रोकें | நிறுத்து | থামান |
| `speakBtn` | Tap to Speak | बोलकर भेजें | பேசி அனுப்பு | বলে পাঠান |
| `speakSub` | Hold nothing — tap & talk (30s) | दबाएँ और 30 सेकंड बोलें | தட்டி 30 நொடி பேசுங்கள் | ট্যাপ করে ৩০ সেকেন্ড বলুন |
| `photoBtn` | Snap a Photo | कागज़ की फोटो खींचें | படம் எடுங்கள் | ছবির / কাগজের ছবি তুলুন |
| `photoSub` | Recipe, letter or note | नुस्खा, चिट्ठी या रेसिपी | குறிப்பு, கடிதம், மருந்து சீட்டு | রেসিপি, চিঠি বা প্রেসক্রিপশন |
| `listening` | Listening... | सुन रहे हैं... | கேட்கிறோம்... | শুনছি... |
| `stopAndSend` | Stop & Send | रोकें और भेजें | நிறுத்தி அனுப்பு | থামিয়ে পাঠান |
| `cancel` | Cancel | रद्द करें | ரத்து | বাতিল |
| `sending` | Sending safely... | सुरक्षित भेज रहे हैं... | பாதுகாப்பாக அனுப்புகிறோம்... | নিরাপদে পাঠানো হচ্ছে... |
| `sentTitle` | Sent to Aangan! | आँगन में सुरक्षित पहुँच गया! | ஆங்கனில் பாதுகாப்பாக சேர்ந்தது! | আঙিনায় পৌঁছে গেছে! |
| `callNow` | Call Now | अभी कॉल करें | இப்போது அழைக்கவும் | এখনই কল করুন |
| `sendAnother` | Send Another | एक और संदेश भेजें | இன்னொன்று அனுப்பு | আরেকটি পাঠান |

| Key | `mr-IN` (Marathi) | `te-IN` (Telugu) | `kn-IN` (Kannada) | `ml-IN` (Malayalam) |
| :--- | :--- | :--- | :--- | :--- |
| `greeting` | नमस्कार | నమస్కారం | ನಮಸ್ಕಾರ | നമസ്കാരം |
| `promptLabel` | रविवारचा प्रश्न | ఆదివారం ప్రశ్న | ಭಾನುವಾರದ ಪ್ರಶ್ನೆ | ഞായറാഴ്ച ചോദ്യം |
| `listen` | ऐका | వినండి | ಕೇಳಿ | കേൾക്കൂ |
| `stop` | थांबा | ఆపండి | ನಿಲ್ಲಿಸಿ | നിർത്തൂ |
| `speakBtn` | बोलून पाठवा | మాట్లాడి పంపండి | ಮಾತನಾಡಿ ಕಳುಹಿಸಿ | സംസാരിച്ച് അയയ്ക്കൂ |
| `speakSub` | दाबा आणि ३० सेकंद बोला | నొక్కి 30 సెకన్లు మాట్లాడండి | ಒತ್ತಿ 30 ಸೆಕೆಂಡ್ ಮಾತನಾಡಿ | അമർത്തി 30 സെക്കൻഡ് സംസാരിക്കൂ |
| `photoBtn` | कागदाचा फोटो काढा | ఫోటో తీయండి | ಫೋಟೋ ತೆಗೆಯಿರಿ | ഫോട്ടോ എടുക്കൂ |
| `photoSub` | रेसिपी, पत्र किंवा चिठ्ठी | వంటకం, లేఖ లేదా చీటీ | ಅಡುಗೆ, ಪತ್ರ ಅಥವಾ ಚೀಟಿ | പാചകക്കുറിപ്പ്, കത്ത്, കുറിപ്പ് |
| `listening` | ऐकत आहोत... | వింటున్నాము... | ಕೇಳುತ್ತಿದ್ದೇವೆ... | കേൾക്കുന്നു... |
| `stopAndSend` | थांबा आणि पाठवा | ఆపి పంపండి | ನಿಲ್ಲಿಸಿ ಕಳುಹಿಸಿ | നിർത്തി അയയ്ക്കൂ |
| `cancel` | रद्द करा | రద్దు | ರದ್ದು | റദ്ദാക്കൂ |
| `sending` | सुरक्षित पाठवत आहोत... | సురక్షితంగా పంపుతున్నాం... | ಸುರక్షిತವಾಗಿ ಕಳುಹಿಸುತ್ತಿದ್ದೇವೆ... | സുരക്ഷിതമായി അയയ്ക്കുന്നു... |
| `sentTitle` | आंगणात सुरक्षित पोहोचले! | ఆంగన్‌కు సురక్షితంగా చేరింది! | ಆಂಗನ್‌ಗೆ ತಲುಪಿದೆ! | ആംഗനിൽ സുരക്ഷിതമായി എത്തി! |
| `callNow` | आता कॉल करा | ఇప్పుడే కాల్ చేయండి | ಈಗ ಕರೆ ಮಾಡಿ | ഇപ്പോൾ വിളിക്കൂ |
| `sendAnother` | अजून एक पाठवा | మరొకటి పంపండి | ಇನ್ನೊಂದು ಕಳುಹಿಸಿ | മറ്റൊന്ന് അയയ്ക്കൂ |

| Key | `gu-IN` (Gujarati) | `pa-IN` (Punjabi) | `od-IN` (Odia) |
| :--- | :--- | :--- | :--- |
| `greeting` | નમસ્તે | ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ | ନମସ୍କାର |
| `promptLabel` | રવિવારનો સવાલ | ਐਤਵਾਰ ਦਾ ਸਵਾਲ | ରବିବାରର ପ୍ରଶ୍ନ |
| `listen` | સાંભળો | ਸੁਣੋ | ଶୁଣନ୍ତୁ |
| `stop` | રોકો | ਰੋਕੋ | ବନ୍ଦ କରନ୍ତୁ |
| `speakBtn` | બોલીને મોਕલો | ਬੋਲ ਕੇ ਭੇਜੋ | କହି ପଠାନ୍ତୁ |
| `speakSub` | દબાવો અને ૩૦ સેકન્ડ બોલો | ਦਬਾਓ ਤੇ 30 ਸਕਿੰਟ ਬੋਲੋ | ଚାପି ୩୦ ସେକେଣ୍ଡ କୁହନ୍ତୁ |
| `photoBtn` | કાગળનો ફોટો પાડો | ਫ਼ੋਟੋ ਖਿੱਚੋ | ଫଟୋ ଉଠାନ୍ତୁ |
| `photoSub` | રેસીપી, પત્ર કે ચિઠ્ઠી | ਰੈਸਿਪੀ, ਚਿੱਠੀ ਜਾਂ ਪਰਚੀ | ରେସିପି, ଚିଠି କିମ୍ବା ପ୍ରେସକ୍ରିପସନ |
| `listening` | સાંભળી રહ્યા છીએ... | ਸੁਣ ਰਹੇ ਹਾਂ... | ଶୁଣୁଛୁ... |
| `stopAndSend` | રોકો અને મોਕલો | ਰੋਕੋ ਤੇ ਭੇਜੋ | ବନ୍ଦ କରି ପଠାନ୍ତୁ |
| `cancel` | રદ કરો | ਰੱਦ ਕਰੋ | ବାତିଲ୍ କରନ୍ତୁ |
| `sending` | સુરક્ષિત મોકલી રહ્યા છીએ... | ਸੁਰੱਖਿਅਤ ਭੇਜ ਰਹੇ ਹਾਂ... | ସୁରକ୍ଷିତ ଭାବେ ପଠାଉଛୁ... |
| `sentTitle` | આંગણમાં પહોંચી ગયું! | ਆਂਗਨ ਵਿੱਚ ਪਹੁੰਚ ਗਿਆ! | ଆଙ୍ଗନରେ ପହଞ୍ଚିଗଲା! |
| `callNow` | અત્યારે કૉਲ કરો | ਹੁਣੇ ਕਾਲ ਕਰੋ | ଏବେ କଲ୍ କରନ୍ତୁ |
| `sendAnother` | બીજો સંਦੇਸ਼ મોਕલો | ਇੱਕ ਹੋਰ ਭੇਜੋ | ଆଉ ଗୋଟିଏ ପଠାନ୍ତୁ |

---

## 7. Quick Pre-Code Checklist Before Saying "Build"
- [ ] Checkpoint 1 submitted on Tally (`aangan-checkpoint1-sketch.jpg` uploaded!)
- [ ] Confirm `dashboard.sarvam.ai` shows **1,000 credits** (and `SARVAM_API_KEY` ready locally)
- [ ] Confirm `binodbishwakarama@gmail.com` matches the GitHub account linked to your Luma registration
- [ ] Confirm teammates are recording/photographing the **4 raw samples** (drop into `/Users/binod/survamaihackthon/raw-samples/` whenever ready — we can start building core code before they finish and plug them straight in!)
