export const SUPPORTED_LANGUAGE_CODES = [
  "hi-IN",
  "ta-IN",
  "te-IN",
  "bn-IN",
  "mr-IN",
  "kn-IN",
  "ml-IN",
  "gu-IN",
  "pa-IN",
  "od-IN",
  "en-IN",
] as const;

export type SupportedLanguageCode = (typeof SUPPORTED_LANGUAGE_CODES)[number];

export interface LanguageMetadata {
  code: SupportedLanguageCode;
  englishName: string;
  nativeName: string;
  shortBadge: string;
  scriptTag: string;
  isIndic: boolean;
  googleFontFamily: string;
  /**
   * Two-letter voice persona tag embedded in `bulbul:v4-flash` speaker IDs
   * (`<name>_<tag>_<style>`). Note: Odia uses BCP-47 `od-IN`, while
   * `bulbul:v4-flash` speaker IDs use `_or_`.
   */
  bulbulLangTag: string;
}

export const SUPPORTED_LANGUAGES: readonly LanguageMetadata[] = [
  {
    code: "hi-IN",
    englishName: "Hindi",
    nativeName: "हिन्दी",
    shortBadge: "HI",
    scriptTag: "Devanagari",
    isIndic: true,
    googleFontFamily: "Noto Sans Devanagari",
    bulbulLangTag: "hi",
  },
  {
    code: "ta-IN",
    englishName: "Tamil",
    nativeName: "தமிழ்",
    shortBadge: "TA",
    scriptTag: "Tamil",
    isIndic: true,
    googleFontFamily: "Noto Sans Tamil",
    bulbulLangTag: "ta",
  },
  {
    code: "te-IN",
    englishName: "Telugu",
    nativeName: "తెలుగు",
    shortBadge: "TE",
    scriptTag: "Telugu",
    isIndic: true,
    googleFontFamily: "Noto Sans Telugu",
    bulbulLangTag: "te",
  },
  {
    code: "bn-IN",
    englishName: "Bengali",
    nativeName: "বাংলা",
    shortBadge: "BN",
    scriptTag: "Bengali",
    isIndic: true,
    googleFontFamily: "Noto Sans Bengali",
    bulbulLangTag: "bn",
  },
  {
    code: "mr-IN",
    englishName: "Marathi",
    nativeName: "मराठी",
    shortBadge: "MR",
    scriptTag: "Devanagari",
    isIndic: true,
    googleFontFamily: "Noto Sans Devanagari",
    bulbulLangTag: "mr",
  },
  {
    code: "kn-IN",
    englishName: "Kannada",
    nativeName: "ಕನ್ನಡ",
    shortBadge: "KN",
    scriptTag: "Kannada",
    isIndic: true,
    googleFontFamily: "Noto Sans Kannada",
    bulbulLangTag: "kn",
  },
  {
    code: "ml-IN",
    englishName: "Malayalam",
    nativeName: "മലയാളം",
    shortBadge: "ML",
    scriptTag: "Malayalam",
    isIndic: true,
    googleFontFamily: "Noto Sans Malayalam",
    bulbulLangTag: "ml",
  },
  {
    code: "gu-IN",
    englishName: "Gujarati",
    nativeName: "ગુજરાતી",
    shortBadge: "GU",
    scriptTag: "Gujarati",
    isIndic: true,
    googleFontFamily: "Noto Sans Gujarati",
    bulbulLangTag: "gu",
  },
  {
    code: "pa-IN",
    englishName: "Punjabi",
    nativeName: "ਪੰਜਾਬੀ",
    shortBadge: "PA",
    scriptTag: "Gurmukhi",
    isIndic: true,
    googleFontFamily: "Noto Sans Gurmukhi",
    bulbulLangTag: "pa",
  },
  {
    code: "od-IN",
    englishName: "Odia",
    nativeName: "ଓଡ଼ିଆ",
    shortBadge: "OD",
    scriptTag: "Odia",
    isIndic: true,
    googleFontFamily: "Noto Sans Oriya",
    bulbulLangTag: "or",
  },
  {
    code: "en-IN",
    englishName: "English",
    nativeName: "English",
    shortBadge: "EN",
    scriptTag: "Latin",
    isIndic: false,
    googleFontFamily: "Plus Jakarta Sans",
    bulbulLangTag: "en",
  },
] as const;

const SUPPORTED_CODE_SET = new Set<string>(SUPPORTED_LANGUAGE_CODES);

export function isSupportedLanguage(code: string): code is SupportedLanguageCode {
  return SUPPORTED_CODE_SET.has(code);
}

export const SUPPORTED_LANGUAGE_MAP: Record<
  SupportedLanguageCode,
  LanguageMetadata
> = Object.fromEntries(
  SUPPORTED_LANGUAGES.map((entry) => [entry.code, entry]),
) as Record<SupportedLanguageCode, LanguageMetadata>;

export function getLanguageMetadata(code: string): LanguageMetadata {
  return isSupportedLanguage(code)
    ? SUPPORTED_LANGUAGE_MAP[code]
    : SUPPORTED_LANGUAGE_MAP["en-IN"];
}
