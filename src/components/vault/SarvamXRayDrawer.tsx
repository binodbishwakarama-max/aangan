"use client";

import React from "react";
import { Activity, Cpu, FileSearch, Sparkles, X } from "lucide-react";
import type { HeirloomMemory } from "@/types/domain";

interface SarvamXRayDrawerProps {
  memory: HeirloomMemory | null;
  onClose: () => void;
}

export function SarvamXRayDrawer({ memory, onClose }: SarvamXRayDrawerProps) {
  if (!memory) return null;

  const telemetry = memory.sarvamTelemetry;
  const prism = memory.prismResult;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#161D30]/55 backdrop-blur-xs">
      <aside className="font-telemetry flex h-full w-full max-w-md flex-col border-l border-[#323E5E] bg-[#161D30] text-[#F4EDE0] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#323E5E] px-5 py-4">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#E5A93C]" />
            <div>
              <p className="text-xs font-semibold tracking-wider text-[#E5A93C] uppercase">
                Sarvam Engine X-Ray
              </p>
              <p className="text-[11px] text-[#9AA5BE]">{memory.title}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#9AA5BE] hover:bg-[#1E2740] hover:text-[#F4EDE0]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5 text-xs">
          {/* Pipeline Waterfall */}
          <div className="rounded-xl border border-[#323E5E] bg-[#1E2740] p-4">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#E5A93C] uppercase">
              <Cpu className="h-3.5 w-3.5" /> Pipeline Latency Waterfall
            </p>
            <div className="mt-3 space-y-2.5">
              {(telemetry?.steps ?? []).map((step, i) => {
                const maxMs = Math.max(
                  ...((telemetry?.steps ?? []).map((s) => s.latencyMs) || [100]),
                  100,
                );
                const pct = Math.max(8, Math.round((step.latencyMs / maxMs) * 100));
                return (
                  <div key={`${step.model}-${i}`}>
                    <div className="flex justify-between text-[11px]">
                      <span className="font-semibold text-[#F4EDE0]">
                        {step.model}
                      </span>
                      <span className="text-[#E5A93C]">{step.latencyMs}ms</span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#161D30]">
                      <div
                        style={{ width: `${pct}%` }}
                        className="h-full rounded-full bg-[#6FD3A6]"
                      />
                    </div>
                    <p className="mt-0.5 truncate text-[10px] text-[#9AA5BE]">
                      {step.endpoint}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Sarvam Prism Calibrated Gauges */}
          {prism && (
            <div className="rounded-xl border border-[#323E5E] bg-[#1E2740] p-4">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#6FD3A6] uppercase">
                  <Sparkles className="h-3.5 w-3.5" /> sarvam-prism (/v2/systemone)
                </p>
                <span className="rounded bg-[#161D30] px-1.5 py-0.5 text-[10px] text-[#E5A93C]">
                  {prism.latencyMs}ms ⚡
                </span>
              </div>

              <div className="mt-3 space-y-2">
                {Object.entries(prism.categoryProbabilities).map(([k, p]) => (
                  <div key={k}>
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[#9AA5BE]">{k}</span>
                      <span>{(p * 100).toFixed(0)}%</span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#161D30]">
                      <div
                        style={{ width: `${Math.round(p * 100)}%` }}
                        className="h-full rounded-full bg-[#6FD3A6]"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 border-t border-[#323E5E] pt-3">
                <div className="rounded-lg bg-[#161D30] p-2.5">
                  <p className="text-[10px] text-[#9AA5BE]">unspoken_longing</p>
                  <p className="mt-0.5 text-sm font-bold text-[#F07E5B]">
                    {(prism.unspokenLonging.score * 100).toFixed(0)}%
                  </p>
                </div>
                <div className="rounded-lg bg-[#161D30] p-2.5">
                  <p className="text-[10px] text-[#9AA5BE]">
                    subtle_health_watch
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-[#6FD3A6]">
                    {(prism.subtleHealthWatch.score * 100).toFixed(0)}%
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Saaras Keyterms Spotlight */}
          {telemetry?.matchedKeyterms && telemetry.matchedKeyterms.length > 0 && (
            <div className="rounded-xl border border-[#323E5E] bg-[#1E2740] p-4">
              <p className="text-[11px] font-semibold tracking-wider text-[#E5A93C] uppercase">
                saaras:v4 Matched Keyterms
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {telemetry.matchedKeyterms.map((k) => (
                  <span
                    key={k}
                    className="rounded-md border border-[#E5A93C]/50 bg-[#E5A93C]/15 px-2 py-0.5 text-[11px] text-[#E5A93C]"
                  >
                    {k}
                  </span>
                ))}
              </div>
              {telemetry.detectedLanguage && (
                <p className="mt-2 text-[10px] text-[#9AA5BE]">
                  Detected: {telemetry.detectedLanguage}
                  {telemetry.languageProbability != null
                    ? ` (${Math.round(telemetry.languageProbability * 100)}% conf)`
                    : ""}
                </p>
              )}
            </div>
          )}

          {/* Sarvam Extract Bounding Boxes */}
          {memory.annotations && memory.annotations.length > 0 && (
            <div className="rounded-xl border border-[#323E5E] bg-[#1E2740] p-4">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#6FD3A6] uppercase">
                <FileSearch className="h-3.5 w-3.5" /> Sarvam Extract bbox_norm
              </p>
              {telemetry?.extractJobId && (
                <p className="mt-1 text-[10px] text-[#9AA5BE]">
                  job_id: {telemetry.extractJobId} · mode:{" "}
                  {telemetry.extractMode ?? "extract"}
                </p>
              )}
              <div className="mt-2.5 space-y-1.5">
                {memory.annotations.slice(0, 8).map((a, i) => {
                  const b = a.bboxNorm ?? a.regionNorm;
                  return (
                    <div
                      key={`${a.field}-${i}`}
                      className="rounded bg-[#161D30] px-2.5 py-1.5 text-[10px]"
                    >
                      <div className="flex justify-between">
                        <span className="text-[#E5A93C]">{a.field}</span>
                        <span className="text-[#6FD3A6]">
                          {Math.round(a.confidence * 100)}%
                        </span>
                      </div>
                      {b && (
                        <p className="text-[#9AA5BE]">
                          [{b.map((n) => n.toFixed(2)).join(", ")}]
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
