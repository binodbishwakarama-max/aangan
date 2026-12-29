"use client";

import React, { useState } from "react";
import { Languages, Loader2 } from "lucide-react";
import type { HeirloomMemory, SupportedLanguageCode } from "@/types/domain";
import { SUPPORTED_LANGUAGES } from "@/lib/i18n/languages";
import { ensureIndicFontLoaded } from "@/lib/i18n/font-loader";

interface ThreeScriptBridgeProps {
  code: string;
  memory: HeirloomMemory;
  memberLang: SupportedLanguageCode;
  matchedKeyterms?: string[];
  onMemoryUpdated: (updated: HeirloomMemory) => void;
}

type ScriptMode = "native" | "roman" | "translated";

function highlightTextWithKeyterms(
  text: string,
  keyterms: string[],
): React.ReactNode {
  if (!keyterms.length) return text;
  const escaped = keyterms
    .filter((k) => k.trim().length >= 2)
    .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!escaped.length) return text;
  const re = new RegExp(`(${escaped.join("|")})`, "gi");
  const parts = text.split(re);
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <mark
        key={`${part}-${i}`}
        title="saaras:v4 Family Dictionary keyterm matched"
        className="rounded bg-[#FDF4DF] px-1 py-0.5 font-semibold text-[#8C5606] ring-1 ring-[#E9CE91]"
      >
        {part}
      </mark>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    ),
  );
}

export function ThreeScriptBridge({
  code,
  memory,
  memberLang,
  matchedKeyterms = [],
  onMemoryUpdated,
}: ThreeScriptBridgeProps) {
  const [mode, setMode] = useState<ScriptMode>("native");
  const [targetLang, setTargetLang] = useState<SupportedLanguageCode>("en-IN");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const origMeta = SUPPORTED_LANGUAGES.find(
    (l) => l.code === memory.originalLanguage,
  );
  const targetMeta = SUPPORTED_LANGUAGES.find((l) => l.code === targetLang);

  const fetchTranslation = async (
    lang: SupportedLanguageCode,
    outputScript: "roman" | null,
  ) => {
    setLoading(true);
    setError(null);
    try {
      ensureIndicFontLoaded(lang);
      const res = await fetch(`/api/courtyards/${code}/translate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          memoryId: memory.id,
          targetLang: lang,
          outputScript,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Translation failed");
      if (outputScript === "roman") {
        onMemoryUpdated({ ...memory, romanizedText: data.text });
      } else {
        onMemoryUpdated({
          ...memory,
          translations: { ...memory.translations, [lang]: data.text },
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not translate");
    } finally {
      setLoading(false);
    }
  };

  const handleSelectMode = async (next: ScriptMode) => {
    setMode(next);
    if (next === "roman" && !memory.romanizedText) {
      await fetchTranslation(memberLang, "roman");
    } else if (next === "translated" && !memory.translations[targetLang]) {
      await fetchTranslation(targetLang, null);
    }
  };

  const handleTargetLangChange = async (nextLang: SupportedLanguageCode) => {
    setTargetLang(nextLang);
    setMode("translated");
    if (!memory.translations[nextLang]) {
      await fetchTranslation(nextLang, null);
    }
  };

  const displayText =
    mode === "native"
      ? memory.originalText
      : mode === "roman"
        ? memory.romanizedText ?? memory.originalText
        : memory.translations[targetLang] ??
          memory.translations["en-IN"] ??
          memory.warmSummary;

  const isIndicDisplay =
    (mode === "native" && origMeta?.isIndic) ||
    (mode === "translated" && targetMeta?.isIndic);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="3-Script Generational Bridge"
          className="inline-flex rounded-xl border border-[#C8B08A] bg-[#EFE6D4] p-0.5 text-xs font-semibold"
        >
          <button
            type="button"
            onClick={() => handleSelectMode("native")}
            className={`rounded-lg px-2.5 py-1 transition ${
              mode === "native"
                ? "bg-[#FBF7EE] text-[#1A2238] shadow-xs"
                : "text-[#464E63] hover:text-[#1A2238]"
            }`}
          >
            {origMeta?.nativeName ?? "Native"} Script
          </button>
          <button
            type="button"
            onClick={() => handleSelectMode("roman")}
            className={`rounded-lg px-2.5 py-1 transition ${
              mode === "roman"
                ? "bg-[#FBF7EE] text-[#1A2238] shadow-xs"
                : "text-[#464E63] hover:text-[#1A2238]"
            }`}
          >
            Romanized (Hinglish/Phonetic)
          </button>
          <button
            type="button"
            onClick={() => handleSelectMode("translated")}
            className={`rounded-lg px-2.5 py-1 transition ${
              mode === "translated"
                ? "bg-[#FBF7EE] text-[#1A2238] shadow-xs"
                : "text-[#464E63] hover:text-[#1A2238]"
            }`}
          >
            Warm {targetMeta?.englishName ?? "English"}
          </button>
        </div>

        <label className="inline-flex items-center gap-1.5 text-xs text-[#464E63]">
          <Languages className="h-3.5 w-3.5 text-[#8C5606]" />
          <select
            aria-label="Translate into 11 Indian languages"
            value={targetLang}
            onChange={(e) =>
              handleTargetLangChange(e.target.value as SupportedLanguageCode)
            }
            className="rounded-lg border border-[#C8B08A] bg-[#FBF7EE] px-2 py-1 text-xs font-medium text-[#1A2238]"
          >
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.englishName} ({l.nativeName})
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="rounded-xl border border-[#E3D4BC] bg-[#FFFDF8] p-3.5 text-sm leading-relaxed text-[#1A2238]">
        {loading ? (
          <p className="flex items-center gap-2 text-xs text-[#6B655D]">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#B84326]" />
            Bridging script with Sarvam Mayura v1...
          </p>
        ) : (
          <p
            data-script={isIndicDisplay ? "indic" : undefined}
            className="whitespace-pre-line"
          >
            {mode === "native" || mode === "roman"
              ? highlightTextWithKeyterms(displayText, matchedKeyterms)
              : displayText}
          </p>
        )}
        {error && <p className="mt-2 text-xs text-[#9E351B]">{error}</p>}
      </div>
    </div>
  );
}
