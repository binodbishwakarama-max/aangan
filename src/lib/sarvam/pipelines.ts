import fs from "node:fs/promises";
import path from "node:path";
import { nanoid } from "nanoid";
import {
  ArtifactKindSchema,
  HeirloomMemorySchema,
  type ArtifactKind,
  type CallSpark,
  type Courtyard,
  type FamilyMember,
  type HeirloomMemory,
  type HeirloomMemoryType,
  type SupportedLanguageCode,
} from "@/types/domain";
import type { PrismResult, SarvamStepTelemetry } from "@/types/telemetry";
import { isSupportedLanguage } from "@/lib/i18n/languages";
import {
  fetchExtractResults,
  fetchParseResults,
  mapExtractResultToStructuredData,
  pollDocJobStatus,
  submitExtractJob,
  submitParseJob,
} from "@/lib/sarvam/doc-ai";
import { synthesizeHeirloom } from "@/lib/sarvam/llm";
import { translateText } from "@/lib/sarvam/mayura";
import { evaluateSubtextPrism } from "@/lib/sarvam/prism";
import { findMatchedKeyterms, transcribeVoice } from "@/lib/sarvam/saaras";
import {
  getBlobStorage,
  getStorage,
  type BlobAdapter,
  type StorageAdapter,
} from "@/lib/store";

const ARTIFACT_WALL_CLOCK_TIMEOUT_MS = 60_000;
const SYNTH_LOCK_TTL_SECONDS = 20;
const KID_DEBRIEF_RESET_DRIFT_SCORE = 0.05;

export class PipelineError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "PipelineError";
    this.status = status;
    this.code = code;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export type VoiceStreamEvent =
  | {
      event: "transcript";
      transcript: string;
      languageCode: string;
      languageProbability: number | null;
      matchedKeyterms: string[];
      latencyMs: number;
    }
  | {
      event: "prism";
      prism: PrismResult;
      latencyMs: number;
    }
  | {
      event: "complete";
      memory: HeirloomMemory;
      member: FamilyMember;
      courtyard: Courtyard;
    }
  | {
      event: "error";
      message: string;
    };

export interface RunVoicePipelineOptions {
  courtyardCode: string;
  memberId: string;
  audioBuffer?: Buffer;
  filename?: string;
  mimeType?: string;
  textNote?: string;
  source: "parent_ghar" | "kid_debrief" | "demo_sample";
  storage?: StorageAdapter;
  blob?: BlobAdapter;
  onEvent?: (ev: VoiceStreamEvent) => void;
}

export interface StartArtifactJobOptions {
  courtyardCode: string;
  memberId: string;
  fileBuffer: Buffer;
  filename: string;
  mimeType: string;
  artifactKind: ArtifactKind;
  storage?: StorageAdapter;
  blob?: BlobAdapter;
}

export interface AdvanceArtifactJobOptions {
  courtyardCode: string;
  memoryId: string;
  nowMs?: number;
  storage?: StorageAdapter;
  blob?: BlobAdapter;
}

function normalizeSupportedLanguage(
  raw: string | null | undefined,
  fallback: SupportedLanguageCode,
): SupportedLanguageCode {
  const cleaned = raw?.trim();
  if (!cleaned) return fallback;
  if (cleaned === "or-IN") return "od-IN";
  if (isSupportedLanguage(cleaned)) return cleaned;
  return fallback;
}

function guessAudioExt(filename?: string, mimeType?: string): string {
  const extFromName = filename
    ? path.extname(filename).replace(/^\./, "").toLowerCase()
    : "";
  if (
    extFromName === "wav" ||
    extFromName === "webm" ||
    extFromName === "m4a" ||
    extFromName === "mp3" ||
    extFromName === "ogg"
  ) {
    return extFromName;
  }
  const cleanMime = mimeType?.split(";")[0]?.trim().toLowerCase();
  switch (cleanMime) {
    case "audio/webm":
      return "webm";
    case "audio/mp4":
    case "audio/m4a":
      return "m4a";
    case "audio/mpeg":
      return "mp3";
    case "audio/ogg":
      return "ogg";
    default:
      return "wav";
  }
}

function guessArtifactExt(filename?: string, mimeType?: string): string {
  const cleanMime = mimeType?.split(";")[0]?.trim().toLowerCase();
  if (cleanMime === "application/pdf") return "pdf";
  if (cleanMime === "image/png") return "png";
  if (cleanMime === "image/jpeg") return "jpg";

  const extFromName = filename
    ? path.extname(filename).replace(/^\./, "").toLowerCase()
    : "";
  if (extFromName === "pdf" || extFromName === "png") {
    return extFromName;
  }
  return "jpg";
}

function hasNonLatinScript(text: string): boolean {
  return /[^\u0000-\u024F\u1E00-\u1EFF\s\p{P}\p{N}\p{S}]/u.test(text);
}

function buildUpdatedCallSparks(
  questions: [string, string, string],
  contextNote: string,
  category: PrismResult["category"],
): CallSpark[] {
  return questions.map((question, idx) => ({
    id: `spark-${nanoid(8)}-${idx + 1}`,
    question,
    contextNote,
    category,
    discussed: false,
  }));
}

export async function runVoicePipeline(
  opts: RunVoicePipelineOptions,
): Promise<{
  memory: HeirloomMemory;
  member: FamilyMember;
  courtyard: Courtyard;
}> {
  const store = opts.storage ?? getStorage();
  const blobStore = opts.blob ?? getBlobStorage();

  try {
    const courtyard = await store.getCourtyard(opts.courtyardCode);
    if (!courtyard) {
      throw new PipelineError(
        404,
        "COURTYARD_NOT_FOUND",
        `Courtyard not found: ${opts.courtyardCode}`,
      );
    }

    const member = courtyard.members.find((m) => m.id === opts.memberId);
    if (!member) {
      throw new PipelineError(
        404,
        "MEMBER_NOT_FOUND",
        `Family member not found: ${opts.memberId}`,
      );
    }

    const hasAudio = Boolean(opts.audioBuffer && opts.audioBuffer.byteLength > 0);
    const trimmedTextNote = opts.textNote?.trim() ?? "";
    if (!hasAudio && !trimmedTextNote) {
      throw new PipelineError(
        400,
        "EMPTY_VOICE_INPUT",
        "Provide either an audio recording or a text debrief note.",
      );
    }

    const pipelineStarted = performance.now();
    const memoryId = `mem-${nanoid(10)}`;
    const steps: SarvamStepTelemetry[] = [];

    let audioUrl: string | undefined;
    let transcript = "";
    let rawDetectedLang = "en-IN";
    let languageProbability: number | null = null;
    let matchedKeyterms: string[] = [];

    if (hasAudio && opts.audioBuffer) {
      const ext = guessAudioExt(opts.filename, opts.mimeType);
      const safeMime = opts.mimeType || "audio/wav";
      const safeFilename = opts.filename || `${memoryId}.${ext}`;

      const uploaded = await blobStore.putMedia(
        `courtyards/${opts.courtyardCode}/voice/${memoryId}.${ext}`,
        opts.audioBuffer,
        safeMime,
      );
      audioUrl = uploaded.url;

      const sttRes = await transcribeVoice(
        opts.audioBuffer,
        safeFilename,
        safeMime,
        courtyard.familyDictionary,
      );
      steps.push(sttRes.telemetry);
      transcript = sttRes.transcript;
      rawDetectedLang = sttRes.languageCode;
      languageProbability = sttRes.languageProbability;
      matchedKeyterms = sttRes.matchedKeyterms;

      opts.onEvent?.({
        event: "transcript",
        transcript,
        languageCode: rawDetectedLang,
        languageProbability,
        matchedKeyterms,
        latencyMs: sttRes.telemetry.latencyMs,
      });
    } else {
      transcript = trimmedTextNote;
      rawDetectedLang = hasNonLatinScript(transcript)
        ? member.preferredLanguage
        : "en-IN";
      languageProbability = 1;
      matchedKeyterms = findMatchedKeyterms(
        transcript,
        courtyard.familyDictionary,
      );

      opts.onEvent?.({
        event: "transcript",
        transcript,
        languageCode: rawDetectedLang,
        languageProbability: 1,
        matchedKeyterms,
        latencyMs: 0,
      });
    }

    const originalLanguage = normalizeSupportedLanguage(
      rawDetectedLang,
      member.preferredLanguage,
    );
    const stateText = transcript.trim() || `Warm check-in from ${member.name}`;

    // Emit sarvam-prism Subtext Pulse IMMEDIATELY when it resolves — never wait for sarvam-105b!
    const prismPromise = evaluateSubtextPrism({ state: stateText }).then(
      (res) => {
        opts.onEvent?.({
          event: "prism",
          prism: res.prism,
          latencyMs: res.telemetry.latencyMs,
        });
        return res;
      },
    );

    const translations: Record<string, string> = {};
    const translateSteps: SarvamStepTelemetry[] = [];

    const translationTasks: Promise<void>[] = [];
    if (originalLanguage !== "en-IN") {
      translationTasks.push(
        translateText({
          input: stateText,
          sourceLang: originalLanguage,
          targetLang: "en-IN",
          mode: "modern-colloquial",
        })
          .then((enRes) => {
            translations["en-IN"] = enRes.translatedText || stateText;
            translateSteps.push(enRes.telemetry);
          })
          .catch(() => {
            translations["en-IN"] = stateText;
          }),
      );
    } else {
      translations["en-IN"] = stateText;
      if (
        opts.source === "kid_debrief" &&
        member.preferredLanguage !== "en-IN"
      ) {
        translationTasks.push(
          translateText({
            input: stateText,
            sourceLang: "en-IN",
            targetLang: member.preferredLanguage,
            mode: "modern-colloquial",
            speakerGender: member.speakerGender,
          })
            .then((memberRes) => {
              if (memberRes.translatedText) {
                translations[member.preferredLanguage] =
                  memberRes.translatedText;
              }
              translateSteps.push(memberRes.telemetry);
            })
            .catch(() => undefined),
        );
      }
    }

    const [prismRes] = await Promise.all([
      prismPromise,
      Promise.all(translationTasks),
    ]);
    steps.push(prismRes.telemetry, ...translateSteps);

    const englishText = translations["en-IN"] || stateText;
    const recentMemoryTitles = courtyard.memories
      .filter((m) => m.memberId === member.id && m.status === "ready" && m.title)
      .slice(0, 3)
      .map((m) => m.title);

    const memoryType: HeirloomMemoryType =
      opts.source === "kid_debrief" ? "call_debrief" : "voice_memory";

    const llmRes = await synthesizeHeirloom({
      memberName: member.name,
      relation: member.relation,
      preferredLanguage: member.preferredLanguage,
      originalLanguage,
      originalText: stateText,
      translatedText: englishText,
      prism: prismRes.prism,
      recentMemoryTitles,
      sourceType: memoryType,
    });
    steps.push(llmRes.telemetry);

    const nowIso = new Date().toISOString();
    const totalLatencyMs = Math.max(
      0,
      Math.round(performance.now() - pipelineStarted),
    );

    const newMemory = HeirloomMemorySchema.parse({
      id: memoryId,
      courtyardId: opts.courtyardCode,
      memberId: member.id,
      type: memoryType,
      status: "ready",
      stage: "ready",
      createdAt: nowIso,
      originalLanguage,
      originalText: stateText,
      translations,
      title: llmRes.synthesis.heirloomTitle,
      titleNative: llmRes.synthesis.heirloomTitleNative,
      warmSummary: llmRes.synthesis.warmSummary,
      extractedHighlights: llmRes.synthesis.extractedHighlights,
      narrationScript: llmRes.synthesis.narrationScript,
      ...(audioUrl ? { audioUrl } : {}),
      narrationAudioUrls: {},
      prismResult: prismRes.prism,
      sarvamTelemetry: {
        steps,
        detectedLanguage: rawDetectedLang,
        languageProbability,
        matchedKeyterms,
        llmFallbackUsed: llmRes.fallbackUsed,
        totalLatencyMs,
      },
    });

    const nextSparks = buildUpdatedCallSparks(
      llmRes.synthesis.updatedCallSparks,
      llmRes.synthesis.warmSummary,
      prismRes.prism.category,
    );

    const updatedCourtyard = await store.updateCourtyardAtomic(
      opts.courtyardCode,
      (current) => ({
        ...current,
        updatedAt: nowIso,
        memories: [newMemory, ...current.memories],
        members: current.members.map((m) => {
          if (m.id !== member.id) return m;
          return {
            ...m,
            callSparks: nextSparks,
            ...(opts.source === "kid_debrief"
              ? {
                  lastMeaningfulCallAt: nowIso,
                  driftScore: KID_DEBRIEF_RESET_DRIFT_SCORE,
                }
              : {}),
          };
        }),
      }),
    );

    const updatedMember =
      updatedCourtyard.members.find((m) => m.id === member.id) ?? member;
    const savedMemory =
      updatedCourtyard.memories.find((m) => m.id === memoryId) ?? newMemory;

    opts.onEvent?.({
      event: "complete",
      memory: savedMemory,
      member: updatedMember,
      courtyard: updatedCourtyard,
    });

    return {
      memory: savedMemory,
      member: updatedMember,
      courtyard: updatedCourtyard,
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Voice pipeline failed";
    opts.onEvent?.({ event: "error", message });
    throw err;
  }
}

export async function startArtifactJob(
  opts: StartArtifactJobOptions,
): Promise<{
  memoryId: string;
  status: "processing";
  stage: "extracting";
  memory: HeirloomMemory;
}> {
  const store = opts.storage ?? getStorage();
  const blobStore = opts.blob ?? getBlobStorage();

  const courtyard = await store.getCourtyard(opts.courtyardCode);
  if (!courtyard) {
    throw new PipelineError(
      404,
      "COURTYARD_NOT_FOUND",
      `Courtyard not found: ${opts.courtyardCode}`,
    );
  }

  const member = courtyard.members.find((m) => m.id === opts.memberId);
  if (!member) {
    throw new PipelineError(
      404,
      "MEMBER_NOT_FOUND",
      `Family member not found: ${opts.memberId}`,
    );
  }

  const memoryId = `mem-${nanoid(10)}`;
  const nowIso = new Date().toISOString();
  const ext = guessArtifactExt(opts.filename, opts.mimeType);
  const safeFilename = opts.filename || `${memoryId}.${ext}`;

  const uploaded = await blobStore.putMedia(
    `courtyards/${opts.courtyardCode}/artifacts/${memoryId}.${ext}`,
    opts.fileBuffer,
    opts.mimeType,
  );

  const extractJob = await submitExtractJob(
    opts.fileBuffer,
    safeFilename,
    opts.mimeType,
    opts.artifactKind,
    `extract-${memoryId}`,
    member.preferredLanguage,
  );

  const initialStep: SarvamStepTelemetry = {
    ...extractJob.telemetry,
    meta: {
      ...(extractJob.telemetry.meta ?? {}),
      artifactKind: opts.artifactKind,
      filename: safeFilename,
      mimeType: opts.mimeType,
    },
  };

  const pendingMemory = HeirloomMemorySchema.parse({
    id: memoryId,
    courtyardId: opts.courtyardCode,
    memberId: member.id,
    type: "artifact_scan",
    status: "processing",
    stage: "extracting",
    createdAt: nowIso,
    startedAt: nowIso,
    originalLanguage: member.preferredLanguage,
    originalText: "",
    translations: {},
    title: "Scanning family heirloom…",
    warmSummary: "",
    extractedHighlights: [],
    ...(opts.artifactKind === "prescription"
      ? {
          structuredData: {
            kind: "prescription" as const,
            medications: [],
            careAdvice: [],
          },
        }
      : {}),
    narrationAudioUrls: {},
    artifactImageUrl: uploaded.url,
    extractJobId: extractJob.jobId,
    extractMode: "extract",
    parseFallbackAttempted: false,
    sarvamTelemetry: {
      steps: [initialStep],
      extractJobId: extractJob.jobId,
      extractMode: "extract",
    },
  });

  const updatedCourtyard = await store.updateCourtyardAtomic(
    opts.courtyardCode,
    (current) => ({
      ...current,
      updatedAt: nowIso,
      memories: [pendingMemory, ...current.memories],
    }),
  );

  const savedMemory =
    updatedCourtyard.memories.find((m) => m.id === memoryId) ?? pendingMemory;

  return {
    memoryId,
    status: "processing",
    stage: "extracting",
    memory: savedMemory,
  };
}

function resolveStoredArtifactMeta(memory: HeirloomMemory): {
  artifactKind: ArtifactKind;
  filename: string;
} {
  const firstMeta = memory.sarvamTelemetry?.steps?.[0]?.meta;
  const rawKind = firstMeta?.artifactKind ?? firstMeta?.kind;
  const parsedKind = ArtifactKindSchema.safeParse(rawKind);
  const artifactKind: ArtifactKind = parsedKind.success
    ? parsedKind.data
    : memory.structuredData?.kind ?? "auto";

  const rawFilename = firstMeta?.filename;
  const filename =
    typeof rawFilename === "string" && rawFilename.trim()
      ? rawFilename.trim()
      : `${memory.id}.jpg`;

  return { artifactKind, filename };
}

async function readOriginalArtifactBytes(
  artifactImageUrl: string,
  blobStore: BlobAdapter,
): Promise<{ buffer: Buffer; contentType: string }> {
  if (artifactImageUrl.startsWith("/samples/")) {
    const sampleName = path.basename(artifactImageUrl);
    const fullPath = path.join(process.cwd(), "public", "samples", sampleName);
    const buffer = await fs.readFile(fullPath);
    const ext = path.extname(sampleName).toLowerCase();
    const contentType =
      ext === ".png"
        ? "image/png"
        : ext === ".pdf"
          ? "application/pdf"
          : "image/jpeg";
    return { buffer, contentType };
  }
  return blobStore.getMediaBytes(artifactImageUrl);
}

async function persistMemoryPatch(
  store: StorageAdapter,
  courtyardCode: string,
  memoryId: string,
  patcher: (currentMemory: HeirloomMemory) => HeirloomMemory,
): Promise<{ memory: HeirloomMemory; member?: FamilyMember }> {
  const updatedCourtyard = await store.updateCourtyardAtomic(
    courtyardCode,
    (current) => ({
      ...current,
      updatedAt: new Date().toISOString(),
      memories: current.memories.map((m) =>
        m.id === memoryId ? HeirloomMemorySchema.parse(patcher(m)) : m,
      ),
    }),
  );

  const memory = updatedCourtyard.memories.find((m) => m.id === memoryId);
  if (!memory) {
    throw new PipelineError(
      404,
      "MEMORY_NOT_FOUND",
      `Memory not found: ${memoryId}`,
    );
  }
  const member = updatedCourtyard.members.find(
    (m) => m.id === memory.memberId,
  );
  return { memory, member };
}

export async function advanceArtifactJob(
  opts: AdvanceArtifactJobOptions,
): Promise<{ memory: HeirloomMemory; member?: FamilyMember }> {
  const store = opts.storage ?? getStorage();
  const blobStore = opts.blob ?? getBlobStorage();

  const courtyard = await store.getCourtyard(opts.courtyardCode);
  if (!courtyard) {
    throw new PipelineError(
      404,
      "COURTYARD_NOT_FOUND",
      `Courtyard not found: ${opts.courtyardCode}`,
    );
  }

  const memory = courtyard.memories.find((m) => m.id === opts.memoryId);
  if (!memory) {
    throw new PipelineError(
      404,
      "MEMORY_NOT_FOUND",
      `Memory not found: ${opts.memoryId}`,
    );
  }

  const member = courtyard.members.find((m) => m.id === memory.memberId);

  if (
    memory.status === "ready" ||
    memory.status === "failed" ||
    memory.stage === "ready" ||
    memory.stage === "failed"
  ) {
    return { memory, member };
  }

  const stage = memory.stage ?? "extracting";
  const startedAtMs = Date.parse(memory.startedAt || memory.createdAt);
  const checkTimedOut = () => {
    const currentNow = opts.nowMs ?? Date.now();
    return (
      Number.isFinite(startedAtMs) &&
      currentNow - startedAtMs > ARTIFACT_WALL_CLOCK_TIMEOUT_MS
    );
  };

  const handleWallClockTimeout = async () => {
    if (memory.rawExtractedText && memory.rawExtractedText.trim().length > 0) {
      return persistMemoryPatch(
        store,
        opts.courtyardCode,
        opts.memoryId,
        (curr) => ({
          ...curr,
          stage: "synthesizing",
        }),
      );
    }
    return persistMemoryPatch(
      store,
      opts.courtyardCode,
      opts.memoryId,
      (curr) => ({
        ...curr,
        status: "failed",
        stage: "failed",
        errorMessage:
          "Document scan exceeded the 60-second processing window. Please retry with a clearer photo.",
      }),
    );
  };

  const startParseFallbackOrFail = async (reasonMessage: string) => {
    if (memory.parseFallbackAttempted || !memory.artifactImageUrl) {
      return persistMemoryPatch(
        store,
        opts.courtyardCode,
        opts.memoryId,
        (curr) => ({
          ...curr,
          status: "failed",
          stage: "failed",
          errorMessage: reasonMessage,
        }),
      );
    }

    const { filename } = resolveStoredArtifactMeta(memory);
    const media = await readOriginalArtifactBytes(
      memory.artifactImageUrl,
      blobStore,
    );
    const parseJob = await submitParseJob(
      media.buffer,
      filename,
      media.contentType,
      member?.preferredLanguage,
      `parse-${memory.id}`,
    );

    return persistMemoryPatch(
      store,
      opts.courtyardCode,
      opts.memoryId,
      (curr) => ({
        ...curr,
        stage: "parsing_fallback",
        parseJobId: parseJob.jobId,
        extractMode: "parse",
        parseFallbackAttempted: true,
        sarvamTelemetry: {
          ...(curr.sarvamTelemetry ?? { steps: [] }),
          extractMode: "parse",
          steps: [
            ...(curr.sarvamTelemetry?.steps ?? []),
            parseJob.telemetry,
          ],
        },
      }),
    );
  };

  if (stage === "extracting") {
    if (checkTimedOut()) {
      return handleWallClockTimeout();
    }

    if (!memory.extractJobId) {
      return persistMemoryPatch(
        store,
        opts.courtyardCode,
        opts.memoryId,
        (curr) => ({
          ...curr,
          status: "failed",
          stage: "failed",
          errorMessage: "Missing Sarvam Extract job ID.",
        }),
      );
    }

    const poll = await pollDocJobStatus(memory.extractJobId);
    if (!poll.isTerminal) {
      if (checkTimedOut()) {
        return handleWallClockTimeout();
      }
      return { memory, member };
    }

    if (!poll.isUsable) {
      return startParseFallbackOrFail(
        "Sarvam Document AI could not extract legible text from this scan.",
      );
    }

    const { artifactKind } = resolveStoredArtifactMeta(memory);
    const extracted = await fetchExtractResults(
      memory.extractJobId,
      artifactKind,
    );

    if (extracted.isSparse && !memory.parseFallbackAttempted) {
      return startParseFallbackOrFail(
        "Handwriting extraction was too sparse to build an heirloom card.",
      );
    }

    const structuredData = mapExtractResultToStructuredData(
      extracted.result,
      artifactKind,
    );

    return persistMemoryPatch(
      store,
      opts.courtyardCode,
      opts.memoryId,
      (curr) => ({
        ...curr,
        stage: "synthesizing",
        extractMode: "extract",
        rawExtractedText: extracted.plainText,
        originalText: extracted.plainText,
        annotations: extracted.annotations,
        ...(structuredData ? { structuredData } : {}),
      }),
    );
  }

  if (stage === "parsing_fallback") {
    if (checkTimedOut()) {
      return handleWallClockTimeout();
    }

    if (!memory.parseJobId) {
      return persistMemoryPatch(
        store,
        opts.courtyardCode,
        opts.memoryId,
        (curr) => ({
          ...curr,
          status: "failed",
          stage: "failed",
          errorMessage: "Missing Sarvam Parse fallback job ID.",
        }),
      );
    }

    const poll = await pollDocJobStatus(memory.parseJobId);
    if (!poll.isTerminal) {
      if (checkTimedOut()) {
        return handleWallClockTimeout();
      }
      return { memory, member };
    }

    if (!poll.isUsable) {
      if (memory.rawExtractedText && memory.rawExtractedText.trim()) {
        return persistMemoryPatch(
          store,
          opts.courtyardCode,
          opts.memoryId,
          (curr) => ({
            ...curr,
            stage: "synthesizing",
          }),
        );
      }
      return persistMemoryPatch(
        store,
        opts.courtyardCode,
        opts.memoryId,
        (curr) => ({
          ...curr,
          status: "failed",
          stage: "failed",
          errorMessage: "Sarvam Parse fallback failed on this document.",
        }),
      );
    }

    const parsed = await fetchParseResults(memory.parseJobId);
    const combinedText =
      parsed.plainText.trim() || memory.rawExtractedText?.trim() || "";

    if (!combinedText) {
      return persistMemoryPatch(
        store,
        opts.courtyardCode,
        opts.memoryId,
        (curr) => ({
          ...curr,
          status: "failed",
          stage: "failed",
          errorMessage: "No legible handwriting or text found on this scan.",
        }),
      );
    }

    return persistMemoryPatch(
      store,
      opts.courtyardCode,
      opts.memoryId,
      (curr) => ({
        ...curr,
        stage: "synthesizing",
        extractMode: "parse",
        rawExtractedText: combinedText,
        originalText: combinedText,
        annotations:
          parsed.annotations.length > 0
            ? parsed.annotations
            : curr.annotations,
      }),
    );
  }

  if (stage === "synthesizing") {
    const lockKey = `lock:synth:${opts.memoryId}`;
    const lockAcquired = await store.acquireLock(
      lockKey,
      SYNTH_LOCK_TTL_SECONDS,
    );
    if (!lockAcquired) {
      return { memory, member };
    }

    try {
      const freshCourtyard = await store.getCourtyard(opts.courtyardCode);
      if (!freshCourtyard) {
        throw new PipelineError(
          404,
          "COURTYARD_NOT_FOUND",
          `Courtyard not found: ${opts.courtyardCode}`,
        );
      }

      const freshMemory = freshCourtyard.memories.find(
        (m) => m.id === opts.memoryId,
      );
      if (!freshMemory) {
        throw new PipelineError(
          404,
          "MEMORY_NOT_FOUND",
          `Memory not found: ${opts.memoryId}`,
        );
      }
      const freshMember = freshCourtyard.members.find(
        (m) => m.id === freshMemory.memberId,
      );

      if (
        freshMemory.status === "ready" ||
        freshMemory.status === "failed" ||
        freshMemory.stage !== "synthesizing"
      ) {
        return { memory: freshMemory, member: freshMember };
      }

      const sourceText =
        (freshMemory.rawExtractedText || freshMemory.originalText || "").trim() ||
        `Scanned heirloom from ${freshMember?.name ?? "family"}`;

      const [prismRes, enTranslateOutcome] = await Promise.all([
        evaluateSubtextPrism({ state: sourceText }),
        translateText({
          input: sourceText,
          sourceLang: "auto",
          targetLang: "en-IN",
          mode: "modern-colloquial",
        }).catch(() => ({
          translatedText: sourceText,
          sourceLanguageCode: freshMemory.originalLanguage,
          telemetry: undefined,
        })),
      ]);

      const resolvedOriginalLang = normalizeSupportedLanguage(
        enTranslateOutcome.sourceLanguageCode,
        freshMemory.originalLanguage,
      );
      const englishText = enTranslateOutcome.translatedText || sourceText;

      const recentMemoryTitles = freshCourtyard.memories
        .filter(
          (m) =>
            m.id !== freshMemory.id &&
            m.memberId === freshMemory.memberId &&
            m.status === "ready" &&
            m.title,
        )
        .slice(0, 3)
        .map((m) => m.title);

      const llmRes = await synthesizeHeirloom({
        memberName: freshMember?.name ?? "Family",
        relation: freshMember?.relation ?? "Family",
        preferredLanguage:
          freshMember?.preferredLanguage ?? resolvedOriginalLang,
        originalLanguage: resolvedOriginalLang,
        originalText: sourceText,
        translatedText: englishText,
        prism: prismRes.prism,
        recentMemoryTitles,
        sourceType: "artifact_scan",
      });

      const priorSteps = freshMemory.sarvamTelemetry?.steps ?? [];
      const allSteps: SarvamStepTelemetry[] = [
        ...priorSteps,
        prismRes.telemetry,
        ...(enTranslateOutcome.telemetry ? [enTranslateOutcome.telemetry] : []),
        llmRes.telemetry,
      ];
      const totalLatencyMs = allSteps.reduce((sum, s) => sum + s.latencyMs, 0);
      const matchedKeyterms = findMatchedKeyterms(
        sourceText,
        freshCourtyard.familyDictionary,
      );
      const nextSparks = buildUpdatedCallSparks(
        llmRes.synthesis.updatedCallSparks,
        llmRes.synthesis.warmSummary,
        prismRes.prism.category,
      );

      const nowIso = new Date().toISOString();
      const updatedCourtyard = await store.updateCourtyardAtomic(
        opts.courtyardCode,
        (current) => ({
          ...current,
          updatedAt: nowIso,
          memories: current.memories.map((m) => {
            if (m.id !== freshMemory.id) return m;
            return HeirloomMemorySchema.parse({
              ...m,
              status: "ready",
              stage: "ready",
              originalLanguage: resolvedOriginalLang,
              originalText: sourceText,
              translations: {
                ...m.translations,
                "en-IN": englishText,
              },
              title: llmRes.synthesis.heirloomTitle,
              titleNative: llmRes.synthesis.heirloomTitleNative,
              warmSummary: llmRes.synthesis.warmSummary,
              extractedHighlights: llmRes.synthesis.extractedHighlights,
              narrationScript: llmRes.synthesis.narrationScript,
              prismResult: prismRes.prism,
              sarvamTelemetry: {
                steps: allSteps,
                detectedLanguage: resolvedOriginalLang,
                matchedKeyterms,
                extractJobId: m.extractJobId,
                extractMode: m.extractMode,
                llmFallbackUsed: llmRes.fallbackUsed,
                totalLatencyMs,
              },
            });
          }),
          members: current.members.map((m) =>
            m.id === freshMemory.memberId
              ? { ...m, callSparks: nextSparks }
              : m,
          ),
        }),
      );

      const savedMemory = updatedCourtyard.memories.find(
        (m) => m.id === freshMemory.id,
      )!;
      const savedMember = updatedCourtyard.members.find(
        (m) => m.id === freshMemory.memberId,
      );
      return { memory: savedMemory, member: savedMember };
    } finally {
      await store.releaseLock(lockKey);
    }
  }

  return { memory, member };
}
