"use client";

import React, { useState } from "react";
import {
  Activity,
  ChefHat,
  Heart,
  HeartPulse,
  Lock,
  Printer,
  ScrollText,
  Sparkles,
} from "lucide-react";
import type {
  FamilyMember,
  HeirloomMemory,
  MemoryCategory,
} from "@/types/domain";
import { SUPPORTED_LANGUAGES } from "@/lib/i18n/languages";
import { BrassRadioPlayer } from "./BrassRadioPlayer";
import { LivingInkOverlay, annotationKey } from "./LivingInkOverlay";
import { ThreeScriptBridge } from "./ThreeScriptBridge";

interface HeirloomVaultProps {
  code: string;
  members: FamilyMember[];
  memories: HeirloomMemory[];
  onMemoryUpdated: (updated: HeirloomMemory) => void;
  onInspectXRay: (memory: HeirloomMemory) => void;
  onOpenPostcard: (memory: HeirloomMemory) => void;
}

const CATEGORY_LABELS: Record<MemoryCategory, string> = {
  recipe: "Heirloom Recipe",
  story: "Family Story",
  health_care: "Health & Care",
  everyday_checkin: "Warm Check-in",
};

export function HeirloomVault({
  code,
  members,
  memories,
  onMemoryUpdated,
  onInspectXRay,
  onOpenPostcard,
}: HeirloomVaultProps) {
  const [memberFilter, setMemberFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [activeBoxes, setActiveBoxes] = useState<Record<string, string | null>>(
    {},
  );

  const filtered = memories.filter((m) => {
    if (memberFilter !== "all" && m.memberId !== memberFilter) return false;
    if (
      categoryFilter !== "all" &&
      m.prismResult?.category !== categoryFilter
    ) {
      return false;
    }
    return true;
  });

  const speakSnippet = async (
    memory: HeirloomMemory,
    lang: FamilyMember["preferredLanguage"],
    text: string,
  ) => {
    try {
      const res = await fetch(`/api/courtyards/${code}/tts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          memoryId: memory.id,
          languageCode: lang,
          text,
        }),
      });
      const data = await res.json();
      if (res.ok && data.audioUrl) {
        const audio = new Audio(data.audioUrl);
        await audio.play();
      }
    } catch {
      // Ignore autoplay errors
    }
  };

  return (
    <section aria-labelledby="vault-heading" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-[0.16em] text-[#8C5606] uppercase">
            Living Heirloom Vault
          </p>
          <h2
            id="vault-heading"
            className="font-editorial text-2xl font-semibold text-[#1A2238]"
          >
            Voices, Recipes &amp; Care Threads Preserved Across Generations
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by family member"
            value={memberFilter}
            onChange={(e) => setMemberFilter(e.target.value)}
            className="rounded-xl border border-[#C8B08A] bg-[#FBF7EE] px-3 py-1.5 text-xs font-semibold text-[#1A2238]"
          >
            <option value="all">All Family ({memories.length})</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-[#C8B08A] bg-[#FBF7EE] px-3 py-1.5 text-xs font-semibold text-[#1A2238]"
          >
            <option value="all">All Themes</option>
            <option value="recipe">Recipes</option>
            <option value="story">Stories</option>
            <option value="health_care">Health &amp; Care</option>
            <option value="everyday_checkin">Check-ins</option>
          </select>
        </div>
      </div>

      <div className="space-y-5">
        {filtered.map((memory) => {
          const member = members.find((m) => m.id === memory.memberId);
          const langMeta = SUPPORTED_LANGUAGES.find(
            (l) => l.code === memory.originalLanguage,
          );
          const isHealthPrivate =
            memory.prismResult?.category === "health_care" ||
            memory.structuredData?.kind === "prescription";
          const activeKey = activeBoxes[memory.id] ?? null;

          const setBoxKey = (k: string | null) =>
            setActiveBoxes((prev) => ({ ...prev, [memory.id]: k }));

          const findAnnotationKeyByValue = (val: string) => {
            const idx = (memory.annotations ?? []).findIndex(
              (a) =>
                a.value === val ||
                a.value.includes(val.slice(0, 12)) ||
                val.includes(a.value.slice(0, 12)),
            );
            return idx >= 0
              ? annotationKey(memory.annotations![idx], idx)
              : null;
          };

          return (
            <article
              key={memory.id}
              id={memory.id}
              className="courtyard-card rounded-2xl p-5 sm:p-6"
            >
              {/* Header Row */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E3D4BC] pb-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="dak-stamp rounded px-2 py-0.5 text-[11px] font-semibold text-[#1A2238]">
                      {langMeta?.shortBadge ?? memory.originalLanguage}
                    </span>
                    <span className="text-xs font-semibold text-[#464E63]">
                      {member?.name ?? "Family"} ·{" "}
                      {new Date(memory.createdAt).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                      })}
                    </span>
                    {memory.prismResult && (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          isHealthPrivate
                            ? "border border-[#B7D3C2] bg-[#EBF3EE] text-[#2B6249]"
                            : "border border-[#E9CE91] bg-[#FDF4DF] text-[#8C5606]"
                        }`}
                      >
                        {memory.prismResult.category === "recipe" ? (
                          <ChefHat className="h-3 w-3" />
                        ) : isHealthPrivate ? (
                          <HeartPulse className="h-3 w-3" />
                        ) : (
                          <ScrollText className="h-3 w-3" />
                        )}
                        {CATEGORY_LABELS[memory.prismResult.category]}
                      </span>
                    )}
                    {memory.prismResult?.unspokenLonging.triggered && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#E5B2A3] bg-[#FBECE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#9E351B]">
                        <Heart className="h-3 w-3 fill-current" />
                        Unspoken Longing{" "}
                        {Math.round(
                          memory.prismResult.unspokenLonging.score * 100,
                        )}
                        %
                      </span>
                    )}
                  </div>

                  <h3 className="font-editorial text-2xl font-semibold text-[#1A2238]">
                    {memory.title}
                  </h3>
                  {memory.titleNative && memory.titleNative !== memory.title && (
                    <p
                      data-script={langMeta?.isIndic ? "indic" : undefined}
                      className="text-sm font-medium text-[#6B655D]"
                    >
                      {memory.titleNative}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isHealthPrivate ? (
                    <span
                      title="Care & prescription notes stay private inside your family courtyard"
                      className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-xl border border-[#B7D3C2] bg-[#EBF3EE] px-3 py-1.5 text-xs font-semibold text-[#2B6249]"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      Private Care Card
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenPostcard(memory)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#C8B08A] bg-[#FDF4DF] px-3 py-1.5 text-xs font-semibold text-[#8C5606] transition hover:bg-[#E9CE91]/60"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Living Postcard QR
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onInspectXRay(memory)}
                    className="font-telemetry inline-flex items-center gap-1.5 rounded-xl bg-[#161D30] px-3 py-1.5 text-xs font-semibold text-[#F4EDE0] transition hover:bg-[#1E2740]"
                  >
                    <Activity className="h-3.5 w-3.5 text-[#E5A93C]" />
                    X-Ray
                  </button>
                </div>
              </div>

              {/* Body: Split Living Ink + Translation/Structured */}
              <div
                className={`mt-4 grid gap-6 ${memory.artifactImageUrl ? "lg:grid-cols-12" : ""}`}
              >
                {memory.artifactImageUrl && (
                  <div className="lg:col-span-5">
                    <LivingInkOverlay
                      imageUrl={memory.artifactImageUrl}
                      title={memory.title}
                      annotations={memory.annotations}
                      activeFieldKey={activeKey}
                      onSelectField={setBoxKey}
                      onSpeakInk={(txt) =>
                        speakSnippet(
                          memory,
                          member?.preferredLanguage ?? "hi-IN",
                          txt,
                        )
                      }
                    />
                  </div>
                )}

                <div
                  className={`space-y-4 ${memory.artifactImageUrl ? "lg:col-span-7" : ""}`}
                >
                  <p className="text-sm leading-relaxed text-[#464E63]">
                    {memory.warmSummary}
                  </p>

                  {/* Structured Recipe / Prescription / Letter */}
                  {memory.structuredData?.kind === "recipe" && (
                    <div className="space-y-3 rounded-xl border border-[#E3D4BC] bg-[#F6F0E4]/60 p-4">
                      {memory.structuredData.ingredients.length > 0 && (
                        <div>
                          <p className="text-[11px] font-semibold tracking-wider text-[#8C5606] uppercase">
                            Ingredients (hover to highlight ink)
                          </p>
                          <ul className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
                            {memory.structuredData.ingredients.map((ing, i) => {
                              const k = findAnnotationKeyByValue(ing);
                              return (
                                <li
                                  key={i}
                                  onMouseEnter={() => k && setBoxKey(k)}
                                  onMouseLeave={() => setBoxKey(null)}
                                  className={`cursor-pointer rounded-lg px-2 py-1 text-xs transition ${
                                    k && activeKey === k
                                      ? "bg-[#FDF4DF] font-semibold text-[#8C5606] ring-1 ring-[#C98617]"
                                      : "text-[#1A2238] hover:bg-[#FDF4DF]/70"
                                  }`}
                                >
                                  • {ing}
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      )}
                      {memory.structuredData.secretTip && (
                        <div
                          onMouseEnter={() => {
                            const k = findAnnotationKeyByValue(
                              memory.structuredData?.kind === "recipe"
                                ? memory.structuredData.secretTip ?? ""
                                : "",
                            );
                            if (k) setBoxKey(k);
                          }}
                          onMouseLeave={() => setBoxKey(null)}
                          className="cursor-pointer rounded-xl border border-dashed border-[#A82B4A]/60 bg-[#FBECE7]/60 p-3 text-xs text-[#1A2238]"
                        >
                          <p className="font-semibold text-[#A82B4A]">
                            ★ Secret Family Tip
                          </p>
                          <p className="mt-0.5">
                            {memory.structuredData.secretTip}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {memory.structuredData?.kind === "prescription" && (
                    <div className="space-y-2.5 rounded-xl border border-[#B7D3C2] bg-[#EBF3EE]/70 p-4 text-xs text-[#1A2238]">
                      <div className="flex flex-wrap justify-between gap-2 font-semibold text-[#2B6249]">
                        <span>
                          {memory.structuredData.doctorOrClinic ??
                            "Family Care Note"}
                        </span>
                        {memory.structuredData.followUpDate && (
                          <span>
                            Follow-up: {memory.structuredData.followUpDate}
                          </span>
                        )}
                      </div>
                      <ul className="space-y-1">
                        {memory.structuredData.medications.map((med, i) => {
                          const k = findAnnotationKeyByValue(med);
                          return (
                            <li
                              key={i}
                              onMouseEnter={() => k && setBoxKey(k)}
                              onMouseLeave={() => setBoxKey(null)}
                              className={`cursor-pointer rounded px-2 py-1 ${
                                k && activeKey === k
                                  ? "bg-[#FFFDF8] font-semibold ring-1 ring-[#2B6249]"
                                  : "hover:bg-[#FFFDF8]/60"
                              }`}
                            >
                              • {med}
                            </li>
                          );
                        })}
                      </ul>
                      <p className="text-[11px] italic text-[#464E63]">
                        Friendly family check-in helper only — not medical
                        advice. Always follow your doctor&apos;s instructions.
                      </p>
                    </div>
                  )}

                  {/* 3-Script Generational Bridge */}
                  <ThreeScriptBridge
                    code={code}
                    memory={memory}
                    memberLang={member?.preferredLanguage ?? "hi-IN"}
                    matchedKeyterms={memory.sarvamTelemetry?.matchedKeyterms}
                    onMemoryUpdated={onMemoryUpdated}
                  />

                  {/* Brass-Radio Audio Player */}
                  <BrassRadioPlayer
                    code={code}
                    memory={memory}
                    memberName={member?.name ?? "Family"}
                    defaultLanguage={member?.preferredLanguage ?? "hi-IN"}
                    onMemoryUpdated={onMemoryUpdated}
                  />

                  {/* Compact Telemetry Footer */}
                  {memory.sarvamTelemetry && (
                    <div className="font-telemetry flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[#6B655D]">
                      <div className="flex flex-wrap items-center gap-2">
                        {memory.sarvamTelemetry.steps.map((s, idx) => (
                          <span
                            key={`${s.model}-${idx}`}
                            className="rounded bg-[#EFE6D4] px-2 py-0.5 text-[#464E63]"
                          >
                            {s.model} · {s.latencyMs}ms
                          </span>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => onInspectXRay(memory)}
                        className="inline-flex items-center gap-1 font-semibold text-[#B84326] hover:underline"
                      >
                        <Sparkles className="h-3 w-3" /> Full Sarvam X-Ray →
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
