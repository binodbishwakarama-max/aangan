import { z } from "zod";
import {
  SUPPORTED_LANGUAGE_CODES,
  type SupportedLanguageCode as LanguageCodeLiteral,
} from "@/lib/i18n/languages";
import {
  PrismResultSchema,
  SarvamTelemetrySchema,
} from "@/types/telemetry";

export const SupportedLanguageCodeSchema = z.enum(SUPPORTED_LANGUAGE_CODES);
export type SupportedLanguageCode = z.infer<
  typeof SupportedLanguageCodeSchema
> &
  LanguageCodeLiteral;

export const SpeakerGenderSchema = z.enum(["Male", "Female"]);
export type SpeakerGender = z.infer<typeof SpeakerGenderSchema>;

export const MemoryCategorySchema = z.enum([
  "story",
  "recipe",
  "health_care",
  "everyday_checkin",
]);
export type MemoryCategory = z.infer<typeof MemoryCategorySchema>;

export const CallUrgencyLevelSchema = z.enum([
  "relaxed",
  "warm_soon",
  "this_week",
  "call_today",
  "urgent_care",
]);
export type CallUrgencyLevel = z.infer<typeof CallUrgencyLevelSchema>;

export const ArtifactKindSchema = z.enum([
  "auto",
  "recipe",
  "prescription",
  "letter",
]);
export type ArtifactKind = z.infer<typeof ArtifactKindSchema>;

const NormalizedUnitCoordSchema = z.number().min(0).max(1);

export const NormalizedBoxSchema = z.tuple([
  NormalizedUnitCoordSchema,
  NormalizedUnitCoordSchema,
  NormalizedUnitCoordSchema,
  NormalizedUnitCoordSchema,
]);
export type NormalizedBox = z.infer<typeof NormalizedBoxSchema>;

export const AnnotationHighlightGroupSchema = z.enum([
  "ingredient",
  "step",
  "tip",
  "med",
  "date",
  "general",
]);
export type AnnotationHighlightGroup = z.infer<
  typeof AnnotationHighlightGroupSchema
>;

export const NormalizedAnnotationSchema = z.object({
  field: z.string().min(1),
  label: z.string().min(1),
  value: z.string(),
  confidence: z.number().min(0).max(1),
  pageNum: z.number().int().nonnegative(),
  bboxNorm: NormalizedBoxSchema.optional(),
  regionNorm: NormalizedBoxSchema.optional(),
  highlightGroup: AnnotationHighlightGroupSchema.optional(),
});
export type NormalizedAnnotation = z.infer<typeof NormalizedAnnotationSchema>;

export const CallSparkSchema = z.object({
  id: z.string().min(1),
  question: z.string().min(1),
  contextNote: z.string(),
  category: MemoryCategorySchema,
  discussed: z.boolean(),
});
export type CallSpark = z.infer<typeof CallSparkSchema>;

export const StoryPromptSchema = z.object({
  id: z.string().min(1),
  textOriginal: z.string().min(1),
  textLocalized: z.string().min(1),
  audioUrl: z.string().optional(),
  createdAt: z.string(),
});
export type StoryPrompt = z.infer<typeof StoryPromptSchema>;

export const FamilyMemberSchema = z.object({
  id: z.string().min(1),
  courtyardId: z.string().min(1),
  slug: z.string().min(1),
  name: z.string().min(1),
  relation: z.string().min(1),
  preferredLanguage: SupportedLanguageCodeSchema,
  speakerGender: SpeakerGenderSchema,
  phoneOrWhatsapp: z.string().optional(),
  lastMeaningfulCallAt: z.string(),
  activeStoryPrompt: StoryPromptSchema.optional(),
  callSparks: z.array(CallSparkSchema),
  driftScore: z.number().nonnegative(),
});
export type FamilyMember = z.infer<typeof FamilyMemberSchema>;

export const RecipeArtifactDataSchema = z.object({
  kind: z.literal("recipe"),
  dishName: z.string().optional(),
  ingredients: z.array(z.string()).default([]),
  steps: z.array(z.string()).default([]),
  secretTip: z.string().optional(),
  attribution: z.string().optional(),
});
export type RecipeArtifactData = z.infer<typeof RecipeArtifactDataSchema>;

export const PrescriptionArtifactDataSchema = z.object({
  kind: z.literal("prescription"),
  doctorOrClinic: z.string().optional(),
  date: z.string().optional(),
  medications: z.array(z.string()).default([]),
  careAdvice: z.array(z.string()).default([]),
  followUpDate: z.string().optional(),
});
export type PrescriptionArtifactData = z.infer<
  typeof PrescriptionArtifactDataSchema
>;

export const LetterArtifactDataSchema = z.object({
  kind: z.literal("letter"),
  salutation: z.string().optional(),
  dateOrPlace: z.string().optional(),
  bodyText: z.string().optional(),
  peopleAndPlaces: z.array(z.string()).default([]),
  signedBy: z.string().optional(),
});
export type LetterArtifactData = z.infer<typeof LetterArtifactDataSchema>;

export const StructuredArtifactDataSchema = z.discriminatedUnion("kind", [
  RecipeArtifactDataSchema,
  PrescriptionArtifactDataSchema,
  LetterArtifactDataSchema,
]);
export type StructuredArtifactData = z.infer<
  typeof StructuredArtifactDataSchema
>;

export const HeirloomMemoryTypeSchema = z.enum([
  "voice_memory",
  "artifact_scan",
  "call_debrief",
]);
export type HeirloomMemoryType = z.infer<typeof HeirloomMemoryTypeSchema>;

export const MemoryStatusSchema = z.enum(["processing", "ready", "failed"]);
export type MemoryStatus = z.infer<typeof MemoryStatusSchema>;

export const ArtifactProcessingStageSchema = z.enum([
  "extracting",
  "parsing_fallback",
  "synthesizing",
  "ready",
  "failed",
]);
export type ArtifactProcessingStage = z.infer<
  typeof ArtifactProcessingStageSchema
>;

export const HeirloomMemorySchema = z.object({
  id: z.string().min(1),
  courtyardId: z.string().min(1),
  memberId: z.string().min(1),
  type: HeirloomMemoryTypeSchema,
  status: MemoryStatusSchema,
  stage: ArtifactProcessingStageSchema.optional(),
  createdAt: z.string(),
  startedAt: z.string().optional(),
  originalLanguage: SupportedLanguageCodeSchema,
  originalText: z.string(),
  translations: z.record(z.string(), z.string()),
  romanizedText: z.string().optional(),
  title: z.string(),
  titleNative: z.string().optional(),
  warmSummary: z.string(),
  extractedHighlights: z.array(z.string()),
  narrationScript: z.string().optional(),
  structuredData: StructuredArtifactDataSchema.optional(),
  annotations: z.array(NormalizedAnnotationSchema).optional(),
  audioUrl: z.string().optional(),
  narrationAudioUrls: z.record(z.string(), z.string()),
  artifactImageUrl: z.string().optional(),
  extractJobId: z.string().optional(),
  parseJobId: z.string().optional(),
  extractMode: z.enum(["extract", "parse"]).optional(),
  parseFallbackAttempted: z.boolean().optional(),
  rawExtractedText: z.string().optional(),
  errorMessage: z.string().optional(),
  prismResult: PrismResultSchema.optional(),
  sarvamTelemetry: SarvamTelemetrySchema.optional(),
});
export type HeirloomMemory = z.infer<typeof HeirloomMemorySchema>;

export const CourtyardSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  ownerName: z.string().min(1),
  ownerPhone: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  familyDictionary: z.array(z.string().min(1).max(64)).max(50),
  members: z.array(FamilyMemberSchema),
  memories: z.array(HeirloomMemorySchema),
});
export type Courtyard = z.infer<typeof CourtyardSchema>;

/**
 * Opt-in public Living Postcard snapshot (`/p/[token]`).
 * Intentionally omits `courtyardId`, owner contact info, and other family members.
 */
export const LivingPostcardSchema = z.object({
  token: z.string().min(1),
  createdAt: z.string(),
  memberName: z.string().min(1),
  memberRelation: z.string().min(1),
  languageCode: SupportedLanguageCodeSchema,
  title: z.string().min(1),
  titleNative: z.string().optional(),
  quoteNative: z.string().min(1),
  quoteRomanized: z.string().optional(),
  quoteEnglish: z.string().min(1),
  secretTip: z.string().optional(),
  callSpark: z.string().min(1),
  artifactImageUrl: z.string().optional(),
  secretTipBboxNorm: NormalizedBoxSchema.optional(),
  audioUrl: z.string().optional(),
  audioSource: z.enum(["original", "bulbul"]),
  courtyardName: z.string().min(1),
});
export type LivingPostcard = z.infer<typeof LivingPostcardSchema>;
