import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SarvamAIClient } from "sarvamai";
import { SUPPORTED_LANGUAGE_CODES } from "@/lib/i18n/languages";
import { SarvamStepTelemetrySchema } from "@/types/telemetry";
import {
  SARVAM_BASE_URL,
  SARVAM_ENDPOINTS,
  SARVAM_MODELS,
} from "@/lib/sarvam/models";
import { SarvamApiError, measureSarvamStep } from "@/lib/sarvam/errors";
import {
  getRequiredSarvamApiKey,
  getSarvamSdkClient,
  sarvamFetchForm,
  sarvamFetchJson,
} from "@/lib/sarvam/client";
import {
  DEFAULT_FALLBACK_SPEAKER,
  pickBulbulSpeaker,
} from "@/lib/sarvam/voices";
import {
  findMatchedKeyterms,
  sanitizeKeyterms,
  transcribeVoice,
} from "@/lib/sarvam/saaras";
import { chunkIndicText, translateText } from "@/lib/sarvam/mayura";
import { synthesizeSpeech } from "@/lib/sarvam/bulbul";

function readHeader(
  headers: HeadersInit | undefined,
  name: string,
): string | undefined {
  if (!headers) return undefined;
  const lower = name.toLowerCase();
  if (headers instanceof Headers) {
    return headers.get(name) ?? undefined;
  }
  if (Array.isArray(headers)) {
    const match = headers.find(([k]) => k.toLowerCase() === lower);
    return match?.[1];
  }
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) {
      return v;
    }
  }
  return undefined;
}

describe("Task 3: Sarvam Speech, Translation & Voice Modules", () => {
  const originalApiKey = process.env.SARVAM_API_KEY;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    process.env.SARVAM_API_KEY = "test-sarvam-subscription-key";
  });

  afterEach(() => {
    if (originalApiKey === undefined) {
      delete process.env.SARVAM_API_KEY;
    } else {
      process.env.SARVAM_API_KEY = originalApiKey;
    }
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  describe("models & voices catalog", () => {
    it("exports literal Sarvam endpoints and verified Dec 2026 model identifiers", () => {
      expect(SARVAM_BASE_URL).toBe("https://api.sarvam.ai");
      expect(SARVAM_ENDPOINTS).toEqual({
        speechToText: "https://api.sarvam.ai/speech-to-text",
        textToSpeech: "https://api.sarvam.ai/text-to-speech",
        translate: "https://api.sarvam.ai/translate",
        decisions: "https://api.sarvam.ai/v2/systemone",
        chatCompletions: "https://api.sarvam.ai/v2/chat/completions",
        docAiExtract: "https://api.sarvam.ai/doc-ai/v1/job/extract",
        docAiParse: "https://api.sarvam.ai/doc-ai/v1/job/parse",
        docAiJobBase: "https://api.sarvam.ai/doc-ai/v1/job",
      });
      expect(SARVAM_MODELS).toEqual({
        stt: "saaras:v4",
        tts: "bulbul:v4-flash",
        translate: "mayura:v1",
        prism: "sarvam-prism",
        llm: "sarvam-105b",
        docAi: "sarvam-vision-v1",
      });
    });

    it("maps all 11 supported languages (including od-IN) to verified bulbul:v4-flash Female and Male speakers", () => {
      expect(DEFAULT_FALLBACK_SPEAKER).toBe("shubh_enhi_ads");

      expect(pickBulbulSpeaker("hi-IN", "Female")).toBe("roopa_hi_companion");
      expect(pickBulbulSpeaker("hi-IN", "Male")).toBe(
        "ratan_hi_latenight_warm",
      );
      expect(pickBulbulSpeaker("ta-IN", "Female")).toBe("roopa_hi_companion");
      expect(pickBulbulSpeaker("ta-IN", "Male")).toBe("gokul_ta_narration");
      expect(pickBulbulSpeaker("bn-IN", "Female")).toBe(
        "roopa_bn_conversational",
      );
      expect(pickBulbulSpeaker("bn-IN", "Male")).toBe("arnab_bn_conversation");
      expect(pickBulbulSpeaker("te-IN", "Female")).toBe("kavitha_te_narration");
      expect(pickBulbulSpeaker("te-IN", "Male")).toBe("tarun_te_narration");
      expect(pickBulbulSpeaker("mr-IN", "Female")).toBe("rupali_mr_stories");
      expect(pickBulbulSpeaker("mr-IN", "Male")).toBe("soham_mr_narration");
      expect(pickBulbulSpeaker("kn-IN", "Female")).toBe("chaitra_kn_narration");
      expect(pickBulbulSpeaker("kn-IN", "Male")).toBe("chetan_kn_conversation");
      expect(pickBulbulSpeaker("gu-IN", "Female")).toBe(
        "pooja_gu_conversational",
      );
      expect(pickBulbulSpeaker("gu-IN", "Male")).toBe("bhavik_gu_conversation");
      expect(pickBulbulSpeaker("pa-IN", "Female")).toBe(
        "harpreet_pa_narration",
      );
      expect(pickBulbulSpeaker("pa-IN", "Male")).toBe("anand_pa_conversation");
      expect(pickBulbulSpeaker("ml-IN", "Female")).toBe("roopa_hi_companion");
      expect(pickBulbulSpeaker("ml-IN", "Male")).toBe("gokul_ta_narration");
      expect(pickBulbulSpeaker("od-IN", "Female")).toBe(
        "roopa_bn_conversational",
      );
      expect(pickBulbulSpeaker("od-IN", "Male")).toBe("arnab_bn_conversation");
      expect(pickBulbulSpeaker("en-IN", "Female")).toBe("aparna_en_companion");
      expect(pickBulbulSpeaker("en-IN", "Male")).toBe(
        "shubh_en_narration_gentle",
      );

      for (const code of SUPPORTED_LANGUAGE_CODES) {
        expect(pickBulbulSpeaker(code)).toMatch(/^[a-z0-9_]+$/);
      }
    });
  });

  describe("errors & client helpers", () => {
    it("throws SarvamApiError(500) when SARVAM_API_KEY is missing and lazily creates SarvamAIClient when set", () => {
      delete process.env.SARVAM_API_KEY;
      expect(() => getRequiredSarvamApiKey()).toThrowError(SarvamApiError);
      try {
        getRequiredSarvamApiKey();
      } catch (err) {
        expect(err).toBeInstanceOf(SarvamApiError);
        const apiErr = err as SarvamApiError;
        expect(apiErr.status).toBe(500);
        expect(apiErr.retryable).toBe(false);
      }

      process.env.SARVAM_API_KEY = "lazy-sdk-key";
      const sdkA = getSarvamSdkClient();
      const sdkB = getSarvamSdkClient();
      expect(sdkA).toBeInstanceOf(SarvamAIClient);
      expect(sdkB).toBe(sdkA);
    });

    it("parses non-2xx JSON responses into structured SarvamApiError and measures step telemetry", async () => {
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            request_id: "req_err_429",
            error: { message: "Rate limit exceeded" },
          }),
          {
            status: 429,
            headers: { "Content-Type": "application/json" },
          },
        ),
      );

      await expect(
        sarvamFetchJson(SARVAM_ENDPOINTS.translate, {
          method: "POST",
          body: { input: "नमस्ते" },
        }),
      ).rejects.toMatchObject({
        name: "SarvamApiError",
        status: 429,
        endpoint: "https://api.sarvam.ai/translate",
        requestId: "req_err_429",
        retryable: true,
      });

      const measured = await measureSarvamStep(
        {
          product: "Mayura Translate",
          model: "mayura:v1",
          endpoint: SARVAM_ENDPOINTS.translate,
        },
        async () => ({
          data: "ok",
          requestId: "req_step_1",
          fallbackUsed: false,
          extraMeta: { chunks: 1 },
        }),
      );

      expect(measured.data).toBe("ok");
      const parsedTelemetry = SarvamStepTelemetrySchema.parse(
        measured.telemetry,
      );
      expect(parsedTelemetry.requestId).toBe("req_step_1");
      expect(parsedTelemetry.meta).toEqual({ chunks: 1 });
    });

    it("attaches api-subscription-key and never sets manual Content-Type on multipart sarvamFetchForm", async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ ok: true, request_id: "req_form_1" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
      globalThis.fetch = fetchMock;

      const fd = new FormData();
      fd.append("model", "saaras:v4");

      const res = await sarvamFetchForm<{ ok: boolean }>(
        SARVAM_ENDPOINTS.speechToText,
        fd,
        { headers: { "Content-Type": "multipart/form-data" } },
      );

      expect(res.data.ok).toBe(true);
      expect(res.requestId).toBe("req_form_1");
      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(readHeader(init.headers, "api-subscription-key")).toBe(
        "test-sarvam-subscription-key",
      );
      expect(readHeader(init.headers, "authorization")).toBeUndefined();
      expect(readHeader(init.headers, "content-type")).toBeUndefined();
    });
  });

  describe("saaras:v4 (sanitizeKeyterms, findMatchedKeyterms, transcribeVoice)", () => {
    it("sanitizes keyterms: trims, drops blanks, clamps >64 chars, case-insensitively dedupes preserving first casing, and caps at 50", () => {
      const longPrefix = "ShantiniketanWinterPoushMelaHeirloomMemoryStoryPrompt".padEnd(
        64,
        "X",
      );
      const raw = [
        "  Bua ji  ",
        "",
        "   ",
        "bua JI",
        "Telma-40",
        "telma-40  ",
        `${longPrefix}_extra_tail_1`,
        `${longPrefix.toLowerCase()}_extra_tail_2`,
        ...Array.from({ length: 60 }, (_, idx) => `FamilyTerm-${idx + 1}`),
      ];

      const cleaned = sanitizeKeyterms(raw);
      expect(cleaned).toHaveLength(50);
      expect(cleaned[0]).toBe("Bua ji");
      expect(cleaned[1]).toBe("Telma-40");
      expect(cleaned[2]).toBe(longPrefix);
      expect(cleaned[2]).toHaveLength(64);
      expect(cleaned.every((term) => term.length >= 1 && term.length <= 64)).toBe(
        true,
      );
      const lowered = cleaned.map((t) => t.toLowerCase());
      expect(new Set(lowered).size).toBe(cleaned.length);
    });

    it("finds matched keyterms case-insensitively without matching blank terms", () => {
      const matched = findMatchedKeyterms(
        "कल शाम BUA JI ने Dhanbad से फोन किया और telma-40 की याद दिलाई।",
        ["Bua ji", "", "   ", "Gajar Halwa", "Telma-40", "Dhanbad", "bua ji"],
      );
      expect(matched).toEqual(["Bua ji", "Telma-40", "Dhanbad"]);
    });

    it("sends POST https://api.sarvam.ai/speech-to-text with api-subscription-key, saaras:v4, transcribe, language_code=unknown, and JSON keyterms", async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            request_id: "req_stt_01",
            transcript:
              "माँ ने Bua ji वाले Gajar Halwa के लिए खोया अलग से भूना।",
            language_code: "hi-IN",
            language_probability: 0.984,
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        ),
      );
      globalThis.fetch = fetchMock;

      const audio = Buffer.from("RIFF....WAVEfmt ", "utf8");
      const result = await transcribeVoice(audio, "ma-note.wav", "audio/wav", [
        "  Bua ji ",
        "bua ji",
        "Gajar Halwa",
        "Telma-40",
        "",
      ]);

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe("https://api.sarvam.ai/speech-to-text");
      expect(init.method).toBe("POST");
      expect(readHeader(init.headers, "api-subscription-key")).toBe(
        "test-sarvam-subscription-key",
      );
      expect(readHeader(init.headers, "authorization")).toBeUndefined();
      expect(readHeader(init.headers, "content-type")).toBeUndefined();

      const sentForm = init.body as FormData;
      expect(sentForm).toBeInstanceOf(FormData);
      expect(sentForm.get("model")).toBe("saaras:v4");
      expect(sentForm.get("mode")).toBe("transcribe");
      expect(sentForm.get("language_code")).toBe("unknown");
      expect(sentForm.get("keyterms")).toBe(
        JSON.stringify(["Bua ji", "Gajar Halwa", "Telma-40"]),
      );
      const uploadedFile = sentForm.get("file") as File;
      expect(uploadedFile).toBeInstanceOf(Blob);
      expect(uploadedFile.type).toBe("audio/wav");

      expect(result.transcript).toContain("Gajar Halwa");
      expect(result.languageCode).toBe("hi-IN");
      expect(result.languageProbability).toBeCloseTo(0.984, 3);
      expect(result.matchedKeyterms).toEqual(["Bua ji", "Gajar Halwa"]);
      expect(SarvamStepTelemetrySchema.parse(result.telemetry)).toMatchObject({
        model: "saaras:v4",
        endpoint: "https://api.sarvam.ai/speech-to-text",
        requestId: "req_stt_01",
      });
    });
  });

  describe("mayura:v1 (chunkIndicText & translateText)", () => {
    it("splits a 1,450+ char Hindi paragraph containing ONLY Devanagari dandas । (zero ASCII periods) into <=900-char chunks with zero lost text", () => {
      const hindiSentences = [
        "सर्दियों की धूप जब आँगन की तुलसी पर पड़ती थी तब माँ रसोई में लोहे की भारी कड़ाही चढ़ाती थीं।",
        "बुआ जी हमेशा कहती थीं कि लाल गाजर को मोटे कद्दूकस से कसने पर हलवे का असली दानेदार स्वाद आता है।",
        "देसी घी में गाजर को धीमी आँच पर तब तक भूनना चाहिए जब तक पूरे घर में मीठी सौंधी खुशबू न फैल जाए।",
        "खोया कभी भी कच्चा मत डालना बल्कि छोटी कड़ाही में पहले अलग से हल्का सुनहरा भून लेना।",
        "जब दूध पूरी तरह सूख जाए और घी किनारों पर चमकने लगे तभी चीनी और भुना हुआ खोया मिलाना चाहिए।",
        "हरी इलायची के दानों को ताज़ा कूटकर सबसे आखिर में डालने से उसकी महक अगले दिन तक वैसी ही बनी रहती है।",
        "धनबाद वाले पुराने घर में रविवार की शाम को सब भाई बहन छत पर बैठकर गरमागरम हलवे की कटोरी का इंतज़ार करते थे।",
        "पिताजी बाजार से ताज़े काजू और बादाम लाते थे जिन्हें माँ घी में हल्का तलकर ऊपर से सजाती थीं।",
        "आज भी जब काम की भागदौड़ में घर फोन करने में देर हो जाती है तो माँ यही पूछती हैं कि बेटा समय पर खाना खाया या नहीं।",
        "वह कभी शिकायत नहीं करतीं पर उनकी आवाज़ के ठहराव में छुपा अपनापन साफ सुनाई देता है।",
        "इस रविवार को थोड़ा वक्त निकालकर इत्मीनान से बात करना क्योंकि छोटी छोटी यादें ही परिवार को पास रखती हैं।",
        "माँ ने अपनी पुरानी डायरी के पन्ने पर यह पूरा नुस्ख़ा साफ अक्षरों में लिखकर तुम्हारे लिए संभाल कर रखा है।",
        "जब भी अपने शहर के फ्लैट में सर्दी की शाम उदास लगे तो इस विधि से हलवा बनाकर घर फोन ज़रूर लगाना।",
        "दादी भी शांतिनिकेतन के पौष मेले के किस्से सुनाने के लिए शनिवार की शाम से ही तुम्हारी कॉल की राह देखती हैं।",
        "घुटनों में हल्के दर्द के बावजूद माँ सुबह उठकर आँगन के गमलों में पानी देती हैं और तुम्हारी खैरियत मनाती हैं।",
        "त्योहार की ट्रेन टिकट समय रहते बुक कर लेना ताकि इस बार होली पर पूरा आँगन फिर से एक साथ हँस सके।",
        "रसोई के डिब्बे में रखी कुटी इलायची और देसी घी की खुशबू हर बार बचपन की उसी धूप भरी दोपहर में ले जाती है।",
      ];
      const hindiParagraph = hindiSentences.join(" ");

      expect(hindiParagraph.length).toBeGreaterThan(1450);
      expect(hindiParagraph.includes(".")).toBe(false);
      expect(hindiParagraph.includes("।")).toBe(true);

      const chunks = chunkIndicText(hindiParagraph);
      expect(chunks.length).toBeGreaterThanOrEqual(2);
      for (const chunk of chunks) {
        expect(chunk.length).toBeGreaterThan(0);
        expect(chunk.length).toBeLessThanOrEqual(900);
        expect(chunk.endsWith("।")).toBe(true);
      }

      // Zero lost text and exact sentence order preserved
      expect(chunks.join(" ")).toBe(hindiParagraph);
    });

    it("hard-splits a 1,200-char unbroken word cleanly into <=900-char chunks without losing any characters", () => {
      const unbrokenWord = "क".repeat(1200);
      const chunks = chunkIndicText(unbrokenWord, 900);

      expect(chunks).toHaveLength(2);
      expect(chunks[0]).toHaveLength(900);
      expect(chunks[1]).toHaveLength(300);
      expect(chunks.join("")).toBe(unbrokenWord);

      // Surrogate-pair safety on odd maxChars boundary
      const emojiChain = "🙏".repeat(600); // 1,200 UTF-16 code units
      const emojiChunks = chunkIndicText(emojiChain, 901);
      expect(emojiChunks).toHaveLength(2);
      expect(emojiChunks[0]).toHaveLength(900);
      expect(emojiChunks[1]).toHaveLength(300);
      expect(emojiChunks.join("")).toBe(emojiChain);

      // Single 1,150-char run-on Hindi clause with spaces but no punctuation
      const runOnClause = Array.from(
        { length: 90 },
        (_, i) => `स्मृतिशब्द${i + 1}`,
      ).join(" ");
      expect(runOnClause.length).toBeGreaterThan(950);
      const clauseChunks = chunkIndicText(runOnClause, 900);
      expect(clauseChunks.length).toBe(2);
      expect(clauseChunks.every((c) => c.length <= 900)).toBe(true);
      expect(clauseChunks.join(" ")).toBe(runOnClause);
    });

    it("sends POST https://api.sarvam.ai/translate with mayura:v1, modern-colloquial, NO enable_preprocessing, supports output_script & speaker_gender, preserves od-IN, and joins multi-chunk output in order", async () => {
      const receivedBodies: Array<Record<string, unknown>> = [];
      const fetchMock = vi
        .fn()
        .mockImplementation(async (_url: string, init?: RequestInit) => {
          const parsed = JSON.parse(String(init?.body)) as Record<
            string,
            unknown
          >;
          receivedBodies.push(parsed);
          const idx = receivedBodies.length;
          return new Response(
            JSON.stringify({
              request_id: `req_mayura_${idx}`,
              translated_text: `Chunk-${idx}-Odia`,
              source_language_code: "hi-IN",
            }),
            {
              status: 200,
              headers: { "Content-Type": "application/json" },
            },
          );
        });
      globalThis.fetch = fetchMock;

      const longHindi = `${"माँ ने सर्दियों में गाजर का हलवा बनाया और बुआ जी को याद किया। ".repeat(16)}${"इस रविवार को घर ज़रूर फोन करना और हलवे का स्वाद पूछना। ".repeat(14)}`.trim();
      expect(longHindi.length).toBeGreaterThan(1450);

      const translated = await translateText({
        input: longHindi,
        targetLang: "od-IN",
        outputScript: "spoken-form-in-native",
        speakerGender: "Female",
      });

      expect(fetchMock).toHaveBeenCalledTimes(2);
      for (const call of fetchMock.mock.calls as Array<[string, RequestInit]>) {
        expect(call[0]).toBe("https://api.sarvam.ai/translate");
        expect(readHeader(call[1].headers, "api-subscription-key")).toBe(
          "test-sarvam-subscription-key",
        );
        expect(readHeader(call[1].headers, "authorization")).toBeUndefined();
      }

      expect(receivedBodies).toHaveLength(2);
      for (const body of receivedBodies) {
        expect(body.model).toBe("mayura:v1");
        expect(body.mode).toBe("modern-colloquial");
        expect(body.source_language_code).toBe("auto");
        expect(body.target_language_code).toBe("od-IN");
        expect(body.output_script).toBe("spoken-form-in-native");
        expect(body.speaker_gender).toBe("Female");
        expect("enable_preprocessing" in body).toBe(false);
        expect(String(body.input).length).toBeLessThanOrEqual(900);
      }

      expect(translated.translatedText).toBe("Chunk-1-Odia Chunk-2-Odia");
      expect(translated.sourceLanguageCode).toBe("hi-IN");
      expect(SarvamStepTelemetrySchema.parse(translated.telemetry)).toMatchObject(
        {
          model: "mayura:v1",
          endpoint: "https://api.sarvam.ai/translate",
        },
      );

      // Also verify roman output_script and od-IN as sourceLang
      await translateText({
        input: "ମାଆ ଆଜି ଭଲ ଅଛନ୍ତି।",
        sourceLang: "od-IN",
        targetLang: "en-IN",
        outputScript: "roman",
      });
      const lastBody = receivedBodies[receivedBodies.length - 1];
      expect(lastBody.source_language_code).toBe("od-IN");
      expect(lastBody.target_language_code).toBe("en-IN");
      expect(lastBody.output_script).toBe("roman");
      expect("enable_preprocessing" in lastBody).toBe(false);
    });
  });

  describe("bulbul:v4-flash (synthesizeSpeech)", () => {
    it("sends POST https://api.sarvam.ai/text-to-speech with bulbul:v4-flash, mp3 codec, clamps >2500 chars cleanly, and decodes base64 audio", async () => {
      const fakeMp3 = Buffer.from("ID3-simulated-bulbul-mp3-bytes", "utf8");
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            request_id: "req_tts_01",
            audios: [fakeMp3.toString("base64")],
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        ),
      );
      globalThis.fetch = fetchMock;

      const overlongText = "माँ ने बड़े प्यार से गाजर का हलवा बनाया है। ".repeat(
        80,
      );
      expect(overlongText.length).toBeGreaterThan(2500);

      const res = await synthesizeSpeech({
        text: overlongText,
        languageCode: "hi-IN",
        gender: "Female",
      });

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe("https://api.sarvam.ai/text-to-speech");
      expect(readHeader(init.headers, "api-subscription-key")).toBe(
        "test-sarvam-subscription-key",
      );
      expect(readHeader(init.headers, "authorization")).toBeUndefined();

      const body = JSON.parse(String(init.body)) as Record<string, unknown>;
      expect(body.model).toBe("bulbul:v4-flash");
      expect(body.language_code).toBe("hi-IN");
      expect(body.speaker).toBe("roopa_hi_companion");
      expect(body.output_audio_codec).toBe("mp3");
      expect(body.speech_sample_rate).toBe(24000);
      expect(body.pace).toBe(0.96);
      expect(typeof body.text).toBe("string");
      expect(String(body.text).length).toBeLessThanOrEqual(2500);
      expect(String(body.text).endsWith("।")).toBe(true);

      expect(res.audioBuffer.equals(fakeMp3)).toBe(true);
      expect(res.contentType).toBe("audio/mpeg");
      expect(res.speakerUsed).toBe("roopa_hi_companion");
      expect(res.telemetry.fallbackUsed).toBe(false);
      expect(SarvamStepTelemetrySchema.parse(res.telemetry)).toMatchObject({
        model: "bulbul:v4-flash",
        endpoint: "https://api.sarvam.ai/text-to-speech",
        requestId: "req_tts_01",
      });
    });

    it("retries once with shubh_enhi_ads on HTTP 400 and marks telemetry.fallbackUsed = true", async () => {
      const fallbackMp3 = Buffer.from("ID3-fallback-shubh-enhi-mp3", "utf8");
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              request_id: "req_tts_400",
              error: { message: "Invalid speaker for bulbul:v4-flash" },
            }),
            {
              status: 400,
              headers: { "Content-Type": "application/json" },
            },
          ),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              request_id: "req_tts_fallback_ok",
              audios: [fallbackMp3.toString("base64")],
            }),
            {
              status: 200,
              headers: { "Content-Type": "application/json" },
            },
          ),
        );
      globalThis.fetch = fetchMock;

      const res = await synthesizeSpeech({
        text: "அப்பா, இந்த வாரம் உங்க காலை நடைப்பயிற்சி எப்படி போகுது?",
        languageCode: "ta-IN",
        speaker: "legacy_unsupported_speaker",
      });

      expect(fetchMock).toHaveBeenCalledTimes(2);
      const firstBody = JSON.parse(
        String((fetchMock.mock.calls[0] as [string, RequestInit])[1].body),
      ) as Record<string, unknown>;
      const secondBody = JSON.parse(
        String((fetchMock.mock.calls[1] as [string, RequestInit])[1].body),
      ) as Record<string, unknown>;

      expect(firstBody.speaker).toBe("legacy_unsupported_speaker");
      expect(secondBody.speaker).toBe("shubh_enhi_ads");
      expect(secondBody.model).toBe("bulbul:v4-flash");
      expect(secondBody.output_audio_codec).toBe("mp3");

      expect(res.speakerUsed).toBe("shubh_enhi_ads");
      expect(res.audioBuffer.equals(fallbackMp3)).toBe(true);
      expect(res.telemetry.fallbackUsed).toBe(true);
      expect(res.telemetry.requestId).toBe("req_tts_fallback_ok");
    });

    it("does not retry with fallback speaker on non-400 server errors", async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            request_id: "req_tts_503",
            error: { message: "Upstream TTS unavailable" },
          }),
          {
            status: 503,
            headers: { "Content-Type": "application/json" },
          },
        ),
      );
      globalThis.fetch = fetchMock;

      await expect(
        synthesizeSpeech({
          text: "माँ की आवाज़",
          languageCode: "hi-IN",
        }),
      ).rejects.toMatchObject({
        name: "SarvamApiError",
        status: 503,
        retryable: true,
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });
});
