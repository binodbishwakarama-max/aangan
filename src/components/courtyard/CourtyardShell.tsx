"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Activity,
  Camera,
  ExternalLink,
  Mic,
  RotateCcw,
  Settings,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { Courtyard, FamilyMember, HeirloomMemory } from "@/types/domain";
import type { QuotaStatus } from "@/types/telemetry";
import { FamilyCircleGrid } from "./FamilyCircleGrid";
import { MemberModal } from "./MemberModal";
import { GharLinkQrModal } from "./GharLinkQrModal";
import { SundayPromptModal } from "./SundayPromptModal";
import { CallCompanionDrawer } from "./CallCompanionDrawer";
import { AddMemoryStudio } from "@/components/studio/AddMemoryStudio";
import { HeirloomVault } from "@/components/vault/HeirloomVault";
import { SarvamXRayDrawer } from "@/components/vault/SarvamXRayDrawer";
import { LivingPostcardModal } from "@/components/postcard/LivingPostcardModal";

interface CourtyardShellProps {
  code: string;
  initialCourtyard: Courtyard;
  initialQuota: QuotaStatus;
}

export function CourtyardShell({
  code,
  initialCourtyard,
  initialQuota,
}: CourtyardShellProps) {
  const [courtyard, setCourtyard] = useState<Courtyard>(initialCourtyard);
  const [quota] = useState<QuotaStatus>(initialQuota);
  const [studioTab, setStudioTab] = useState<"voice" | "artifact">("voice");
  const [resetting, setResetting] = useState(false);

  // Modals & Drawers
  const [memberModalState, setMemberModalState] = useState<{
    mode: "add" | "edit" | "owner";
    member?: FamilyMember;
  } | null>(null);
  const [gharQrMember, setGharQrMember] = useState<FamilyMember | null>(null);
  const [promptMember, setPromptMember] = useState<FamilyMember | null>(null);
  const [callMember, setCallMember] = useState<FamilyMember | null>(null);
  const [xrayMemory, setXrayMemory] = useState<HeirloomMemory | null>(null);
  const [postcardMemory, setPostcardMemory] = useState<HeirloomMemory | null>(
    null,
  );

  const handleMemoryUpdated = (updated: HeirloomMemory) => {
    setCourtyard((prev) => ({
      ...prev,
      memories: prev.memories.map((m) => (m.id === updated.id ? updated : m)),
    }));
  };

  const handleResetDemo = async () => {
    setResetting(true);
    try {
      const res = await fetch(`/api/courtyards/${code}/reset`, {
        method: "POST",
      });
      if (res.ok) {
        const data = await res.json();
        setCourtyard(data.courtyard);
      }
    } finally {
      setResetting(false);
    }
  };

  const scrollToStudio = (tab: "voice" | "artifact") => {
    setStudioTab(tab);
    document
      .getElementById("live-studio")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const maMember = courtyard.members.find((m) => m.slug === "ma") ?? courtyard.members[0];

  return (
    <div className="min-h-screen pb-16">
      <div className="dak-top-trim" aria-hidden="true" />

      {/* Sticky Courtyard Header */}
      <header className="sticky top-0 z-30 border-b border-[#E3D4BC] bg-[#F6F0E4]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#B84326] font-editorial text-xl font-bold text-[#FFFDF8] shadow-xs">
              आ
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-editorial text-xl font-semibold text-[#1A2238]">
                  Aangan · आँगन
                </h1>
                <span className="hidden rounded-full border border-[#E3D4BC] bg-[#FBF7EE] px-2.5 py-0.5 text-[11px] font-medium text-[#6B655D] sm:inline-block">
                  {courtyard.name}
                </span>
              </div>
              <p className="text-[11px] text-[#6B655D]">
                Family Call Companion &amp; Living Heirloom Bridge · 6 Sarvam AI Engines
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {quota.judgeBypassActive && (
              <span className="font-telemetry inline-flex items-center gap-1 rounded-full border border-[#6FD3A6] bg-[#EBF3EE] px-2.5 py-1 text-[11px] font-semibold text-[#2B6249]">
                <ShieldCheck className="h-3.5 w-3.5" />
                Judge Mode
              </span>
            )}

            <button
              type="button"
              onClick={() => setMemberModalState({ mode: "owner" })}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#C8B08A] bg-[#FBF7EE] px-3 py-1.5 text-xs font-semibold text-[#1A2238] transition hover:bg-[#EFE6D4]"
            >
              <Settings className="h-3.5 w-3.5 text-[#8C5606]" />
              Courtyard
            </button>

            <button
              type="button"
              onClick={() =>
                setXrayMemory(courtyard.memories[0] ?? null)
              }
              className="font-telemetry inline-flex items-center gap-1.5 rounded-xl bg-[#161D30] px-3 py-1.5 text-xs font-semibold text-[#F4EDE0] transition hover:bg-[#1E2740]"
            >
              <Activity className="h-3.5 w-3.5 text-[#E5A93C]" />
              Sarvam X-Ray
            </button>
          </div>
        </div>
      </header>

      {/* Judge Quick-Try Strip */}
      <div className="border-b border-[#E3D4BC] bg-[#EFE6D4]/80">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[#8C5606]">
            <Sparkles className="h-3.5 w-3.5 text-[#C98617]" />
            Quick Try Live:
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => scrollToStudio("voice")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#C8B08A] bg-[#FBF7EE] px-2.5 py-1 text-xs font-semibold text-[#1A2238] hover:bg-[#FDF4DF]"
            >
              <Mic className="h-3.5 w-3.5 text-[#B84326]" />
              Hindi Voice Sample
            </button>
            <button
              type="button"
              onClick={() => scrollToStudio("artifact")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#C8B08A] bg-[#FBF7EE] px-2.5 py-1 text-xs font-semibold text-[#1A2238] hover:bg-[#FDF4DF]"
            >
              <Camera className="h-3.5 w-3.5 text-[#2B6249]" />
              Scan Recipe Sample
            </button>
            {maMember && (
              <Link
                href={`/c/${code}/ghar/${maMember.slug}`}
                target="_blank"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#C8B08A] bg-[#FBF7EE] px-2.5 py-1 text-xs font-semibold text-[#1A2238] hover:bg-[#FDF4DF]"
              >
                Open {maMember.name}&apos;s Ghar Link
                <ExternalLink className="h-3 w-3 text-[#8C5606]" />
              </Link>
            )}
            <button
              type="button"
              disabled={resetting}
              onClick={handleResetDemo}
              className="inline-flex items-center gap-1 rounded-lg border border-[#C8B08A] bg-[#FBF7EE] px-2.5 py-1 text-xs font-medium text-[#6B655D] hover:text-[#1A2238] disabled:opacity-50"
            >
              <RotateCcw className="h-3 w-3" />
              {resetting ? "Resetting..." : "Reset Demo"}
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl space-y-10 px-4 pt-7 sm:px-6">
        {/* Editorial Sunlit Courtyard Hero */}
        <section className="courtyard-hero relative overflow-hidden rounded-3xl p-6 sm:p-8">
          <div
            aria-hidden="true"
            className="font-editorial pointer-events-none absolute -right-4 -bottom-8 select-none text-[140px] leading-none font-bold text-[#C8B08A]/18"
          >
            आँगन
          </div>

          <div className="relative grid gap-6 lg:grid-cols-12 lg:items-center">
            <div className="space-y-3 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#E9CE91] bg-[#FDF4DF] px-3 py-1 text-[11px] font-semibold tracking-[0.14em] text-[#8C5606] uppercase">
                <Sparkles className="h-3 w-3 text-[#C98617]" />
                Track 06 · Call Family More · {courtyard.name}
              </div>
              <h2 className="font-editorial text-3xl leading-[1.15] font-semibold text-[#1A2238] sm:text-4xl">
                Beyond &ldquo;Khana Khaya?&rdquo; — turn your parents&apos; voices
                and handwritten recipes into real calls home.
              </h2>
              <p className="max-w-xl text-sm leading-relaxed text-[#464E63]">
                Aangan never puts an AI bot on the phone with your parents. It
                listens to their regional voice notes and handwritten paper,
                surfaces gentle emotional subtext in ~48ms, and hands you warm
                reasons to pick up the phone today.
              </p>
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => scrollToStudio("voice")}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#B84326] px-4 py-2.5 text-xs font-semibold text-[#FFFDF8] shadow-sm transition hover:bg-[#9E351B]"
                >
                  <Mic className="h-3.5 w-3.5" />
                  Try Live Voice Race (saaras + prism + 105b)
                </button>
                <button
                  type="button"
                  onClick={() => scrollToStudio("artifact")}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#C8B08A] bg-[#FFFDF8] px-4 py-2.5 text-xs font-semibold text-[#1A2238] transition hover:bg-[#EFE6D4]"
                >
                  <Camera className="h-3.5 w-3.5 text-[#2B6249]" />
                  Scan Handwritten Recipe
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-[#323E5E] bg-[#161D30] p-4 text-[#F4EDE0] shadow-lg lg:col-span-5">
              <div className="flex items-center justify-between border-b border-[#323E5E] pb-2.5">
                <p className="font-telemetry flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#E5A93C] uppercase">
                  <Activity className="h-3.5 w-3.5" />
                  6 Live Sarvam AI Engines
                </p>
                <span className="font-telemetry rounded bg-[#1E2740] px-2 py-0.5 text-[10px] text-[#6FD3A6]">
                  11 Indian Languages
                </span>
              </div>
              <div className="font-telemetry mt-3 grid grid-cols-2 gap-2 text-[11px]">
                {[
                  { name: "saaras:v4", role: "Keyterm STT" },
                  { name: "sarvam-prism", role: "~48ms Subtext" },
                  { name: "sarvam-105b", role: "Call Sparks" },
                  { name: "mayura:v1", role: "3-Script Bridge" },
                  { name: "bulbul:v4-flash", role: "22 Voices TTS" },
                  { name: "Sarvam Extract", role: "Living Ink BBox" },
                ].map((eng) => (
                  <div
                    key={eng.name}
                    className="rounded-lg border border-[#323E5E]/80 bg-[#1E2740]/90 px-2.5 py-2"
                  >
                    <p className="font-semibold text-[#F4EDE0]">{eng.name}</p>
                    <p className="text-[10px] text-[#9AA5BE]">{eng.role}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <FamilyCircleGrid
          members={courtyard.members}
          memories={courtyard.memories}
          onCallMember={(m) => setCallMember(m)}
          onShareGharLink={(m) => setGharQrMember(m)}
          onSetPrompt={(m) => setPromptMember(m)}
          onAddMember={() => setMemberModalState({ mode: "add" })}
          onEditMember={(m) => setMemberModalState({ mode: "edit", member: m })}
        />

        <AddMemoryStudio
          code={code}
          courtyard={courtyard}
          quota={quota}
          activeTab={studioTab}
          onTabChange={setStudioTab}
          onCourtyardUpdated={setCourtyard}
          onInspectXRay={(mem) => setXrayMemory(mem)}
        />

        <HeirloomVault
          code={code}
          members={courtyard.members}
          memories={courtyard.memories}
          onMemoryUpdated={handleMemoryUpdated}
          onInspectXRay={(mem) => setXrayMemory(mem)}
          onOpenPostcard={(mem) => setPostcardMemory(mem)}
        />
      </main>

      {/* Modals & Drawers */}
      {memberModalState && (
        <MemberModal
          code={code}
          mode={memberModalState.mode}
          member={memberModalState.member}
          courtyard={courtyard}
          onClose={() => setMemberModalState(null)}
          onSaved={(updated) => {
            setCourtyard(updated);
            setMemberModalState(null);
          }}
        />
      )}

      {gharQrMember && (
        <GharLinkQrModal
          code={code}
          ownerName={courtyard.ownerName}
          member={gharQrMember}
          onClose={() => setGharQrMember(null)}
        />
      )}

      {promptMember && (
        <SundayPromptModal
          code={code}
          member={promptMember}
          onClose={() => setPromptMember(null)}
          onUpdated={setCourtyard}
        />
      )}

      {callMember && (
        <CallCompanionDrawer
          code={code}
          member={
            courtyard.members.find((m) => m.id === callMember.id) ?? callMember
          }
          memories={courtyard.memories}
          onClose={() => setCallMember(null)}
          onCourtyardUpdated={setCourtyard}
        />
      )}

      {postcardMemory && (
        <LivingPostcardModal
          code={code}
          memory={postcardMemory}
          onClose={() => setPostcardMemory(null)}
        />
      )}

      <SarvamXRayDrawer
        memory={xrayMemory}
        onClose={() => setXrayMemory(null)}
      />
    </div>
  );
}
