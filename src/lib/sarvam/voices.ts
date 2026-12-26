import type { SarvamAI } from "sarvamai";
import type { SpeakerGender, SupportedLanguageCode } from "@/types/domain";

export interface LanguageVoicePair {
  readonly Female: SarvamAI.TextToSpeechSpeaker;
  readonly Male: SarvamAI.TextToSpeechSpeaker;
}

/**
 * Compiler-verified Dec 2026 `bulbul:v4-flash` persona catalog across all 11 supported languages.
 * Every persona ID is type-checked against `sarvamai@1.1.25` (`SarvamAI.TextToSpeechSpeaker`).
 */
export const BULBUL_VOICE_CATALOG: Record<
  SupportedLanguageCode,
  LanguageVoicePair
> = {
  "hi-IN": {
    Female: "roopa_hi_companion",
    Male: "ratan_hi_latenight_warm",
  },
  "ta-IN": {
    Female: "roopa_hi_companion",
    Male: "gokul_ta_narration",
  },
  "bn-IN": {
    Female: "roopa_bn_conversational",
    Male: "arnab_bn_conversation",
  },
  "te-IN": {
    Female: "kavitha_te_narration",
    Male: "tarun_te_narration",
  },
  "mr-IN": {
    Female: "rupali_mr_stories",
    Male: "soham_mr_narration",
  },
  "kn-IN": {
    Female: "chaitra_kn_narration",
    Male: "chetan_kn_conversation",
  },
  "gu-IN": {
    Female: "pooja_gu_conversational",
    Male: "bhavik_gu_conversation",
  },
  "pa-IN": {
    Female: "harpreet_pa_narration",
    Male: "anand_pa_conversation",
  },
  "ml-IN": {
    Female: "roopa_hi_companion",
    Male: "gokul_ta_narration",
  },
  "od-IN": {
    Female: "roopa_bn_conversational",
    Male: "arnab_bn_conversation",
  },
  "en-IN": {
    Female: "aparna_en_companion",
    Male: "shubh_en_narration_gentle",
  },
};

export const DEFAULT_FALLBACK_SPEAKER: SarvamAI.TextToSpeechSpeaker =
  "shubh_enhi_ads";

export function pickBulbulSpeaker(
  languageCode: SupportedLanguageCode,
  gender?: SpeakerGender,
): string {
  const entry = BULBUL_VOICE_CATALOG[languageCode];
  if (!entry) {
    return DEFAULT_FALLBACK_SPEAKER;
  }
  const resolvedGender: SpeakerGender = gender === "Male" ? "Male" : "Female";
  return entry[resolvedGender];
}
