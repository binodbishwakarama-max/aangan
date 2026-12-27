import { z } from "zod";
import type { MemoryCategory } from "@/types/domain";

export const MAX_NARRATION_SCRIPT_CHARS = 500;

export const HeirloomSynthesisSchema = z.object({
  heirloomTitle: z.string().min(1),
  heirloomTitleNative: z.string().min(1),
  warmSummary: z.string().min(1),
  extractedHighlights: z.array(z.string().min(1)),
  updatedCallSparks: z.tuple([
    z.string().min(1),
    z.string().min(1),
    z.string().min(1),
  ]),
  narrationScript: z.string().min(1).max(MAX_NARRATION_SCRIPT_CHARS),
});

export type HeirloomSynthesis = z.infer<typeof HeirloomSynthesisSchema>;

export interface FallbackContext {
  memberName: string;
  originalText: string;
  translatedText: string;
  category: MemoryCategory;
  originalLanguage: string;
}

const NATIVE_MEMORY_TITLE_SUFFIX: Record<string, (name: string) => string> = {
  "hi-IN": (name) => `${name} की आँगन याद`,
  "ta-IN": (name) => `${name} அன்பான நினைவு`,
  "te-IN": (name) => `${name} ఆత్మీయ జ్ఞాపకం`,
  "bn-IN": (name) => `${name}-এর আঙিনার স্মৃতি`,
  "mr-IN": (name) => `${name} यांची आंगणातील आठवण`,
  "kn-IN": (name) => `${name} ಅವರ ಆತ್ಮೀಯ ನೆನಪು`,
  "ml-IN": (name) => `${name}യുടെ സ്നേഹ ഓർമ്മ`,
  "gu-IN": (name) => `${name}ની આંગણાની યાદ`,
  "pa-IN": (name) => `${name} ਦੀ ਪਿਆਰੀ ਯਾਦ`,
  "od-IN": (name) => `${name}ଙ୍କ ଅଗଣା ସ୍ମୃତି`,
  "en-IN": (name) => `${name}'s Courtyard Memory`,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Clamps a narration script cleanly to `<= maxChars` on a sentence boundary
 * (`।`, `॥`, `.`, `!`, `?`) or word boundary (`…`) so `bulbul:v4-flash` never cuts mid-word.
 */
export function clampNarrationScript(
  rawText: string,
  maxChars: number = MAX_NARRATION_SCRIPT_CHARS,
): string {
  const cleaned = rawText.replace(/\s+/g, " ").trim();
  if (!cleaned) {
    return "";
  }
  if (cleaned.length <= maxChars) {
    return cleaned;
  }

  const window = cleaned.slice(0, maxChars);
  let lastSentenceIdx = -1;
  for (let i = window.length - 1; i >= Math.min(120, Math.floor(maxChars / 4)); i -= 1) {
    const ch = window[i];
    if (ch === "." || ch === "!" || ch === "?" || ch === "।" || ch === "॥") {
      lastSentenceIdx = i;
      break;
    }
  }
  if (lastSentenceIdx !== -1) {
    const sentenceCut = window.slice(0, lastSentenceIdx + 1).trim();
    if (sentenceCut.length > 0) {
      return sentenceCut;
    }
  }

  const wordWindow = cleaned.slice(0, Math.max(1, maxChars - 1));
  const lastSpaceIdx = wordWindow.lastIndexOf(" ");
  if (lastSpaceIdx >= Math.min(60, Math.floor(maxChars / 5))) {
    return `${wordWindow.slice(0, lastSpaceIdx).trim()}…`;
  }

  return window.trim() || window;
}

function shortExcerpt(text: string, maxLen: number): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) return "";
  if (normalized.length <= maxLen) return normalized;
  const cut = normalized.slice(0, Math.max(1, maxLen - 1));
  const spaceIdx = cut.lastIndexOf(" ");
  if (spaceIdx >= Math.floor(maxLen * 0.5)) {
    return `${cut.slice(0, spaceIdx).trim()}…`;
  }
  return `${cut.trim()}…`;
}

export function buildDeterministicFallbackSynthesis(
  ctx: FallbackContext,
): HeirloomSynthesis {
  const member = ctx.memberName.trim() || "Family";
  const englishSource =
    ctx.translatedText.replace(/\s+/g, " ").trim() ||
    ctx.originalText.replace(/\s+/g, " ").trim();
  const excerpt =
    shortExcerpt(englishSource, 130) || `a heartfelt note from ${member}`;

  const titleByCategory: Record<MemoryCategory, string> = {
    recipe: `${member}'s Kitchen Heirloom`,
    health_care: `${member}'s Gentle Care Check-In`,
    story: `${member}'s Courtyard Story`,
    everyday_checkin: `A Warm Note from ${member}`,
  };
  const heirloomTitle = titleByCategory[ctx.category] ?? `${member}'s Memory`;

  const nativeBuilder =
    NATIVE_MEMORY_TITLE_SUFFIX[ctx.originalLanguage] ??
    NATIVE_MEMORY_TITLE_SUFFIX["en-IN"];
  const heirloomTitleNative =
    ctx.originalLanguage === "en-IN"
      ? heirloomTitle
      : nativeBuilder(member);

  let warmSummary: string;
  let sparks: [string, string, string];
  let categoryPill: string;

  switch (ctx.category) {
    case "recipe":
      categoryPill = "Family Recipe";
      warmSummary = `${member} shared a cherished kitchen memory: "${excerpt}". Keep this flavour thread close for an unhurried family call.`;
      sparks = [
        `Ask ${member} about the small finishing touch that makes this dish taste like home.`,
        `Ask ${member} when they first learned this recipe and who loved it most at the table.`,
        `Tell ${member} you want to cook it step by step together on your next video call.`,
      ];
      break;
    case "health_care":
      categoryPill = "Family Care Check-In";
      warmSummary = `${member} mentioned a day-to-day care note: "${excerpt}". Follow up as a warm, unhurried family check-in on comfort and routine.`;
      sparks = [
        `Check in gently with ${member} on how their energy and comfort have felt over the past few days.`,
        `Ask ${member} whether any pharmacy refills or clinic follow-ups need a hand organizing this week.`,
        `Ask ${member} what part of their morning or evening routine has felt most restful lately.`,
      ];
      break;
    case "story":
      categoryPill = "Family Story";
      warmSummary = `${member} shared a personal family reflection: "${excerpt}". Linger on the people and memories behind this moment on your next call.`;
      sparks = [
        `Ask ${member} to tell you the full story behind "${shortExcerpt(englishSource, 56) || "what they remembered today"}".`,
        `Ask ${member} who else from the family was there and what the house felt like then.`,
        `Share one detail from ${member}'s note that stayed with you today.`,
      ];
      break;
    case "everyday_checkin":
    default:
      categoryPill = "Warm Check-In";
      warmSummary = `${member} sent a tender everyday note from home: "${excerpt}". Turn your next call into an unhurried catch-up beyond "Khana khaya?".`;
      sparks = [
        `Ask ${member} what the nicest quiet part of their day at home was today.`,
        `Follow up warmly on "${shortExcerpt(englishSource, 56) || "their latest note"}" before talking about work.`,
        `Pick a relaxed 20-minute evening window together with ${member} this week.`,
      ];
      break;
  }

  const snippetPill = shortExcerpt(englishSource, 38);
  const extractedHighlights = Array.from(
    new Set(
      [member, categoryPill, snippetPill].filter(
        (item) => item.trim().length > 0,
      ),
    ),
  );

  const narrationScript =
    clampNarrationScript(warmSummary, 450) ||
    `${member} shared a warm family note waiting for your next call.`;

  return {
    heirloomTitle,
    heirloomTitleNative,
    warmSummary,
    extractedHighlights,
    updatedCallSparks: sparks,
    narrationScript,
  };
}

/**
 * Stage 2: Strip `<think>...</think>` reasoning traces (including truncated unclosed `<think>` blocks)
 * and Markdown code fences.
 */
function stripThinkingAndFences(input: string): string {
  let cleaned = input.replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, "");
  if (/<think\b[^>]*>/i.test(cleaned)) {
    cleaned = cleaned.replace(/<think\b[^>]*>[\s\S]*$/i, "");
  }
  if (/<\/think>/i.test(cleaned)) {
    cleaned = cleaned.replace(/^[\s\S]*?<\/think>/i, "");
  }

  const jsonFenceMatch = cleaned.match(/```json\s*([\s\S]*?)```/i);
  if (jsonFenceMatch && jsonFenceMatch[1] && jsonFenceMatch[1].includes("{")) {
    return jsonFenceMatch[1].trim();
  }

  const genericFenceMatch = cleaned.match(/```\s*([\s\S]*?)```/i);
  if (
    genericFenceMatch &&
    genericFenceMatch[1] &&
    genericFenceMatch[1].includes("{")
  ) {
    return genericFenceMatch[1].trim();
  }

  return cleaned
    .replace(/^\s*```(?:json)?\s*/i, "")
    .replace(/\s*```\s*$/i, "")
    .trim();
}

/**
 * Stage 3A: Extract the first balanced top-level `{ ... }` JSON object,
 * respecting double-quoted strings and backslash escapes.
 */
function extractBalancedJsonObject(input: string): string | null {
  const startIdx = input.indexOf("{");
  if (startIdx === -1) {
    return null;
  }

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = startIdx; i < input.length; i += 1) {
    const ch = input[i];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === "{") {
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        return input.slice(startIdx, i + 1);
      }
    }
  }

  return null;
}

/**
 * Stage 3B: String-aware repair of unescaped newlines/control characters inside JSON strings
 * and trailing commas immediately preceding `}` or `]`.
 */
function repairJsonCandidate(candidate: string): string {
  const chars: string[] = [];
  let inString = false;
  let escaped = false;

  for (let i = 0; i < candidate.length; i += 1) {
    const ch = candidate[i];

    if (inString) {
      if (escaped) {
        if (ch === "\n") {
          chars.push("n");
        } else if (ch === "\r") {
          if (candidate[i + 1] === "\n") {
            i += 1;
          }
          chars.push("n");
        } else {
          chars.push(ch);
        }
        escaped = false;
        continue;
      }

      if (ch === "\\") {
        chars.push(ch);
        escaped = true;
        continue;
      }

      if (ch === '"') {
        chars.push(ch);
        inString = false;
        continue;
      }

      if (ch === "\r") {
        if (candidate[i + 1] === "\n") {
          i += 1;
        }
        chars.push("\\n");
        continue;
      }

      if (ch === "\n") {
        chars.push("\\n");
        continue;
      }

      if (ch === "\t") {
        chars.push("\\t");
        continue;
      }

      if (ch.charCodeAt(0) < 0x20) {
        chars.push(" ");
        continue;
      }

      chars.push(ch);
      continue;
    }

    if (ch === '"') {
      chars.push(ch);
      inString = true;
      continue;
    }

    if (ch === ",") {
      let lookahead = i + 1;
      while (lookahead < candidate.length && /\s/.test(candidate[lookahead])) {
        lookahead += 1;
      }
      const nextToken = candidate[lookahead];
      if (nextToken === "}" || nextToken === "]") {
        continue;
      }
    }

    chars.push(ch);
  }

  return chars.join("");
}

function readCoercedString(value: unknown): string {
  if (typeof value === "string") {
    return value.trim();
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value).trim();
  }
  return "";
}

function readCoercedStringList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    const str = readCoercedString(item);
    if (!str) continue;
    const key = str.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(str);
  }
  return out;
}

function normalizeCallSparks(
  rawSparks: unknown,
  fallbackSparks: [string, string, string],
  memberName: string,
): [string, string, string] {
  const items = readCoercedStringList(rawSparks);
  if (items.length >= 3) {
    return [items[0], items[1], items[2]];
  }

  const extraSafetySparks = [
    ...fallbackSparks,
    `Ask ${memberName || "them"} what small moment made them smile at home this week.`,
    `Plan an unhurried 20-minute evening call with ${memberName || "them"} soon.`,
    `Share a warm memory back with ${memberName || "them"} on your next call.`,
  ];

  const existingLower = new Set(items.map((s) => s.toLowerCase()));
  for (const candidate of extraSafetySparks) {
    if (items.length >= 3) break;
    const trimmed = candidate.trim();
    if (!trimmed) continue;
    if (existingLower.has(trimmed.toLowerCase())) continue;
    existingLower.add(trimmed.toLowerCase());
    items.push(trimmed);
  }

  return [
    items[0] ?? fallbackSparks[0],
    items[1] ?? fallbackSparks[1],
    items[2] ?? fallbackSparks[2],
  ];
}

/**
 * 5-Stage resilient parser & normalizer for `sarvam-105b` JSON outputs.
 * Never throws: returns `{ data, fallbackUsed: true }` if output is empty or unrecoverable.
 */
export function parseAndRepairHeirloomJson(
  raw: string | null | undefined,
  fallbackInput: FallbackContext,
): { data: HeirloomSynthesis; fallbackUsed: boolean } {
  const fallback = buildDeterministicFallbackSynthesis(fallbackInput);

  // Stage 1: Empty check
  if (typeof raw !== "string" || raw.trim().length === 0) {
    return { data: fallback, fallbackUsed: true };
  }

  // Stage 2: Strip <think>...</think> and markdown code fences
  const stripped = stripThinkingAndFences(raw);
  if (!stripped) {
    return { data: fallback, fallbackUsed: true };
  }

  // Stage 3: Extract balanced { ... } and repair trailing commas / unescaped newlines
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripped);
  } catch {
    const balanced = extractBalancedJsonObject(stripped);
    if (!balanced) {
      return { data: fallback, fallbackUsed: true };
    }
    try {
      parsed = JSON.parse(repairJsonCandidate(balanced));
    } catch {
      return { data: fallback, fallbackUsed: true };
    }
  }

  if (!isRecord(parsed)) {
    return { data: fallback, fallbackUsed: true };
  }

  // Stage 4: Coerce, clamp narrationScript <= 500 chars, normalize updatedCallSparks to exact 3
  const heirloomTitle = readCoercedString(
    parsed.heirloomTitle ?? parsed.heirloom_title,
  );
  const warmSummary = readCoercedString(
    parsed.warmSummary ?? parsed.warm_summary,
  );

  // Require core synthesis fields so unrelated empty objects trigger deterministic fallback
  if (!heirloomTitle || !warmSummary) {
    return { data: fallback, fallbackUsed: true };
  }

  const heirloomTitleNative =
    readCoercedString(
      parsed.heirloomTitleNative ?? parsed.heirloom_title_native,
    ) ||
    (fallbackInput.originalLanguage === "en-IN"
      ? heirloomTitle
      : fallback.heirloomTitleNative);

  const highlightsRaw = readCoercedStringList(
    parsed.extractedHighlights ?? parsed.extracted_highlights,
  );
  const extractedHighlights =
    highlightsRaw.length > 0
      ? highlightsRaw.slice(0, 8)
      : fallback.extractedHighlights;

  const updatedCallSparks = normalizeCallSparks(
    parsed.updatedCallSparks ?? parsed.updated_call_sparks,
    fallback.updatedCallSparks,
    fallbackInput.memberName.trim() || "Family",
  );

  const rawNarration =
    readCoercedString(parsed.narrationScript ?? parsed.narration_script) ||
    warmSummary;
  const narrationScript =
    clampNarrationScript(rawNarration, MAX_NARRATION_SCRIPT_CHARS) ||
    fallback.narrationScript;

  const validated = HeirloomSynthesisSchema.safeParse({
    heirloomTitle,
    heirloomTitleNative,
    warmSummary,
    extractedHighlights,
    updatedCallSparks,
    narrationScript,
  });

  if (!validated.success) {
    // Stage 5: Deterministic warm fallback
    return { data: fallback, fallbackUsed: true };
  }

  return {
    data: validated.data,
    fallbackUsed: false,
  };
}
