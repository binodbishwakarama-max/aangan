import type { SupportedLanguageCode } from "@/types/domain";
import { SUPPORTED_LANGUAGES } from "@/lib/i18n/languages";

const LOADED_FONTS = new Set<string>(["hi-IN", "ta-IN", "bn-IN", "en-IN"]);

const GOOGLE_FONT_URLS: Partial<Record<SupportedLanguageCode, string>> = {
  "te-IN":
    "https://fonts.googleapis.com/css2?family=Noto+Sans+Telugu:wght@400;600;700&family=Tiro+Telugu&display=swap",
  "mr-IN":
    "https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;600;700&display=swap",
  "kn-IN":
    "https://fonts.googleapis.com/css2?family=Noto+Sans+Kannada:wght@400;600;700&family=Tiro+Kannada&display=swap",
  "ml-IN":
    "https://fonts.googleapis.com/css2?family=Noto+Sans+Malayalam:wght@400;600;700&display=swap",
  "gu-IN":
    "https://fonts.googleapis.com/css2?family=Noto+Sans+Gujarati:wght@400;600;700&display=swap",
  "pa-IN":
    "https://fonts.googleapis.com/css2?family=Noto+Sans+Gurmukhi:wght@400;600;700&display=swap",
  "od-IN":
    "https://fonts.googleapis.com/css2?family=Noto+Sans+Oriya:wght@400;600;700&display=swap",
};

export function ensureIndicFontLoaded(lang: SupportedLanguageCode): void {
  if (typeof document === "undefined" || LOADED_FONTS.has(lang)) return;
  const href = GOOGLE_FONT_URLS[lang];
  if (!href) return;
  LOADED_FONTS.add(lang);
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  document.head.appendChild(link);
}

export function isIndicLanguage(lang: string): boolean {
  const meta = SUPPORTED_LANGUAGES.find((l) => l.code === lang);
  return meta ? meta.isIndic : false;
}
