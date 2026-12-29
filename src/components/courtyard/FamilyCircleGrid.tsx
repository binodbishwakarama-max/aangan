"use client";

import React from "react";
import {
  Edit2,
  Heart,
  MessageCircleHeart,
  PhoneCall,
  Plus,
  QrCode,
  Sparkles,
} from "lucide-react";
import type { FamilyMember, HeirloomMemory } from "@/types/domain";
import { SUPPORTED_LANGUAGES } from "@/lib/i18n/languages";
import { WarmthRingAvatar } from "./WarmthRingAvatar";

interface FamilyCircleGridProps {
  members: FamilyMember[];
  memories: HeirloomMemory[];
  onCallMember: (member: FamilyMember) => void;
  onShareGharLink: (member: FamilyMember) => void;
  onSetPrompt: (member: FamilyMember) => void;
  onAddMember: () => void;
  onEditMember: (member: FamilyMember) => void;
}

function daysAgo(iso: string): number {
  const diff = Date.now() - new Date(iso).getTime();
  return Math.max(0, Math.floor(diff / 86_400_000));
}

export function FamilyCircleGrid({
  members,
  memories,
  onCallMember,
  onShareGharLink,
  onSetPrompt,
  onAddMember,
  onEditMember,
}: FamilyCircleGridProps) {
  return (
    <section aria-labelledby="family-circle-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-[0.16em] text-[#8C5606] uppercase">
            Who Needs Your Voice Today
          </p>
          <h2
            id="family-circle-heading"
            className="font-editorial text-2xl font-semibold text-[#1A2238]"
          >
            Family Circle &amp; Beyond &ldquo;Khana Khaya?&rdquo; Sparks
          </h2>
        </div>
        <button
          type="button"
          onClick={onAddMember}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#C8B08A] bg-[#FBF7EE] px-3.5 py-2 text-sm font-medium text-[#1A2238] transition hover:bg-[#EFE6D4]"
        >
          <Plus className="h-4 w-4 text-[#B84326]" />
          Add Family Member
        </button>
      </div>

      <div className="grid gap-5 md:grid-cols-3">
        {members.map((member) => {
          const lang = SUPPORTED_LANGUAGES.find(
            (l) => l.code === member.preferredLanguage,
          );
          const days = daysAgo(member.lastMeaningfulCallAt);
          const latestMem = memories.find((m) => m.memberId === member.id);
          const missingYou = Boolean(
            latestMem?.prismResult?.unspokenLonging.triggered,
          );

          const driftLabel =
            days === 0
              ? "Called today · Warm & close"
              : days <= 3
                ? `${days}d ago · Warm & close`
                : missingYou || days >= 7
                  ? `${days} days · Missing you`
                  : `${days} days · Warm soon`;

          const accentBar =
            missingYou || days >= 7
              ? "from-[#B84326] to-[#E5A93C]"
              : days <= 3
                ? "from-[#2B6249] to-[#6FD3A6]"
                : "from-[#C98617] to-[#E9CE91]";

          return (
            <article
              key={member.id}
              className="courtyard-card courtyard-card-interactive relative flex flex-col justify-between overflow-hidden rounded-2xl p-5"
            >
              <div
                aria-hidden="true"
                className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${accentBar}`}
              />
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <WarmthRingAvatar
                      name={member.name}
                      driftScore={member.driftScore}
                      missingYou={missingYou}
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-editorial text-xl font-semibold text-[#1A2238]">
                          {member.name}
                        </h3>
                        <button
                          type="button"
                          onClick={() => onEditMember(member)}
                          title={`Edit ${member.name}`}
                          className="rounded-md p-1 text-[#6B655D] hover:bg-[#EFE6D4] hover:text-[#1A2238]"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p className="text-xs text-[#6B655D]">{member.relation}</p>
                    </div>
                  </div>

                  <span
                    data-script={lang?.isIndic ? "indic" : undefined}
                    className="dak-stamp inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold text-[#1A2238]"
                  >
                    {lang?.shortBadge ?? member.preferredLanguage}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      missingYou || days >= 7
                        ? "border border-[#E5B2A3] bg-[#FBECE7] text-[#9E351B]"
                        : days <= 3
                          ? "border border-[#B7D3C2] bg-[#EBF3EE] text-[#2B6249]"
                          : "border border-[#E9CE91] bg-[#FDF4DF] text-[#8C5606]"
                    }`}
                  >
                    {missingYou && <Heart className="h-3 w-3 fill-current" />}
                    {driftLabel}
                  </span>
                </div>

                <div className="mt-4 border-t border-[#E3D4BC] pt-3.5">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.12em] text-[#8C5606] uppercase">
                    <Sparkles className="h-3.5 w-3.5 text-[#C98617]" />
                    Beyond &ldquo;Khana Khaya?&rdquo;
                  </p>
                  <ol className="mt-2.5 space-y-2 text-sm leading-snug text-[#1A2238]">
                    {member.callSparks.slice(0, 3).map((spark, idx) => (
                      <li
                        key={spark.id}
                        className={`flex gap-2 ${spark.discussed ? "text-[#6B655D] line-through" : ""}`}
                      >
                        <span className="font-telemetry mt-0.5 text-xs font-semibold text-[#A98C5E]">
                          {idx + 1}.
                        </span>
                        <span>{spark.question}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>

              <div className="mt-5 space-y-2">
                <button
                  type="button"
                  onClick={() => onCallMember(member)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#B84326] px-4 py-2.5 text-sm font-semibold text-[#FFFDF8] shadow-sm transition hover:bg-[#9E351B]"
                >
                  <PhoneCall className="h-4 w-4" />
                  Call {member.name} Now
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onShareGharLink(member)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#C8B08A] bg-[#EFE6D4]/70 px-3 py-2 text-xs font-semibold text-[#1A2238] transition hover:bg-[#E8DCC4]"
                  >
                    <QrCode className="h-3.5 w-3.5 text-[#B84326]" />
                    Ghar Link / QR
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetPrompt(member)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#C8B08A] bg-[#EFE6D4]/70 px-3 py-2 text-xs font-semibold text-[#1A2238] transition hover:bg-[#E8DCC4]"
                  >
                    <MessageCircleHeart className="h-3.5 w-3.5 text-[#2B6249]" />
                    Story Prompt
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
