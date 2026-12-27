import type {
  AnnotationHighlightGroup,
  ArtifactKind,
  NormalizedAnnotation,
  NormalizedBox,
  StructuredArtifactData,
} from "@/types/domain";
import type { SarvamStepTelemetry } from "@/types/telemetry";
import { sarvamFetchForm, sarvamFetchJson } from "@/lib/sarvam/client";
import { SarvamApiError, measureSarvamStep } from "@/lib/sarvam/errors";
import { SARVAM_ENDPOINTS, SARVAM_MODELS } from "@/lib/sarvam/models";

const DOC_AI_EXTRACT_ENDPOINT = "https://api.sarvam.ai/doc-ai/v1/job/extract";
const DOC_AI_PARSE_ENDPOINT = "https://api.sarvam.ai/doc-ai/v1/job/parse";
const DOC_AI_JOB_BASE_ENDPOINT = "https://api.sarvam.ai/doc-ai/v1/job";
const DOC_AI_MODEL = "sarvam-vision-v1";

export type DocJobStatus =
  | "pending"
  | "running"
  | "completed"
  | "partially_completed"
  | "failed"
  | "rejected";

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
      description:
        "Whose recipe this is if mentioned, e.g. Bua ji or Nani",
    },
  },
} as const;

const PRESCRIPTION_EXTRACT_SCHEMA = {
  type: "object",
  properties: {
    doctor_or_clinic: {
      type: "string",
      description: "Doctor name and/or clinic name",
    },
    date: {
      type: "string",
      description: "Date written on the note",
    },
    medications: {
      type: "array",
      description:
        "Each prescribed medicine line including strength, dosage pattern (e.g. 1-0-0), and timing",
      items: { type: "string" },
    },
    care_advice: {
      type: "array",
      description: "Non-medicine lifestyle or home-care instructions",
      items: { type: "string" },
    },
    follow_up_date: {
      type: "string",
      description: "Next follow-up visit date or test reminder",
    },
  },
} as const;

const LETTER_EXTRACT_SCHEMA = {
  type: "object",
  properties: {
    salutation: {
      type: "string",
      description: "Opening greeting or recipient name",
    },
    date_or_place: {
      type: "string",
      description: "Date, year, or city/village written on the letter",
    },
    body_text: {
      type: "string",
      description: "Main handwritten text in original language",
    },
    people_and_places: {
      type: "array",
      description:
        "Names of relatives, friends, or hometown places mentioned",
      items: { type: "string" },
    },
    signed_by: {
      type: "string",
      description: "Closing name or signature",
    },
  },
} as const;

const AUTO_EXTRACT_SCHEMA = {
  type: "object",
  properties: {
    ...RECIPE_EXTRACT_SCHEMA.properties,
    ...PRESCRIPTION_EXTRACT_SCHEMA.properties,
    ...LETTER_EXTRACT_SCHEMA.properties,
  },
} as const;

interface RawDocStartJobResponse {
  job_id?: string;
  status?: string;
  run_id?: string;
}

interface RawDocStatusResponse {
  job_id?: string;
  status?: string;
  pipeline?: string;
}

interface RawAnnotationSource {
  page_num?: unknown;
  filename?: unknown;
  bbox_norm?: unknown;
  region_norm?: unknown;
}

interface RawExtractResultsResponse {
  job_id?: string;
  status?: string;
  result?: unknown;
  annotations?: unknown;
  documents?: unknown;
}

interface RawParseBlock {
  block_id?: unknown;
  text?: unknown;
  layout_tag?: unknown;
  reading_order?: unknown;
  bbox_norm?: unknown;
  region_norm?: unknown;
  coordinates?: {
    x1?: unknown;
    y1?: unknown;
    x2?: unknown;
    y2?: unknown;
  };
}

interface RawParsePage {
  page_num?: unknown;
  image_width?: unknown;
  image_height?: unknown;
  blocks?: unknown;
}

interface RawParseDocument {
  filename?: unknown;
  pages?: unknown;
}

interface RawParseResultsResponse {
  job_id?: string;
  status?: string;
  documents?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeJobStatus(raw: unknown): DocJobStatus {
  const cleaned = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  switch (cleaned) {
    case "pending":
    case "accepted":
      return "pending";
    case "running":
      return "running";
    case "completed":
      return "completed";
    case "partially_completed":
      return "partially_completed";
    case "rejected":
      return "rejected";
    case "failed":
      return "failed";
    default:
      return "pending";
  }
}

function clampConfidence(raw: unknown, fallback = 1): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) {
    return fallback;
  }
  return Math.min(1, Math.max(0, raw));
}

function parsePageNum(raw: unknown, fallback = 0): number {
  if (typeof raw === "number" && Number.isFinite(raw) && raw >= 0) {
    return Math.floor(raw);
  }
  return fallback;
}

/**
 * Validates and clamps normalized `[x1, y1, x2, y2]` coordinates in `[0, 1]`.
 * Allows tiny OCR float epsilon (`[-0.02, 1.02]`) while rejecting unnormalized pixel coordinates.
 */
function parseNormalizedBox(raw: unknown): NormalizedBox | undefined {
  if (!Array.isArray(raw) || raw.length !== 4) {
    return undefined;
  }

  const coords: number[] = [];
  for (const item of raw) {
    if (typeof item !== "number" || !Number.isFinite(item)) {
      return undefined;
    }
    if (item < -0.02 || item > 1.02) {
      return undefined;
    }
    coords.push(Math.min(1, Math.max(0, item)));
  }

  return [coords[0], coords[1], coords[2], coords[3]];
}

const FIELD_LABELS: Record<string, string> = {
  dish_name: "Recipe Title",
  dishName: "Recipe Title",
  ingredients: "Ingredient",
  steps: "Step",
  secret_tip: "★ Secret Tip",
  secretTip: "★ Secret Tip",
  attribution: "Attribution",
  doctor_or_clinic: "Clinic & Doctor",
  doctorOrClinic: "Clinic & Doctor",
  date: "Date",
  medications: "Medication",
  care_advice: "Care Advice",
  careAdvice: "Care Advice",
  follow_up_date: "Follow-Up Date",
  followUpDate: "Follow-Up Date",
  salutation: "Salutation",
  date_or_place: "Date & Place",
  dateOrPlace: "Date & Place",
  body_text: "Letter Text",
  bodyText: "Letter Text",
  people_and_places: "People & Places",
  peopleAndPlaces: "People & Places",
  signed_by: "Signed By",
  signedBy: "Signed By",
};

function humanizeFieldLabel(baseField: string, itemIndex?: number): string {
  const mapped = FIELD_LABELS[baseField];
  const labelRoot =
    mapped ??
    baseField
      .replace(/[_-]+/g, " ")
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .replace(/\b\w/g, (m) => m.toUpperCase())
      .trim();

  if (itemIndex !== undefined) {
    return `${labelRoot} ${itemIndex + 1}`;
  }
  return labelRoot || "Field";
}

export function resolveHighlightGroup(
  fieldName: string,
): AnnotationHighlightGroup {
  const base = fieldName.replace(/\[\d+\]$/, "").toLowerCase();
  if (base === "ingredients" || base.startsWith("ingredient")) {
    return "ingredient";
  }
  if (base === "steps" || base.startsWith("step")) {
    return "step";
  }
  if (base === "secret_tip" || base === "secrettip" || base.includes("tip")) {
    return "tip";
  }
  if (
    base === "medications" ||
    base.startsWith("med") ||
    base === "care_advice" ||
    base === "careadvice"
  ) {
    return "med";
  }
  if (
    base === "date" ||
    base === "follow_up_date" ||
    base === "followupdate" ||
    base === "date_or_place" ||
    base === "dateorplace" ||
    base === "doctor_or_clinic" ||
    base === "doctororclinic"
  ) {
    return "date";
  }
  return "general";
}

export function getExtractSchema(kind: ArtifactKind): Record<string, unknown> {
  switch (kind) {
    case "recipe":
      return structuredClone(RECIPE_EXTRACT_SCHEMA);
    case "prescription":
      return structuredClone(PRESCRIPTION_EXTRACT_SCHEMA);
    case "letter":
      return structuredClone(LETTER_EXTRACT_SCHEMA);
    case "auto":
    default:
      return structuredClone(AUTO_EXTRACT_SCHEMA);
  }
}

export async function submitExtractJob(
  file: Buffer,
  filename: string,
  mimeType: string,
  kind: ArtifactKind,
  idempotencyKey: string,
  language?: string,
): Promise<{
  jobId: string;
  status: DocJobStatus;
  telemetry: SarvamStepTelemetry;
}> {
  const schemaObj = getExtractSchema(kind);
  const trimmedIdempotencyKey = idempotencyKey.trim();

  const { data, telemetry } = await measureSarvamStep(
    {
      product: "Sarvam Extract",
      model: SARVAM_MODELS.docAi,
      endpoint: SARVAM_ENDPOINTS.docAiExtract,
    },
    async () => {
      const formData = new FormData();
      const fileBlob = new Blob([new Uint8Array(file)], {
        type: mimeType || "image/jpeg",
      });
      formData.append("file", fileBlob, filename || "artifact.jpg");
      formData.append("schema", JSON.stringify(schemaObj));
      formData.append("mode", "basic");
      formData.append("output_format", "json");
      formData.append("model", DOC_AI_MODEL);
      formData.append("auto_orient", "true");
      if (language && language.trim()) {
        formData.append("language", language.trim());
      }

      const response = await sarvamFetchForm<RawDocStartJobResponse>(
        DOC_AI_EXTRACT_ENDPOINT,
        formData,
        {
          headers: trimmedIdempotencyKey
            ? { "Idempotency-Key": trimmedIdempotencyKey }
            : undefined,
        },
      );

      const jobId =
        typeof response.data.job_id === "string"
          ? response.data.job_id.trim()
          : "";
      if (!jobId) {
        throw new SarvamApiError(
          502,
          "Sarvam Extract did not return a valid job_id",
          {
            endpoint: DOC_AI_EXTRACT_ENDPOINT,
            requestId: response.requestId,
            retryable: true,
          },
        );
      }

      const status = normalizeJobStatus(response.data.status);
      return {
        data: { jobId, status },
        requestId: response.requestId,
        extraMeta: {
          jobId,
          status,
          kind,
          mode: "basic",
        },
      };
    },
  );

  return {
    jobId: data.jobId,
    status: data.status,
    telemetry,
  };
}

export async function submitParseJob(
  file: Buffer,
  filename: string,
  mimeType: string,
  language?: string,
  idempotencyKey?: string,
): Promise<{
  jobId: string;
  status: DocJobStatus;
  telemetry: SarvamStepTelemetry;
}> {
  const trimmedIdempotencyKey = idempotencyKey?.trim();

  const { data, telemetry } = await measureSarvamStep(
    {
      product: "Sarvam Parse",
      model: SARVAM_MODELS.docAi,
      endpoint: SARVAM_ENDPOINTS.docAiParse,
    },
    async () => {
      const formData = new FormData();
      const fileBlob = new Blob([new Uint8Array(file)], {
        type: mimeType || "image/jpeg",
      });
      formData.append("file", fileBlob, filename || "artifact.jpg");
      formData.append("output_format", "json");
      formData.append("model", DOC_AI_MODEL);
      formData.append("auto_orient", "true");
      if (language && language.trim()) {
        formData.append("language", language.trim());
      }

      const response = await sarvamFetchForm<RawDocStartJobResponse>(
        DOC_AI_PARSE_ENDPOINT,
        formData,
        {
          headers: trimmedIdempotencyKey
            ? { "Idempotency-Key": trimmedIdempotencyKey }
            : undefined,
        },
      );

      const jobId =
        typeof response.data.job_id === "string"
          ? response.data.job_id.trim()
          : "";
      if (!jobId) {
        throw new SarvamApiError(
          502,
          "Sarvam Parse did not return a valid job_id",
          {
            endpoint: DOC_AI_PARSE_ENDPOINT,
            requestId: response.requestId,
            retryable: true,
          },
        );
      }

      const status = normalizeJobStatus(response.data.status);
      return {
        data: { jobId, status },
        requestId: response.requestId,
        extraMeta: {
          jobId,
          status,
        },
      };
    },
  );

  return {
    jobId: data.jobId,
    status: data.status,
    telemetry,
  };
}

export async function pollDocJobStatus(jobId: string): Promise<{
  status: DocJobStatus;
  isTerminal: boolean;
  isUsable: boolean;
}> {
  const encodedJobId = encodeURIComponent(jobId.trim());
  const statusUrl = `${DOC_AI_JOB_BASE_ENDPOINT}/${encodedJobId}/status`;

  const response = await sarvamFetchJson<RawDocStatusResponse>(statusUrl, {
    method: "GET",
  });

  const status = normalizeJobStatus(response.data.status);
  const isUsable = status === "completed" || status === "partially_completed";
  const isTerminal =
    isUsable || status === "failed" || status === "rejected";

  return {
    status,
    isTerminal,
    isUsable,
  };
}

function isAnnotationLeaf(node: unknown): node is {
  confidence?: unknown;
  sources?: unknown;
} {
  if (!isRecord(node)) return false;
  return "confidence" in node || "sources" in node;
}

function appendLeafSources(
  annotations: NormalizedAnnotation[],
  leaf: { confidence?: unknown; sources?: unknown },
  opts: {
    baseField: string;
    fieldPath: string;
    label: string;
    value: string;
    perSourceValues?: string[];
  },
): void {
  if (!Array.isArray(leaf.sources) || leaf.sources.length === 0) {
    return;
  }

  const confidence = clampConfidence(leaf.confidence, 1);
  const highlightGroup = resolveHighlightGroup(opts.baseField);
  const pairValuesWithSources =
    opts.perSourceValues !== undefined &&
    opts.perSourceValues.length === leaf.sources.length;

  for (let sIdx = 0; sIdx < leaf.sources.length; sIdx += 1) {
    const source = leaf.sources[sIdx] as RawAnnotationSource | undefined;
    if (!isRecord(source)) continue;

    // Critical grounding contract: `source?.bbox_norm ?? source?.region_norm`
    const bboxCandidate = parseNormalizedBox(
      source?.bbox_norm ?? source?.region_norm,
    );
    if (!bboxCandidate) continue;

    const regionCandidate = parseNormalizedBox(source?.region_norm);
    const itemValue = pairValuesWithSources
      ? (opts.perSourceValues?.[sIdx] ?? opts.value)
      : opts.value;

    annotations.push({
      field: pairValuesWithSources
        ? `${opts.baseField}[${sIdx}]`
        : opts.fieldPath,
      label: pairValuesWithSources
        ? humanizeFieldLabel(opts.baseField, sIdx)
        : opts.label,
      value: itemValue,
      confidence,
      pageNum: parsePageNum(source.page_num, 0),
      bboxNorm: bboxCandidate,
      ...(regionCandidate ? { regionNorm: regionCandidate } : {}),
      highlightGroup,
    });
  }
}

function stringifyScalarValue(value: unknown): string {
  if (typeof value === "string") {
    return value.trim();
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value).trim();
  }
  return "";
}

function flattenResultFields(result: Record<string, unknown>): {
  plainText: string;
  populatedFieldCount: number;
} {
  const lines: string[] = [];
  let populatedFieldCount = 0;

  for (const [key, rawVal] of Object.entries(result)) {
    if (Array.isArray(rawVal)) {
      const items = rawVal
        .map((item) => stringifyScalarValue(item))
        .filter((s) => s.length > 0);
      if (items.length > 0) {
        populatedFieldCount += 1;
        lines.push(`${humanizeFieldLabel(key)}:\n${items.map((i) => `- ${i}`).join("\n")}`);
      }
      continue;
    }

    if (isRecord(rawVal)) {
      const nested = flattenResultFields(rawVal);
      if (nested.populatedFieldCount > 0) {
        populatedFieldCount += nested.populatedFieldCount;
        lines.push(nested.plainText);
      }
      continue;
    }

    const scalar = stringifyScalarValue(rawVal);
    if (scalar) {
      populatedFieldCount += 1;
      lines.push(`${humanizeFieldLabel(key)}: ${scalar}`);
    }
  }

  return {
    plainText: lines.join("\n"),
    populatedFieldCount,
  };
}

export async function fetchExtractResults(
  jobId: string,
  _kind: ArtifactKind = "auto",
): Promise<{
  result: Record<string, unknown>;
  annotations: NormalizedAnnotation[];
  plainText: string;
  isSparse: boolean;
}> {
  const encodedJobId = encodeURIComponent(jobId.trim());
  const resultsUrl = `${DOC_AI_JOB_BASE_ENDPOINT}/${encodedJobId}/results`;

  const response = await sarvamFetchJson<RawExtractResultsResponse>(
    resultsUrl,
    {
      method: "GET",
    },
  );

  const result = isRecord(response.data.result) ? response.data.result : {};
  const rawAnnotations = isRecord(response.data.annotations)
    ? response.data.annotations
    : {};

  const annotations: NormalizedAnnotation[] = [];

  for (const [fieldKey, annNode] of Object.entries(rawAnnotations)) {
    const fieldValue = result[fieldKey];

    // Case 1: Array of per-item annotation leaves (e.g. `annotations.ingredients = [{ confidence, sources }, ...]`)
    if (Array.isArray(annNode)) {
      const valueArray = Array.isArray(fieldValue) ? fieldValue : [];
      for (let idx = 0; idx < annNode.length; idx += 1) {
        const elemNode = annNode[idx];
        if (!isAnnotationLeaf(elemNode)) continue;
        const elemValue = stringifyScalarValue(valueArray[idx]);
        appendLeafSources(annotations, elemNode, {
          baseField: fieldKey,
          fieldPath: `${fieldKey}[${idx}]`,
          label: humanizeFieldLabel(fieldKey, idx),
          value: elemValue,
        });
      }
      continue;
    }

    // Case 2: Single annotation leaf covering either a scalar field OR an array field
    if (isAnnotationLeaf(annNode)) {
      if (Array.isArray(fieldValue)) {
        const stringItems = fieldValue
          .map((v) => stringifyScalarValue(v))
          .filter((v) => v.length > 0);
        appendLeafSources(annotations, annNode, {
          baseField: fieldKey,
          fieldPath: fieldKey,
          label: humanizeFieldLabel(fieldKey),
          value: stringItems.join("; "),
          perSourceValues: stringItems.length > 0 ? stringItems : undefined,
        });
      } else {
        appendLeafSources(annotations, annNode, {
          baseField: fieldKey,
          fieldPath: fieldKey,
          label: humanizeFieldLabel(fieldKey),
          value: stringifyScalarValue(fieldValue),
        });
      }
      continue;
    }

    // Case 3: Nested object annotations
    if (isRecord(annNode)) {
      const nestedValues = isRecord(fieldValue) ? fieldValue : {};
      for (const [subKey, subNode] of Object.entries(annNode)) {
        if (!isAnnotationLeaf(subNode)) continue;
        appendLeafSources(annotations, subNode, {
          baseField: subKey,
          fieldPath: `${fieldKey}.${subKey}`,
          label: humanizeFieldLabel(subKey),
          value: stringifyScalarValue(nestedValues[subKey]),
        });
      }
    }
  }

  const { plainText, populatedFieldCount } = flattenResultFields(result);
  const isSparse = populatedFieldCount === 0 && plainText.trim().length < 40;

  return {
    result,
    annotations,
    plainText,
    isSparse,
  };
}

function normalizePixelCoordinatesBox(
  coords: RawParseBlock["coordinates"],
  pageWidth: unknown,
  pageHeight: unknown,
): NormalizedBox | undefined {
  if (!isRecord(coords)) return undefined;
  const w = typeof pageWidth === "number" && pageWidth > 0 ? pageWidth : 0;
  const h = typeof pageHeight === "number" && pageHeight > 0 ? pageHeight : 0;
  if (!w || !h) return undefined;

  const { x1, y1, x2, y2 } = coords;
  if (
    typeof x1 !== "number" ||
    typeof y1 !== "number" ||
    typeof x2 !== "number" ||
    typeof y2 !== "number"
  ) {
    return undefined;
  }

  return parseNormalizedBox([x1 / w, y1 / h, x2 / w, y2 / h]);
}

export async function fetchParseResults(jobId: string): Promise<{
  plainText: string;
  annotations: NormalizedAnnotation[];
}> {
  const encodedJobId = encodeURIComponent(jobId.trim());
  const resultsUrl = `${DOC_AI_JOB_BASE_ENDPOINT}/${encodedJobId}/results`;

  const response = await sarvamFetchJson<RawParseResultsResponse>(resultsUrl, {
    method: "GET",
  });

  const documents = Array.isArray(response.data.documents)
    ? (response.data.documents as RawParseDocument[])
    : [];

  const textBlocks: string[] = [];
  const annotations: NormalizedAnnotation[] = [];

  for (const doc of documents) {
    if (!isRecord(doc) || !Array.isArray(doc.pages)) continue;
    const pages = [...(doc.pages as RawParsePage[])]
      .filter((p): p is RawParsePage => isRecord(p))
      .sort((a, b) => {
        const pageA =
          typeof a.page_num === "number" && Number.isFinite(a.page_num)
            ? a.page_num
            : Number.MAX_SAFE_INTEGER;
        const pageB =
          typeof b.page_num === "number" && Number.isFinite(b.page_num)
            ? b.page_num
            : Number.MAX_SAFE_INTEGER;
        return pageA - pageB;
      });

    for (let pIdx = 0; pIdx < pages.length; pIdx += 1) {
      const page = pages[pIdx];
      const pageNum = parsePageNum(page.page_num, pIdx);
      const rawBlocks = Array.isArray(page.blocks)
        ? (page.blocks as RawParseBlock[])
        : [];

      const indexedBlocks = rawBlocks
        .map((block, idx) => ({ block, idx }))
        .filter((entry) => isRecord(entry.block))
        .sort((a, b) => {
          const orderA =
            typeof a.block.reading_order === "number" &&
            Number.isFinite(a.block.reading_order)
              ? a.block.reading_order
              : Number.MAX_SAFE_INTEGER;
          const orderB =
            typeof b.block.reading_order === "number" &&
            Number.isFinite(b.block.reading_order)
              ? b.block.reading_order
              : Number.MAX_SAFE_INTEGER;
          if (orderA !== orderB) {
            return orderA - orderB;
          }
          return a.idx - b.idx;
        });

      for (let bIdx = 0; bIdx < indexedBlocks.length; bIdx += 1) {
        const { block } = indexedBlocks[bIdx];
        const text =
          typeof block.text === "string" ? block.text.trim() : "";
        if (!text) continue;

        textBlocks.push(text);

        const bboxNorm =
          parseNormalizedBox(block.bbox_norm ?? block.region_norm) ??
          normalizePixelCoordinatesBox(
            block.coordinates,
            page.image_width,
            page.image_height,
          );
        if (!bboxNorm) continue;

        const regionNorm = parseNormalizedBox(block.region_norm);
        const blockId =
          typeof block.block_id === "string" && block.block_id.trim()
            ? block.block_id.trim()
            : `page_${pageNum}_block_${bIdx + 1}`;
        const layoutTag =
          typeof block.layout_tag === "string" && block.layout_tag.trim()
            ? block.layout_tag.trim()
            : "Block";
        const readingOrder =
          typeof block.reading_order === "number" &&
          Number.isFinite(block.reading_order)
            ? block.reading_order
            : bIdx + 1;

        annotations.push({
          field: blockId,
          label: `${humanizeFieldLabel(layoutTag)} ${readingOrder}`,
          value: text,
          confidence: 1,
          pageNum,
          bboxNorm,
          ...(regionNorm ? { regionNorm } : {}),
          highlightGroup: "general",
        });
      }
    }
  }

  return {
    plainText: textBlocks.join("\n"),
    annotations,
  };
}

/**
 * Helper to normalize raw snake_case Sarvam Extract fields into typed `StructuredArtifactData`.
 */
export function mapExtractResultToStructuredData(
  result: Record<string, unknown>,
  kind: ArtifactKind,
): StructuredArtifactData | undefined {
  const toStringOpt = (val: unknown): string | undefined => {
    const s = stringifyScalarValue(val);
    return s || undefined;
  };
  const toStringArr = (val: unknown): string[] =>
    Array.isArray(val)
      ? val.map((v) => stringifyScalarValue(v)).filter(Boolean)
      : [];

  let resolvedKind: Exclude<ArtifactKind, "auto">;
  if (kind !== "auto") {
    resolvedKind = kind;
  } else if (
    toStringArr(result.medications).length > 0 ||
    toStringOpt(result.doctor_or_clinic)
  ) {
    resolvedKind = "prescription";
  } else if (
    toStringArr(result.ingredients).length > 0 ||
    toStringArr(result.steps).length > 0 ||
    toStringOpt(result.dish_name)
  ) {
    resolvedKind = "recipe";
  } else if (
    toStringOpt(result.body_text) ||
    toStringOpt(result.salutation) ||
    toStringOpt(result.signed_by)
  ) {
    resolvedKind = "letter";
  } else {
    return undefined;
  }

  switch (resolvedKind) {
    case "recipe":
      return {
        kind: "recipe",
        dishName: toStringOpt(result.dish_name),
        ingredients: toStringArr(result.ingredients),
        steps: toStringArr(result.steps),
        secretTip: toStringOpt(result.secret_tip),
        attribution: toStringOpt(result.attribution),
      };
    case "prescription":
      return {
        kind: "prescription",
        doctorOrClinic: toStringOpt(result.doctor_or_clinic),
        date: toStringOpt(result.date),
        medications: toStringArr(result.medications),
        careAdvice: toStringArr(result.care_advice),
        followUpDate: toStringOpt(result.follow_up_date),
      };
    case "letter":
      return {
        kind: "letter",
        salutation: toStringOpt(result.salutation),
        dateOrPlace: toStringOpt(result.date_or_place),
        bodyText: toStringOpt(result.body_text),
        peopleAndPlaces: toStringArr(result.people_and_places),
        signedBy: toStringOpt(result.signed_by),
      };
  }
}
