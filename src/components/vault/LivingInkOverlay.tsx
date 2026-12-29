"use client";

import React, { useState } from "react";
import { Eye, EyeOff, Sparkles, Volume2 } from "lucide-react";
import type { NormalizedAnnotation } from "@/types/domain";

interface LivingInkOverlayProps {
  imageUrl: string;
  title: string;
  annotations?: NormalizedAnnotation[];
  activeFieldKey: string | null;
  onSelectField: (key: string | null) => void;
  onSpeakInk?: (text: string) => void;
}

const BOX_STYLES: Record<
  string,
  { bg: string; border: string; badgeBg: string; label: string }
> = {
  ingredient: {
    bg: "rgba(217, 155, 38, 0.24)",
    border: "#B6740A",
    badgeBg: "#8C5606",
    label: "Ingredient",
  },
  step: {
    bg: "rgba(184, 67, 38, 0.18)",
    border: "#B84326",
    badgeBg: "#9E351B",
    label: "Step",
  },
  tip: {
    bg: "rgba(168, 43, 74, 0.22)",
    border: "#A82B4A",
    badgeBg: "#A82B4A",
    label: "★ Secret Tip",
  },
  med: {
    bg: "rgba(43, 98, 73, 0.22)",
    border: "#21543D",
    badgeBg: "#1D543C",
    label: "Medicine",
  },
  date: {
    bg: "rgba(26, 34, 56, 0.16)",
    border: "#1A2238",
    badgeBg: "#1A2238",
    label: "Follow-up",
  },
  general: {
    bg: "rgba(201, 134, 23, 0.18)",
    border: "#A98C5E",
    badgeBg: "#8C5606",
    label: "Extracted",
  },
};

export function annotationKey(ann: NormalizedAnnotation, idx: number): string {
  return `${ann.field}-${idx}`;
}

export function LivingInkOverlay({
  imageUrl,
  title,
  annotations = [],
  activeFieldKey,
  onSelectField,
  onSpeakInk,
}: LivingInkOverlayProps) {
  const [showBoxes, setShowBoxes] = useState(true);

  const grounded = annotations
    .map((ann, idx) => ({
      ann,
      key: annotationKey(ann, idx),
      box: ann.bboxNorm ?? ann.regionNorm,
    }))
    .filter((item) => Boolean(item.box));

  const activeItem = grounded.find((g) => g.key === activeFieldKey);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#8C5606] uppercase">
          <Sparkles className="h-3.5 w-3.5 text-[#C98617]" />
          Living Ink · Sarvam Extract bbox_norm ({grounded.length})
        </span>
        <button
          type="button"
          onClick={() => setShowBoxes((v) => !v)}
          className="inline-flex items-center gap-1 rounded-lg border border-[#C8B08A] bg-[#FBF7EE] px-2.5 py-1 text-[11px] font-semibold text-[#1A2238] hover:bg-[#EFE6D4]"
        >
          {showBoxes ? (
            <>
              <Eye className="h-3 w-3 text-[#B84326]" /> Ink Boxes: ON
            </>
          ) : (
            <>
              <EyeOff className="h-3 w-3 text-[#6B655D]" /> Ink Boxes: OFF
            </>
          )}
        </button>
      </div>

      <div className="relative overflow-hidden rounded-xl border border-[#C8B08A] bg-[#FBF7EE] p-2 shadow-xs">
        <div className="relative w-full overflow-hidden rounded-lg">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageUrl}
            alt={title}
            className="block h-auto w-full object-contain"
          />

          {showBoxes &&
            grounded.map(({ ann, key, box }) => {
              if (!box) return null;
              const [x1, y1, x2, y2] = box;
              const isSelected = activeFieldKey === key;
              const hasSelection = activeFieldKey !== null;
              const style =
                BOX_STYLES[ann.highlightGroup ?? "general"] ??
                BOX_STYLES.general;

              return (
                <button
                  key={key}
                  type="button"
                  onMouseEnter={() => onSelectField(key)}
                  onMouseLeave={() => onSelectField(null)}
                  onClick={() => onSelectField(isSelected ? null : key)}
                  aria-label={`${ann.label}: ${ann.value}`}
                  style={{
                    left: `${x1 * 100}%`,
                    top: `${y1 * 100}%`,
                    width: `${Math.max(2, (x2 - x1) * 100)}%`,
                    height: `${Math.max(2, (y2 - y1) * 100)}%`,
                    backgroundColor: style.bg,
                    borderColor: style.border,
                    opacity: !hasSelection ? 0.85 : isSelected ? 1 : 0.25,
                    boxShadow: isSelected
                      ? "0 0 0 3px rgba(201,134,23,0.32)"
                      : undefined,
                  }}
                  className="absolute rounded-[4px] border-[1.5px] transition-all duration-150"
                >
                  {isSelected && (
                    <span
                      style={{ backgroundColor: style.badgeBg }}
                      className="font-telemetry pointer-events-none absolute -top-6 left-0 z-10 whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-semibold text-[#FFFDF8] shadow"
                    >
                      {style.label} · {Math.round(ann.confidence * 100)}%
                    </span>
                  )}
                </button>
              );
            })}
        </div>
      </div>

      {activeItem && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E9CE91] bg-[#FDF4DF] px-3 py-2 text-xs text-[#1A2238]">
          <div>
            <span className="font-semibold text-[#8C5606]">
              {activeItem.ann.label}:
            </span>{" "}
            <span>{activeItem.ann.value}</span>{" "}
            <span className="font-telemetry text-[10px] text-[#6B655D]">
              ({Math.round(activeItem.ann.confidence * 100)}% conf)
            </span>
          </div>
          {onSpeakInk && (
            <button
              type="button"
              onClick={() => onSpeakInk(activeItem.ann.value)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#B84326] px-2.5 py-1 text-[11px] font-semibold text-[#FFFDF8] hover:bg-[#9E351B]"
            >
              <Volume2 className="h-3 w-3" />
              Hear Ink Read Aloud
            </button>
          )}
        </div>
      )}
    </div>
  );
}
