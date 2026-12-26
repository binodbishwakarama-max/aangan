import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { getServerEnv } from "../src/lib/env";

const SARVAM_TTS_ENDPOINT = "https://api.sarvam.ai/text-to-speech";
const SARVAM_STT_ENDPOINT = "https://api.sarvam.ai/speech-to-text";
const SARVAM_TRANSLATE_ENDPOINT = "https://api.sarvam.ai/translate";
const SARVAM_PRISM_ENDPOINT = "https://api.sarvam.ai/v2/systemone";
const SARVAM_CHAT_ENDPOINT = "https://api.sarvam.ai/v2/chat/completions";
const SARVAM_DOC_EXTRACT_ENDPOINT =
  "https://api.sarvam.ai/doc-ai/v1/job/extract";
const SARVAM_DOC_JOB_BASE = "https://api.sarvam.ai/doc-ai/v1/job";

const RECIPE_EXTRACT_SCHEMA = {
  type: "object",
  properties: {
    dish_name: {
      type: "string",
      description: "Title or name of the dish exactly as written",
    },
    ingredients: {
      type: "array",
      description: "Each ingredient line with quantity as written",
      items: { type: "string" },
    },
    steps: {
      type: "array",
      description: "Cooking steps or method in reading order",
      items: { type: "string" },
    },
    secret_tip: {
      type: "string",
      description:
        "Any starred tip, special note, margin hint, or family trick",
    },
    attribution: {
      type: "string",
      description: "Whose recipe this is if mentioned, e.g. Bua ji or Nani",
    },
  },
} as const;

const PRISM_FOUR_QUESTION_RUBRIC = {
  category: {
    type: "choice",
    instructions:
      "Classify the primary theme of this Indian family voice note, call debrief, or scanned handwritten document.",
    criteria: {
      story:
        "Personal family memory, relative update, childhood anecdote, festival reflection, or letter",
      recipe: "Cooking instructions, dish name, ingredients, or kitchen tip",
      health_care:
        "Medicine, prescription, refill, symptom, knee/BP/sugar pain, doctor visit, or follow-up check",
      everyday_checkin:
        "Simple routine greeting, weather update, or short everyday check-in",
    },
  },
  call_urgency: {
    type: "score",
    instructions:
      "Rate how soon the adult child should call this family member back based on emotional warmth, longing, elapsed days since last call, or care cues.",
    criteria: [
      "relaxed",
      "warm_soon",
      "this_week",
      "call_today",
      "urgent_care",
    ],
  },
  unspoken_longing: {
    type: "noul",
    instructions:
      "Does the speaker subtly miss their child, feel lonely, or soften a wish to talk/visit (including classic Indian understatement like 'koi baat nahi, tu busy hoga' or 'jab time mile call karna')?",
  },
  subtle_health_watch: {
    type: "noul",
    instructions:
      "Is a health symptom, fatigue, pain, medicine refill, doctor visit, or care reminder tucked casually inside this message?",
  },
} as const;

const HEIRLOOM_SYNTHESIS_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "heirloomTitle",
    "heirloomTitleNative",
    "warmSummary",
    "extractedHighlights",
    "updatedCallSparks",
    "narrationScript",
  ],
  properties: {
    heirloomTitle: { type: "string" },
    heirloomTitleNative: { type: "string" },
    warmSummary: { type: "string" },
    extractedHighlights: {
      type: "array",
      items: { type: "string" },
    },
    updatedCallSparks: {
      type: "array",
      items: { type: "string" },
    },
    narrationScript: { type: "string" },
  },
} as const;

export interface SmokeCliOptions {
  listVoices: boolean;
  artifactPath: string | undefined;
}

export interface RunSmokeOptions {
  env?: NodeJS.ProcessEnv;
  dotEnvPath?: string;
  argv?: string[];
  fetchImpl?: typeof fetch;
  log?: Pick<Console, "log" | "error">;
}

function loadDotEnvFile(filePath: string): Record<string, string> {
  if (!existsSync(filePath)) return {};
  const parsed: Record<string, string> = {};
  const lines = readFileSync(filePath, "utf8").split(/\r?\n/);

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex <= 0) continue;

    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key) {
      parsed[key] = value;
    }
  }

  return parsed;
}

export function parseSmokeArgs(argv: string[]): SmokeCliOptions {
  let listVoices = false;
  let artifactPath: string | undefined;

  for (const arg of argv) {
    if (arg === "--list-voices") {
      listVoices = true;
    } else if (!arg.startsWith("--") && !artifactPath) {
      artifactPath = arg;
    }
  }

  return { listVoices, artifactPath };
}

function buildFallback16kMonoWav(durationSec = 1.2): Buffer {
  const sampleRate = 16_000;
  const numSamples = Math.floor(sampleRate * durationSec);
  const dataBytes = numSamples * 2;
  const buffer = Buffer.alloc(44 + dataBytes);

  buffer.write("RIFF", 0, "ascii");
  buffer.writeUInt32LE(36 + dataBytes, 4);
  buffer.write("WAVE", 8, "ascii");
  buffer.write("fmt ", 12, "ascii");
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36, "ascii");
  buffer.writeUInt32LE(dataBytes, 40);

  for (let i = 0; i < numSamples; i += 1) {
    const sample = Math.sin((2 * Math.PI * 220 * i) / sampleRate) * 0.15;
    buffer.writeInt16LE(Math.round(sample * 32767), 44 + i * 2);
  }

  return buffer;
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export async function runSmokeSarvam(
  options: RunSmokeOptions = {},
): Promise<number> {
  const logger = options.log ?? console;
  const resolvedDotEnvPath =
    options.dotEnvPath ??
    (options.env ? undefined : path.resolve(process.cwd(), ".env.local"));
  const dotEnvValues = resolvedDotEnvPath
    ? loadDotEnvFile(resolvedDotEnvPath)
    : {};
  const mergedEnv: NodeJS.ProcessEnv = {
    ...dotEnvValues,
    ...(options.env ?? process.env),
  };
  const env = getServerEnv(mergedEnv);
  const apiKey = env.sarvamApiKey;

  if (!apiKey) {
    logger.error(
      "[smoke-sarvam] Error: SARVAM_API_KEY is missing. Set SARVAM_API_KEY in .env.local or your shell before running live Sarvam smoke checks.",
    );
    return 1;
  }

  const fetchFn = options.fetchImpl ?? fetch;
  const cli = parseSmokeArgs(options.argv ?? process.argv.slice(2));
  const authHeaders = {
    "api-subscription-key": apiKey,
  };

  try {
    logger.log("=== Aangan Day-1 Live Sarvam 6-Endpoint Smoke Test ===");

    // Optional probe: dump valid bulbul:v4-flash speaker catalog via speaker: "__list__"
    if (cli.listVoices) {
      logger.log("\n[0/6] Probing bulbul:v4-flash speaker catalog (--list-voices)...");
      const probeRes = await fetchFn(SARVAM_TTS_ENDPOINT, {
        method: "POST",
        headers: {
          ...authHeaders,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "bulbul:v4-flash",
          text: "नमस्ते",
          language_code: "hi-IN",
          speaker: "__list__",
          output_audio_codec: "mp3",
        }),
      });
      const probeBody = await probeRes.text();
      logger.log(
        `[bulbul:v4-flash --list-voices] HTTP ${probeRes.status}: ${probeBody.slice(0, 1500)}`,
      );
    }

    // 1. Bulbul v4-flash TTS (MP3)
    logger.log("\n[1/6] Testing bulbul:v4-flash TTS (output_audio_codec='mp3')...");
    const ttsStart = Date.now();
    const ttsRes = await fetchFn(SARVAM_TTS_ENDPOINT, {
      method: "POST",
      headers: {
        ...authHeaders,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "bulbul:v4-flash",
        text: "नमस्ते बेटा, बुआ जी के गाजर हलवे की रेसिपी आज आँगन में भेज रही हूँ।",
        language_code: "hi-IN",
        speaker: "roopa_hi_companion",
        output_audio_codec: "mp3",
      }),
    });
    if (!ttsRes.ok) {
      throw new Error(
        `bulbul:v4-flash failed (${ttsRes.status}): ${await ttsRes.text()}`,
      );
    }
    const ttsJson = (await ttsRes.json()) as {
      request_id?: string | null;
      audios?: string[];
    };
    const mp3Bytes = Buffer.from(ttsJson.audios?.[0] ?? "", "base64");
    logger.log(
      `  OK (${Date.now() - ttsStart}ms) request_id=${ttsJson.request_id ?? "n/a"} mp3_bytes=${mp3Bytes.byteLength}`,
    );

    // 2. Saaras v4 STT (language_code='unknown' + JSON keyterms)
    logger.log(
      "\n[2/6] Testing saaras:v4 STT (language_code='unknown' + JSON keyterms)...",
    );
    const defaultWavPath = path.resolve(
      process.cwd(),
      "public/samples/voice-ma-recipe-hi.wav",
    );
    const wavBytes = existsSync(defaultWavPath)
      ? readFileSync(defaultWavPath)
      : buildFallback16kMonoWav();
    const sttForm = new FormData();
    sttForm.append(
      "file",
      new Blob([new Uint8Array(wavBytes)], { type: "audio/wav" }),
      "voice-ma-recipe-hi.wav",
    );
    sttForm.append("model", "saaras:v4");
    sttForm.append("mode", "transcribe");
    sttForm.append("language_code", "unknown");
    sttForm.append(
      "keyterms",
      JSON.stringify(["गाजर हलवा", "बुआ जी", "इलायची", "आँगन"]),
    );

    const sttStart = Date.now();
    const sttRes = await fetchFn(SARVAM_STT_ENDPOINT, {
      method: "POST",
      headers: authHeaders,
      body: sttForm,
    });
    if (!sttRes.ok) {
      throw new Error(
        `saaras:v4 failed (${sttRes.status}): ${await sttRes.text()}`,
      );
    }
    const sttJson = (await sttRes.json()) as {
      request_id?: string | null;
      transcript?: string;
      language_code?: string | null;
      language_probability?: number | null;
    };
    logger.log(
      `  OK (${Date.now() - sttStart}ms) lang=${sttJson.language_code ?? "unknown"} prob=${sttJson.language_probability ?? "null"} transcript="${(sttJson.transcript ?? "").slice(0, 120)}"`,
    );

    // 3. Mayura v1 Translate (modern-colloquial + roman, WITHOUT enable_preprocessing)
    logger.log(
      "\n[3/6] Testing mayura:v1 (roman + modern-colloquial, no enable_preprocessing)...",
    );
    const sampleHindi =
      "कोई बात नहीं बेटा, तू काम में बिज़ी होगा। जब टाइम मिले कॉल करना, घुटने की दवाई ले ली है।";
    const romanStart = Date.now();
    const romanRes = await fetchFn(SARVAM_TRANSLATE_ENDPOINT, {
      method: "POST",
      headers: {
        ...authHeaders,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "mayura:v1",
        input: sampleHindi,
        source_language_code: "hi-IN",
        target_language_code: "hi-IN",
        mode: "modern-colloquial",
        output_script: "roman",
        speaker_gender: "Female",
      }),
    });
    if (!romanRes.ok) {
      throw new Error(
        `mayura:v1 (roman) failed (${romanRes.status}): ${await romanRes.text()}`,
      );
    }
    const romanJson = (await romanRes.json()) as { translated_text?: string };

    const englishRes = await fetchFn(SARVAM_TRANSLATE_ENDPOINT, {
      method: "POST",
      headers: {
        ...authHeaders,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "mayura:v1",
        input: sampleHindi,
        source_language_code: "hi-IN",
        target_language_code: "en-IN",
        mode: "modern-colloquial",
        speaker_gender: "Female",
      }),
    });
    if (!englishRes.ok) {
      throw new Error(
        `mayura:v1 (en-IN) failed (${englishRes.status}): ${await englishRes.text()}`,
      );
    }
    const englishJson = (await englishRes.json()) as {
      translated_text?: string;
    };
    logger.log(
      `  OK (${Date.now() - romanStart}ms)\n    roman="${romanJson.translated_text ?? ""}"\n    en-IN="${englishJson.translated_text ?? ""}"`,
    );

    // 4. Sarvam Prism (/v2/systemone 4-question rubric)
    logger.log(
      "\n[4/6] Testing sarvam-prism (/v2/systemone 4-question subtext rubric)...",
    );
    const prismStart = Date.now();
    const prismRes = await fetchFn(SARVAM_PRISM_ENDPOINT, {
      method: "POST",
      headers: {
        ...authHeaders,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "sarvam-prism",
        state: sampleHindi,
        questions: PRISM_FOUR_QUESTION_RUBRIC,
      }),
    });
    if (!prismRes.ok) {
      throw new Error(
        `sarvam-prism failed (${prismRes.status}): ${await prismRes.text()}`,
      );
    }
    const prismJson = (await prismRes.json()) as {
      answers?: Record<string, unknown>;
    };
    logger.log(
      `  OK (${Date.now() - prismStart}ms) answers=${JSON.stringify(prismJson.answers ?? {})}`,
    );

    // 5. Sarvam-105B (/v2/chat/completions with reasoning_effort: null + max_tokens: 1500 + json_schema)
    logger.log(
      "\n[5/6] Testing sarvam-105b (reasoning_effort=null, max_tokens=1500, json_schema)...",
    );
    const llmStart = Date.now();
    const llmRes = await fetchFn(SARVAM_CHAT_ENDPOINT, {
      method: "POST",
      headers: {
        ...authHeaders,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "sarvam-105b",
        reasoning_effort: null,
        max_tokens: 1500,
        temperature: 0.4,
        messages: [
          {
            role: "system",
            content:
              "You are Aangan, an empathetic Indian family memory archivist. Return strict JSON matching the schema with exactly 3 specific call sparks.",
          },
          {
            role: "user",
            content: `Member: Ma (Mother, hi-IN). Note: "${sampleHindi}". English: "${englishJson.translated_text ?? ""}".`,
          },
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "heirloom_synthesis",
            strict: true,
            schema: HEIRLOOM_SYNTHESIS_JSON_SCHEMA,
          },
        },
      }),
    });
    if (!llmRes.ok) {
      throw new Error(
        `sarvam-105b failed (${llmRes.status}): ${await llmRes.text()}`,
      );
    }
    const llmJson = (await llmRes.json()) as {
      choices?: Array<{ message?: { content?: string | null } }>;
    };
    const llmContent = llmJson.choices?.[0]?.message?.content ?? "";
    logger.log(
      `  OK (${Date.now() - llmStart}ms) json_preview=${llmContent.slice(0, 220)}`,
    );

    // 6. Optional Sarvam Extract (sarvam-vision-v1, mode: 'basic') on JPEG path argument
    if (cli.artifactPath) {
      const resolvedImg = path.resolve(process.cwd(), cli.artifactPath);
      if (!existsSync(resolvedImg)) {
        throw new Error(`Artifact image not found at ${resolvedImg}`);
      }
      logger.log(
        `\n[6/6] Testing Sarvam Extract (sarvam-vision-v1, mode='basic') on ${resolvedImg}...`,
      );
      const imgBytes = readFileSync(resolvedImg);
      const extractForm = new FormData();
      extractForm.append(
        "file",
        new Blob([new Uint8Array(imgBytes)], { type: "image/jpeg" }),
        path.basename(resolvedImg),
      );
      extractForm.append("mode", "basic");
      extractForm.append("output_format", "json");
      extractForm.append("schema", JSON.stringify(RECIPE_EXTRACT_SCHEMA));

      const extractStart = Date.now();
      const submitRes = await fetchFn(SARVAM_DOC_EXTRACT_ENDPOINT, {
        method: "POST",
        headers: {
          ...authHeaders,
          "Idempotency-Key": `smoke-${randomUUID()}`,
        },
        body: extractForm,
      });
      if (!submitRes.ok) {
        throw new Error(
          `Sarvam Extract submit failed (${submitRes.status}): ${await submitRes.text()}`,
        );
      }
      const submitJson = (await submitRes.json()) as {
        job_id: string;
        status: string;
      };
      logger.log(`  Submitted job_id=${submitJson.job_id} (${submitJson.status})`);

      let terminalStatus = submitJson.status;
      for (let attempt = 0; attempt < 20; attempt += 1) {
        if (
          terminalStatus === "completed" ||
          terminalStatus === "partially_completed" ||
          terminalStatus === "failed" ||
          terminalStatus === "rejected"
        ) {
          break;
        }
        await sleep(2000);
        const statusRes = await fetchFn(
          `${SARVAM_DOC_JOB_BASE}/${encodeURIComponent(submitJson.job_id)}/status`,
          { headers: authHeaders },
        );
        if (!statusRes.ok) {
          throw new Error(
            `Sarvam Extract status poll failed (${statusRes.status}): ${await statusRes.text()}`,
          );
        }
        const statusJson = (await statusRes.json()) as { status: string };
        terminalStatus = statusJson.status;
      }

      if (
        terminalStatus !== "completed" &&
        terminalStatus !== "partially_completed"
      ) {
        throw new Error(
          `Sarvam Extract ended with status=${terminalStatus} for job_id=${submitJson.job_id}`,
        );
      }

      const resultsRes = await fetchFn(
        `${SARVAM_DOC_JOB_BASE}/${encodeURIComponent(submitJson.job_id)}/results?format=json`,
        { headers: authHeaders },
      );
      if (!resultsRes.ok) {
        throw new Error(
          `Sarvam Extract results fetch failed (${resultsRes.status}): ${await resultsRes.text()}`,
        );
      }
      const resultsJson = (await resultsRes.json()) as {
        result?: Record<string, unknown>;
        annotations?: Record<string, unknown>;
      };
      logger.log(
        `  OK (${Date.now() - extractStart}ms) status=${terminalStatus} keys=${Object.keys(resultsJson.result ?? {}).join(",")} annotation_keys=${Object.keys(resultsJson.annotations ?? {}).join(",")}`,
      );
    } else {
      logger.log(
        "\n[6/6] Skipped Sarvam Extract (pass a JPEG path to run, e.g. `npx tsx scripts/smoke-sarvam.ts ./public/samples/artifact-recipe-hi.jpg`).",
      );
    }

    logger.log("\nAll requested Sarvam smoke checks passed!");
    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logger.error(`[smoke-sarvam] Failed: ${message}`);
    return 1;
  }
}

const isDirectCliExecution =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectCliExecution) {
  void runSmokeSarvam().then((code) => {
    process.exit(code);
  });
}
