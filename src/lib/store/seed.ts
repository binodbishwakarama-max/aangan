import { CourtyardSchema, type Courtyard } from "@/types/domain";

const DAY_MS = 86_400_000;

export const DEFAULT_FAMILY_DICTIONARY = [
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
] as const;

export function createSeedCourtyard(code: string): Courtyard {
  const now = Date.now();
  const iso = (offsetMs: number) => new Date(now + offsetMs).toISOString();

  const courtyard: Courtyard = {
    id: code,
    name: "Sharma Family Aangan",
    ownerName: "Aarav",
    createdAt: iso(-14 * DAY_MS),
    updatedAt: iso(-2 * 3_600_000),
    familyDictionary: [...DEFAULT_FAMILY_DICTIONARY],
    members: [
      {
        id: "member-ma",
        courtyardId: code,
        slug: "ma",
        name: "Ma",
        relation: "Mother",
        preferredLanguage: "hi-IN",
        speakerGender: "Female",
        lastMeaningfulCallAt: iso(-9 * DAY_MS),
        driftScore: 0.88,
        activeStoryPrompt: {
          id: "prompt-ma-sunday",
          textOriginal:
            "Ma, tell me the story behind Bua ji's winter Gajar Halwa — how did you both learn to roast the khoya separately?",
          textLocalized:
            "माँ, बुआ जी वाले सर्दियों के गाजर के हलवे की कहानी सुनाओ न — खोया अलग से भूनने का नुस्ख़ा कहाँ से सीखा था?",
          audioUrl: "/samples/voice-ma-recipe-hi.wav",
          createdAt: iso(-2 * DAY_MS),
        },
        callSparks: [
          {
            id: "spark-ma-1",
            question:
              "Ask Ma if she roasted the khoya separately before adding crushed green elaichi for Bua ji's winter Gajar Halwa.",
            contextNote:
              "Starred secret tip in Ma's winter diary scan — she saved the recipe hoping you'd make it in your flat.",
            category: "recipe",
            discussed: false,
          },
          {
            id: "spark-ma-2",
            question:
              "Check if the warm sesame oil knee balm is helping her stiff winter knees before bedtime.",
            contextNote:
              "Cold December mornings have been making stairs harder, though she rarely brings it up first.",
            category: "health_care",
            discussed: false,
          },
          {
            id: "spark-ma-3",
            question:
              "Confirm Holi train tickets back to Dhanbad and ask which weekend she wants the kitchen stocked.",
            contextNote:
              "It has been 9 days since a real catch-up; booking dates together lifts her whole week.",
            category: "everyday_checkin",
            discussed: false,
          },
        ],
      },
      {
        id: "member-appa",
        courtyardId: code,
        slug: "appa",
        name: "Appa",
        relation: "Father",
        preferredLanguage: "ta-IN",
        speakerGender: "Male",
        lastMeaningfulCallAt: iso(-5 * DAY_MS),
        driftScore: 0.56,
        activeStoryPrompt: {
          id: "prompt-appa-sunday",
          textOriginal:
            "Appa, tell me about the jasmine creeper on the verandah and how your mornings have been this week.",
          textLocalized:
            "அப்பா, வராண்டா மல்லிகை செடி எப்படி பூத்திருக்கு? இந்த வாரம் உங்க காலை நடைப்பயிற்சி எப்படி போகுது?",
          audioUrl: "/samples/voice-appa-story-ta.wav",
          createdAt: iso(-3 * DAY_MS),
        },
        callSparks: [
          {
            id: "spark-appa-1",
            question:
              "Remind Appa gently about Dr. Deshmukh's Jan 15 follow-up at City Care Clinic and taking his BP log booklet.",
            contextNote:
              "Extracted from the 20 Dec 2026 Pune clinic prescription slip (non-medical family reminder).",
            category: "health_care",
            discussed: false,
          },
          {
            id: "spark-appa-2",
            question:
              "Check whether his morning Telma-40 after breakfast and Sunday night Vitamin D3 routine feel steady.",
            contextNote:
              "Prescription specifies 1-0-0 after breakfast for Telma 40mg and once-weekly Sunday night Vit D3 60K.",
            category: "health_care",
            discussed: false,
          },
          {
            id: "spark-appa-3",
            question:
              "Ask if the verandah garden jasmine buds finally bloomed after the cool morning mist.",
            contextNote:
              "Appa mentioned pruning the jasmine vines in his Tamil voice note from the verandah.",
            category: "everyday_checkin",
            discussed: false,
          },
        ],
      },
      {
        id: "member-dadi",
        courtyardId: code,
        slug: "dadi",
        name: "Dadi",
        relation: "Grandmother",
        preferredLanguage: "bn-IN",
        speakerGender: "Female",
        lastMeaningfulCallAt: iso(-2 * DAY_MS),
        driftScore: 0.22,
        activeStoryPrompt: {
          id: "prompt-dadi-sunday",
          textOriginal:
            "Dadi, tell me about the winter Poush Mela trips to Shantiniketan and your favourite panchphoran winter dal.",
          textLocalized:
            "দিদা, শান্তিনিকেতনের পৌষ মেলার পুরনো গল্প আর তোমার পাঁচফোড়ন দেওয়া শীতের ডালের কথা শোনাও না।",
          createdAt: iso(-1 * DAY_MS),
        },
        callSparks: [
          {
            id: "spark-dadi-1",
            question:
              "Ask Dadi which folk songs she remembers from the Shantiniketan winter Poush Mela mornings.",
            contextNote:
              "She lit up on your last call whenever Shantiniketan came up.",
            category: "story",
            discussed: false,
          },
          {
            id: "spark-dadi-2",
            question:
              "Ask her exact panchphoran spice ratio for her winter roasted moong dal.",
            contextNote:
              "Great candidate to capture as an heirloom recipe card next Sunday.",
            category: "recipe",
            discussed: false,
          },
          {
            id: "spark-dadi-3",
            question:
              "Check if her afternoon balcony sunshine chair is warm enough and whether she finished the shawl border.",
            contextNote:
              "Short warm mid-week check-in keeps her connected between Sunday calls.",
            category: "everyday_checkin",
            discussed: false,
          },
        ],
      },
    ],
    memories: [
      {
        id: "mem-ma-gajar-halwa",
        courtyardId: code,
        memberId: "member-ma",
        type: "artifact_scan",
        status: "ready",
        stage: "ready",
        createdAt: iso(-3 * DAY_MS),
        originalLanguage: "hi-IN",
        originalText:
          "बुआ जी का गाजर का हलवा — सामग्री: लाल गाजर 1 किलो (कद्दूकस), देसी घी 4 बड़े चम्मच, खोया (मावा) 200 ग्राम, हरी इलायची 4 कूटकर, चीनी आधा कप। विधि: 1. कड़ाही में घी गरम करके गाजर धीमी आँच पर भूनें। 2. दूध सूखने पर चीनी और भुना खोया मिलाएँ। 3. ऊपर से काजू-बादाम डालकर गरमागरम परोसें। ★ खास टिप: खोया पहले अलग से हल्का भून लें, फिर इलायची डालें — खुशबू हमेशा टिकती है।",
        romanizedText:
          "Bua ji ka Gajar ka Halwa — Samagri: Lal gajar 1 kilo (kaddukas), desi ghee 4 bade chammach, khoya (mawa) 200 gram, hari elaichi 4 kootkar, cheeni aadha cup. Vidhi: 1. Kadahi mein ghee garam karke gajar dheemi aanch par bhoonein. 2. Doodh sookhne par cheeni aur bhuna khoya milayein. 3. Upar se kaju-badam daalkar garmagaram parosein. ★ Khaas Tip: Khoya pehle alag se halka bhoon lein, phir elaichi daalein — khushboo hamesha tikti hai.",
        translations: {
          "en-IN":
            "Bua ji's Winter Gajar Halwa — Ingredients: 1 kg grated red carrots, 4 tbsp desi ghee, 200 g khoya (mawa), 4 crushed green cardamom pods, half cup sugar. Method: 1. Heat ghee in a heavy kadahi and slow-roast the carrots on low flame. 2. Once the milk reduces, stir in sugar and roasted khoya. 3. Garnish with cashews and almonds and serve piping hot. ★ Secret Tip: Lightly roast the khoya separately first, then add cardamom — the aroma always lingers.",
        },
        title: "Bua ji's Winter Gajar Halwa",
        titleNative: "बुआ जी का गाजर का हलवा",
        warmSummary:
          "Ma photographed her lined winter diary page with Bua ji's heirloom Gajar Halwa method and starred the secret to lasting cardamom fragrance: lightly roasting khoya separately before adding crushed elaichi.",
        extractedHighlights: [
          "1 kg grated red winter carrots slow-roasted in 4 tbsp desi ghee",
          "200 g khoya roasted separately before folding in with sugar",
          "★ Secret Tip: Roast khoya first, then add 4 crushed green elaichi for lasting aroma",
        ],
        narrationScript:
          "बुआ जी का गाजर का हलवा। खोया पहले अलग से हल्का भून लें, फिर हरी इलायची डालें — खुशबू हमेशा टिकती है।",
        structuredData: {
          kind: "recipe",
          dishName: "बुआ जी का गाजर का हलवा (Bua ji's Winter Gajar Halwa)",
          ingredients: [
            "लाल गाजर — 1 किलो (कद्दूकस) · 1 kg grated red carrots",
            "देसी घी — 4 बड़े चम्मच · 4 tbsp desi ghee",
            "खोया (मावा) — 200 ग्राम · 200 g khoya",
            "हरी इलायची — 4 कूटकर · 4 crushed green cardamom pods",
            "चीनी — आधा कप · ½ cup sugar",
          ],
          steps: [
            "कड़ाही में घी गरम करके गाजर धीमी आँच पर भूनें।",
            "दूध सूखने पर चीनी और भुना खोया मिलाएँ।",
            "ऊपर से काजू-बादाम डालकर गरमागरम परोसें।",
          ],
          secretTip:
            "खोया पहले अलग से हल्का भून लें, फिर इलायची डालें — खुशबू हमेशा टिकती है।",
          attribution: "सर्दियाँ · माँ की डायरी (Ma's Winter Diary)",
        },
        annotations: [
          {
            field: "dishName",
            label: "Recipe Title",
            value: "बुआ जी का गाजर का हलवा",
            confidence: 0.99,
            pageNum: 0,
            bboxNorm: [0.16, 0.135, 0.65, 0.185],
            highlightGroup: "general",
          },
          {
            field: "ingredients[0]",
            label: "Ingredient · Red Carrots",
            value: "लाल गाजर — 1 किलो (कद्दूकस)",
            confidence: 0.98,
            pageNum: 0,
            bboxNorm: [0.175, 0.275, 0.57, 0.308],
            highlightGroup: "ingredient",
          },
          {
            field: "ingredients[1]",
            label: "Ingredient · Desi Ghee",
            value: "देसी घी — 4 बड़े चम्मच",
            confidence: 0.98,
            pageNum: 0,
            bboxNorm: [0.175, 0.318, 0.48, 0.352],
            highlightGroup: "ingredient",
          },
          {
            field: "ingredients[2]",
            label: "Ingredient · Khoya",
            value: "खोया (मावा) — 200 ग्राम",
            confidence: 0.97,
            pageNum: 0,
            bboxNorm: [0.175, 0.362, 0.5, 0.394],
            highlightGroup: "ingredient",
          },
          {
            field: "ingredients[3]",
            label: "Ingredient · Green Cardamom",
            value: "हरी इलायची — 4 कूटकर",
            confidence: 0.98,
            pageNum: 0,
            bboxNorm: [0.175, 0.405, 0.48, 0.436],
            highlightGroup: "ingredient",
          },
          {
            field: "steps[0]",
            label: "Step 1 · Slow Roast",
            value: "कड़ाही में घी गरम करके गाजर धीमी आँच पर भूनें।",
            confidence: 0.97,
            pageNum: 0,
            bboxNorm: [0.18, 0.542, 0.755, 0.578],
            highlightGroup: "step",
          },
          {
            field: "steps[1]",
            label: "Step 2 · Fold Sugar & Khoya",
            value: "दूध सूखने पर चीनी और भुना खोया मिलाएँ।",
            confidence: 0.97,
            pageNum: 0,
            bboxNorm: [0.18, 0.586, 0.685, 0.62],
            highlightGroup: "step",
          },
          {
            field: "secretTip",
            label: "★ Secret Tip",
            value:
              "खोया पहले अलग से हल्का भून लें, फिर इलायची डालें — खुशबू हमेशा टिकती है।",
            confidence: 0.99,
            pageNum: 0,
            bboxNorm: [0.175, 0.695, 0.88, 0.85],
            highlightGroup: "tip",
          },
        ],
        audioUrl: "/samples/voice-ma-recipe-hi.wav",
        narrationAudioUrls: {
          "hi-IN": "/samples/voice-ma-recipe-hi.wav",
        },
        artifactImageUrl: "/samples/artifact-recipe-hi.jpg",
        extractJobId: "seed-extract-recipe-hi-01",
        extractMode: "extract",
        prismResult: {
          category: "recipe",
          categoryProbabilities: {
            recipe: 0.93,
            story: 0.05,
            everyday_checkin: 0.015,
            health_care: 0.005,
          },
          callUrgency: "call_today",
          callUrgencyScore: 0.82,
          callUrgencyProbabilities: {
            relaxed: 0.02,
            warm_soon: 0.09,
            this_week: 0.18,
            call_today: 0.66,
            urgent_care: 0.05,
          },
          unspokenLonging: { score: 0.89, triggered: true },
          subtleHealthWatch: { score: 0.14, triggered: false },
          latencyMs: 48,
        },
        sarvamTelemetry: {
          detectedLanguage: "hi-IN",
          languageProbability: 0.99,
          matchedKeyterms: ["Bua ji", "Gajar Halwa", "Khoya", "Elaichi"],
          extractJobId: "seed-extract-recipe-hi-01",
          extractMode: "extract",
          totalLatencyMs: 2410,
          steps: [
            {
              product: "Sarvam Extract",
              model: "sarvam-vision-v1",
              endpoint: "/doc-ai/v1/job/extract",
              latencyMs: 1420,
              meta: { mode: "basic", annotationsCount: 8 },
            },
            {
              product: "Sarvam Prism",
              model: "sarvam-prism",
              endpoint: "/v2/systemone",
              latencyMs: 48,
            },
            {
              product: "Mayura Translate",
              model: "mayura:v1",
              endpoint: "/translate",
              latencyMs: 310,
              meta: { scripts: ["roman", "en-IN"] },
            },
            {
              product: "Sarvam 105B",
              model: "sarvam-105b",
              endpoint: "/v2/chat/completions",
              latencyMs: 632,
            },
          ],
        },
      },
      {
        id: "mem-appa-clinic-rx",
        courtyardId: code,
        memberId: "member-appa",
        type: "artifact_scan",
        status: "ready",
        stage: "ready",
        createdAt: iso(-5 * DAY_MS),
        originalLanguage: "en-IN",
        originalText:
          "City Care Clinic, Pune · Dr. A. Deshmukh, MD (Internal Medicine). Date: 20 Dec 2026. Patient: Ramesh Sharma, Age: 64 yrs. Rx: 1. Tab Telma 40mg — 1-0-0 (Morning, after breakfast). 2. Cap Vitamin D3 60K — Once weekly (Sunday night). 3. Warm sesame oil knee massage before sleep. Follow-up: 15 Jan 2027. Note: Bring BP log booklet.",
        romanizedText:
          "City Care Clinic, Pune — Dr. A. Deshmukh (20 Dec 2026): Tab Telma 40mg subah nashta ke baad (1-0-0), Cap Vitamin D3 60K har Ravivar raat ko ek baar, sone se pehle gungune til ke tel se ghutne ki maalish. Follow-up: 15 Jan 2027 (BP log booklet saath laayein).",
        translations: {
          "en-IN":
            "City Care Clinic, Pune (Dr. A. Deshmukh, 20 Dec 2026): Take Tab Telma 40mg once every morning after breakfast, Cap Vitamin D3 60K once weekly on Sunday night, and do a warm sesame oil knee massage before sleep. Follow-up visit on 15 Jan 2027 — remember to carry the BP log booklet.",
          "ta-IN":
            "சிட்டி கேர் கிளினிக், புனே (டாக்டர் தேஷ்முக், 20 டிசம்பர் 2026): காலை உணவுக்குப் பிறகு Telma 40mg மாத்திரை, வாரம் ஒருமுறை ஞாயிறு இரவு Vitamin D3 60K, தூங்கும் முன் வெதுவெதுப்பான நல்லெண்ணெய் முழங்கால் மசாஜ். அடுத்த பரிசோதனை: 15 ஜனவரி 2027 (BP குறிப்பேட்டை எடுத்துச் செல்லவும்).",
        },
        title: "Dr. Deshmukh Clinic Slip — Pune Follow-Up",
        titleNative: "City Care Clinic · 20 Dec 2026",
        warmSummary:
          "Routine internal medicine check-in with Dr. A. Deshmukh in Pune. Key family call reminders: morning Telma-40 after breakfast, Sunday Vitamin D3 60K, warm sesame oil knee massage, and bringing the BP log booklet on 15 Jan 2027.",
        extractedHighlights: [
          "Tab Telma 40mg — 1-0-0 (Morning, after breakfast)",
          "Cap Vitamin D3 60K — Once weekly (Sunday night)",
          "Follow-up: 15 Jan 2027 · Bring BP log booklet",
        ],
        structuredData: {
          kind: "prescription",
          doctorOrClinic: "City Care Clinic, Pune · Dr. A. Deshmukh, MD",
          date: "20 Dec 2026",
          medications: [
            "Tab Telma 40mg — 1-0-0 (Morning, after breakfast)",
            "Cap Vitamin D3 60K — Once weekly (Sunday night)",
          ],
          careAdvice: [
            "Warm sesame oil knee massage before sleep",
            "Bring BP log booklet to follow-up visit",
          ],
          followUpDate: "15 Jan 2027",
        },
        annotations: [
          {
            field: "doctorOrClinic",
            label: "Clinic & Doctor",
            value: "City Care Clinic, Pune · Dr. A. Deshmukh, MD",
            confidence: 0.99,
            pageNum: 0,
            bboxNorm: [0.25, 0.195, 0.76, 0.265],
            highlightGroup: "date",
          },
          {
            field: "date",
            label: "Visit Date",
            value: "20 Dec 2026",
            confidence: 0.99,
            pageNum: 0,
            bboxNorm: [0.555, 0.292, 0.8, 0.325],
            highlightGroup: "date",
          },
          {
            field: "medications[0]",
            label: "Medication · Telma 40mg",
            value: "Tab Telma 40mg — 1-0-0 (Morning, after breakfast)",
            confidence: 0.98,
            pageNum: 0,
            bboxNorm: [0.2, 0.455, 0.85, 0.492],
            highlightGroup: "med",
          },
          {
            field: "medications[1]",
            label: "Medication · Vitamin D3 60K",
            value: "Cap Vitamin D3 60K — Once weekly (Sunday night)",
            confidence: 0.98,
            pageNum: 0,
            bboxNorm: [0.2, 0.508, 0.84, 0.545],
            highlightGroup: "med",
          },
          {
            field: "careAdvice[0]",
            label: "Care Note · Knee Massage",
            value: "Warm sesame oil knee massage before sleep",
            confidence: 0.97,
            pageNum: 0,
            bboxNorm: [0.2, 0.56, 0.76, 0.595],
            highlightGroup: "med",
          },
          {
            field: "followUpDate",
            label: "Follow-Up Date",
            value: "Follow-up: 15 Jan 2027",
            confidence: 0.99,
            pageNum: 0,
            bboxNorm: [0.2, 0.63, 0.5, 0.666],
            highlightGroup: "date",
          },
        ],
        narrationAudioUrls: {},
        artifactImageUrl: "/samples/artifact-rx-en-hi.jpg",
        extractJobId: "seed-extract-rx-en-02",
        extractMode: "extract",
        prismResult: {
          category: "health_care",
          categoryProbabilities: {
            health_care: 0.95,
            everyday_checkin: 0.03,
            story: 0.01,
            recipe: 0.01,
          },
          callUrgency: "this_week",
          callUrgencyScore: 0.68,
          callUrgencyProbabilities: {
            relaxed: 0.04,
            warm_soon: 0.14,
            this_week: 0.58,
            call_today: 0.19,
            urgent_care: 0.05,
          },
          unspokenLonging: { score: 0.34, triggered: false },
          subtleHealthWatch: { score: 0.92, triggered: true },
          latencyMs: 52,
        },
        sarvamTelemetry: {
          detectedLanguage: "en-IN",
          languageProbability: 0.98,
          matchedKeyterms: ["Telma-40", "Dr. Deshmukh", "Vitamin D3"],
          extractJobId: "seed-extract-rx-en-02",
          extractMode: "extract",
          totalLatencyMs: 2190,
          steps: [
            {
              product: "Sarvam Extract",
              model: "sarvam-vision-v1",
              endpoint: "/doc-ai/v1/job/extract",
              latencyMs: 1380,
              meta: { mode: "basic", annotationsCount: 6 },
            },
            {
              product: "Sarvam Prism",
              model: "sarvam-prism",
              endpoint: "/v2/systemone",
              latencyMs: 52,
            },
            {
              product: "Mayura Translate",
              model: "mayura:v1",
              endpoint: "/translate",
              latencyMs: 268,
              meta: { target: "ta-IN" },
            },
            {
              product: "Sarvam 105B",
              model: "sarvam-105b",
              endpoint: "/v2/chat/completions",
              latencyMs: 490,
            },
          ],
        },
      },
      {
        id: "mem-appa-voice-story",
        courtyardId: code,
        memberId: "member-appa",
        type: "voice_memory",
        status: "ready",
        stage: "ready",
        createdAt: iso(-4 * DAY_MS),
        originalLanguage: "ta-IN",
        originalText:
          "வராண்டா மல்லிகை செடியில இன்னைக்கு காலையில புதுசா மொட்டு வந்திருக்கு. நீ வேலையில பிஸியா இருப்ப, பரவாயில்லப்பா — ஆனா இந்த வாரம் சனிக்கிழமை கொஞ்சம் நிதானமா பேசு, அம்மாவுக்கும் உன்னைப் பார்க்க ஆசையா இருக்கு.",
        romanizedText:
          "Varanda malligai chediyila innaikku kaalaiyila pudhusa mottu vandhirukku. Nee velaiyila busy-a iruppa, paravaillappa — aana indha vaaram sanikkizhamai konjam nidhaanama pesu, ammaavukkum unnai paakka aasaiyaa irukku.",
        translations: {
          "en-IN":
            "Fresh jasmine buds opened on the verandah creeper this morning. I know you're busy with work, don't worry — just call calmly this Saturday when you have time; your mother has been eager to hear your voice too.",
        },
        title: "Verandah Jasmine & Appa's Gentle Saturday Invite",
        titleNative: "வராண்டா மல்லிகையும் சனிக்கிழமை அழைப்பும்",
        warmSummary:
          "Appa starts with news of fresh jasmine buds on the verandah and brushes off your busy week with 'paravaillappa' — Sarvam Prism flagged high unspoken longing beneath the polite reassurance.",
        extractedHighlights: [
          "Verandah jasmine creeper bloomed with fresh morning buds",
          "Says 'don't worry, you're busy' while warmly nudging for an unhurried Saturday call",
          "Mentions Ma has been especially eager to catch up",
        ],
        audioUrl: "/samples/voice-appa-story-ta.wav",
        narrationAudioUrls: {},
        prismResult: {
          category: "story",
          categoryProbabilities: {
            story: 0.62,
            everyday_checkin: 0.31,
            health_care: 0.05,
            recipe: 0.02,
          },
          callUrgency: "warm_soon",
          callUrgencyScore: 0.74,
          callUrgencyProbabilities: {
            relaxed: 0.05,
            warm_soon: 0.44,
            this_week: 0.28,
            call_today: 0.21,
            urgent_care: 0.02,
          },
          unspokenLonging: { score: 0.78, triggered: true },
          subtleHealthWatch: { score: 0.21, triggered: false },
          latencyMs: 46,
        },
        sarvamTelemetry: {
          detectedLanguage: "ta-IN",
          languageProbability: 0.97,
          matchedKeyterms: ["Telma-40", "Dr. Deshmukh"],
          totalLatencyMs: 1485,
          steps: [
            {
              product: "Saaras STT",
              model: "saaras:v4",
              endpoint: "/speech-to-text",
              latencyMs: 540,
              meta: { language_code: "unknown", detected: "ta-IN" },
            },
            {
              product: "Sarvam Prism",
              model: "sarvam-prism",
              endpoint: "/v2/systemone",
              latencyMs: 46,
            },
            {
              product: "Mayura Translate",
              model: "mayura:v1",
              endpoint: "/translate",
              latencyMs: 289,
              meta: { scripts: ["roman", "en-IN"] },
            },
            {
              product: "Sarvam 105B",
              model: "sarvam-105b",
              endpoint: "/v2/chat/completions",
              latencyMs: 610,
            },
          ],
        },
      },
    ],
  };

  return CourtyardSchema.parse(courtyard);
}
