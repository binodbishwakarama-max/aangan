"use client";

import React, { useState } from "react";
import { Sparkles, Volume2, X } from "lucide-react";
import type { Courtyard, FamilyMember } from "@/types/domain";
import { SUPPORTED_LANGUAGES } from "@/lib/i18n/languages";

interface SundayPromptModalProps {
  code: string;
  member: FamilyMember;
  onClose: () => void;
  onUpdated: (courtyard: Courtyard) => void;
}

export function SundayPromptModal({
  code,
  member,
  onClose,
  onUpdated,
}: SundayPromptModalProps) {
  const [textOriginal, setTextOriginal] = useState(
    member.activeStoryPrompt?.textOriginal ??
      `Tell me a favorite winter memory or kitchen tip from home, ${member.name}!`,
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultPrompt, setResultPrompt] = useState(member.activeStoryPrompt);

  const lang = SUPPORTED_LANGUAGES.find(
    (l) => l.code === member.preferredLanguage,
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/courtyards/${code}/prompts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          memberId: member.id,
          textOriginal: textOriginal.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create prompt");
      setResultPrompt(data.prompt);
      onUpdated(data.courtyard);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send prompt");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A2238]/45 p-4 backdrop-blur-xs">
      <div className="courtyard-card w-full max-w-lg rounded-2xl p-6">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#2B6249] uppercase">
              Sunday Story Prompt · Mayura + Bulbul v4-flash
            </p>
            <h3 className="font-editorial text-2xl font-semibold text-[#1A2238]">
              Ask {member.name} in {lang?.englishName}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#6B655D] hover:bg-[#EFE6D4]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-xs text-[#464E63]">
          Type in English — Aangan translates it into warm spoken{" "}
          <strong>{lang?.nativeName}</strong> (<code>spoken-form-in-native</code>
          ) and generates a gentle <code>bulbul:v4-flash</code> audio greeting
          waiting on {member.name}&apos;s Ghar Link.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <textarea
            rows={3}
            required
            value={textOriginal}
            onChange={(e) => setTextOriginal(e.target.value)}
            className="w-full rounded-xl border border-[#C8B08A] bg-[#FFFDF8] p-3 text-sm text-[#1A2238] focus:border-[#B84326] focus:outline-none"
            placeholder="Ask about a childhood memory, festival dish, or recipe secret..."
          />

          {error && (
            <p className="rounded-lg bg-[#FBECE7] px-3 py-2 text-xs text-[#9E351B]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2B6249] px-4 py-2.5 text-sm font-semibold text-[#FFFDF8] hover:bg-[#1D543C] disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" />
            {submitting
              ? "Translating & Generating Bulbul Audio..."
              : `Translate & Voice Prompt for ${member.name}`}
          </button>
        </form>

        {resultPrompt && (
          <div className="mt-4 rounded-xl border border-[#E3D4BC] bg-[#EFE6D4]/70 p-4">
            <p className="text-[11px] font-semibold tracking-wider text-[#8C5606] uppercase">
              Active on {member.name}&apos;s Ghar Link
            </p>
            <p
              data-script={lang?.isIndic ? "indic" : undefined}
              className="mt-1.5 text-base font-medium text-[#1A2238]"
            >
              &ldquo;{resultPrompt.textLocalized}&rdquo;
            </p>
            {resultPrompt.audioUrl && (
              <div className="mt-3 flex items-center gap-2">
                <Volume2 className="h-4 w-4 text-[#2B6249]" />
                <audio
                  controls
                  src={resultPrompt.audioUrl}
                  className="h-9 w-full"
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
