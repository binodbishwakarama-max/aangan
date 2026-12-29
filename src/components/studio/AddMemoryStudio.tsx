"use client";

import React, { useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  FileText,
  Loader2,
  Mic,
  Play,
  Plus,
  Sparkles,
  Square,
  X,
  Zap,
} from "lucide-react";
import type {
  ArtifactKind,
  Courtyard,
  FamilyMember,
  HeirloomMemory,
} from "@/types/domain";
import type { PrismResult, QuotaStatus } from "@/types/telemetry";
import { createVoiceRecorder, type VoiceRecorderController } from "@/lib/media/browser-recorder";
import { compressImageToJpeg } from "@/lib/media/image-compress";

interface AddMemoryStudioProps {
  code: string;
  courtyard: Courtyard;
  quota: QuotaStatus;
  activeTab: "voice" | "artifact";
  onTabChange: (tab: "voice" | "artifact") => void;
  onCourtyardUpdated: (courtyard: Courtyard) => void;
  onInspectXRay: (memory: HeirloomMemory) => void;
}

interface LiveRaceState {
  running: boolean;
  transcript?: string;
  languageCode?: string;
  matchedKeyterms?: string[];
  sttMs?: number;
  prism?: PrismResult;
  prismMs?: number;
  completedMemory?: HeirloomMemory;
}

export function AddMemoryStudio({
  code,
  courtyard,
  quota,
  activeTab,
  onTabChange,
  onCourtyardUpdated,
  onInspectXRay,
}: AddMemoryStudioProps) {
  const [selectedMemberId, setSelectedMemberId] = useState(
    courtyard.members[0]?.id ?? "",
  );
  const [artifactKind, setArtifactKind] = useState<ArtifactKind>("auto");
  const [recording, setRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [race, setRace] = useState<LiveRaceState>({ running: false });
  const [scanStage, setScanStage] = useState<string | null>(null);
  const [newTerm, setNewTerm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const recorderRef = useRef<VoiceRecorderController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const memberId =
    courtyard.members.find((m) => m.id === selectedMemberId)?.id ??
    courtyard.members[0]?.id ??
    "";

  const streamVoiceRequest = async (form: FormData) => {
    setError(null);
    setRace({ running: true });
    try {
      const res = await fetch(`/api/courtyards/${code}/memories/voice`, {
        method: "POST",
        body: form,
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || `Request failed (${res.status})`);
      }
      const reader = res.body?.getReader();
      if (!reader) throw new Error("Streaming unavailable");
      const decoder = new TextDecoder();
      let buf = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const ev = JSON.parse(line);
          if (ev.event === "transcript") {
            setRace((prev) => ({
              ...prev,
              transcript: ev.transcript,
              languageCode: ev.languageCode,
              matchedKeyterms: ev.matchedKeyterms,
              sttMs: ev.latencyMs,
            }));
          } else if (ev.event === "prism") {
            setRace((prev) => ({
              ...prev,
              prism: ev.prism,
              prismMs: ev.latencyMs,
            }));
          } else if (ev.event === "complete") {
            setRace((prev) => ({
              ...prev,
              running: false,
              completedMemory: ev.memory,
            }));
            if (ev.courtyard) onCourtyardUpdated(ev.courtyard);
          } else if (ev.event === "error") {
            throw new Error(ev.message);
          }
        }
      }
    } catch (err) {
      setRace({ running: false });
      setError(err instanceof Error ? err.message : "Voice pipeline failed");
    }
  };

  const runVoiceSample = async (sampleId: string, targetMemberId?: string) => {
    const form = new FormData();
    form.append("memberId", targetMemberId ?? memberId);
    form.append("sampleId", sampleId);
    form.append("source", "demo_sample");
    await streamVoiceRequest(form);
  };

  const handleToggleMic = async () => {
    if (recording && recorderRef.current) {
      try {
        const res = await recorderRef.current.stop();
        setRecording(false);
        const form = new FormData();
        form.append("memberId", memberId);
        form.append("source", "parent_ghar");
        form.append("audio", res.wavBlob, "live-voice.wav");
        await streamVoiceRequest(form);
      } catch (err) {
        setRecording(false);
        setError(
          err instanceof Error && err.message === "too_short"
            ? "Recording too short — please speak for at least 1 second."
            : err instanceof Error && err.message === "silent"
              ? "Audio sounded silent — speak closer to your mic."
              : "Could not complete recording.",
        );
      }
      return;
    }

    setError(null);
    const rec = createVoiceRecorder({
      onTick: (sec) => setElapsedSec(sec),
      onAutoStop: (res) => {
        setRecording(false);
        const form = new FormData();
        form.append("memberId", memberId);
        form.append("source", "parent_ghar");
        form.append("audio", res.wavBlob, "live-voice.wav");
        void streamVoiceRequest(form);
      },
      onError: (c) => {
        setRecording(false);
        setError(
          c === "webview_blocked"
            ? "In-app browser blocked the mic. Open this link in Safari or Chrome."
            : `Microphone error (${c}). You can also click a 1-click live sample!`,
        );
      },
    });
    recorderRef.current = rec;
    try {
      await rec.start();
      setRecording(true);
    } catch {
      setRecording(false);
    }
  };

  const pollArtifactUntilDone = async (memoryId: string) => {
    for (let i = 0; i < 32; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      const res = await fetch(
        `/api/courtyards/${code}/memories/${memoryId}/status`,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Status check failed");
      const stage = data.memory?.stage ?? data.memory?.status;
      setScanStage(stage);
      if (data.memory?.status === "ready") {
        const freshRes = await fetch(`/api/courtyards/${code}`);
        if (freshRes.ok) {
          const fresh = await freshRes.json();
          onCourtyardUpdated(fresh.courtyard);
        }
        return;
      }
      if (data.memory?.status === "failed") {
        throw new Error(
          data.memory.errorMessage || "Extraction timed out — please retry.",
        );
      }
    }
    throw new Error("Scan took longer than expected — refresh to check status.");
  };

  const startArtifactScan = async (form: FormData) => {
    setError(null);
    setScanStage("uploading");
    try {
      const res = await fetch(`/api/courtyards/${code}/memories/artifact`, {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not start scan");
      setScanStage("extracting");
      await pollArtifactUntilDone(data.memoryId);
      setScanStage("ready");
      setTimeout(() => setScanStage(null), 3000);
    } catch (err) {
      setScanStage(null);
      setError(err instanceof Error ? err.message : "Scan failed");
    }
  };

  const handleUploadArtifact = async (file: File) => {
    try {
      const compressed = await compressImageToJpeg(file);
      const form = new FormData();
      form.append("memberId", memberId);
      form.append("artifactKind", artifactKind);
      form.append("file", compressed.blob, compressed.filename);
      await startArtifactScan(form);
    } catch (err) {
      setError(err instanceof Error ? err.message : "File compression failed");
    }
  };

  const runArtifactSample = async (sampleId: string, kind: ArtifactKind) => {
    const form = new FormData();
    form.append("memberId", memberId);
    form.append("sampleId", sampleId);
    form.append("artifactKind", kind);
    await startArtifactScan(form);
  };

  const updateDictionary = async (nextTerms: string[]) => {
    try {
      const res = await fetch(`/api/courtyards/${code}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ familyDictionary: nextTerms }),
      });
      if (res.ok) {
        const data = await res.json();
        onCourtyardUpdated(data.courtyard);
      }
    } catch {
      // ignore
    }
  };

  const handleAddTerm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTerm.trim()) return;
    await updateDictionary([...courtyard.familyDictionary, newTerm.trim()]);
    setNewTerm("");
  };

  const maMember = courtyard.members.find((m) => m.slug === "ma");
  const appaMember = courtyard.members.find((m) => m.slug === "appa");

  return (
    <section
      id="live-studio"
      className="courtyard-card rounded-2xl p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E3D4BC] pb-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.16em] text-[#8C5606] uppercase">
            1-Click Live Studio · All 6 Sarvam AI Engines
          </p>
          <h2 className="font-editorial text-2xl font-semibold text-[#1A2238]">
            Capture a Voice Memory or Scan Handwritten Paper Live
          </h2>
        </div>

        <div className="inline-flex rounded-xl border border-[#C8B08A] bg-[#EFE6D4] p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => onTabChange("voice")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
              activeTab === "voice"
                ? "bg-[#B84326] text-[#FFFDF8]"
                : "text-[#464E63] hover:text-[#1A2238]"
            }`}
          >
            <Mic className="h-3.5 w-3.5" /> Voice Memory (saaras:v4)
          </button>
          <button
            type="button"
            onClick={() => onTabChange("artifact")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
              activeTab === "artifact"
                ? "bg-[#B84326] text-[#FFFDF8]"
                : "text-[#464E63] hover:text-[#1A2238]"
            }`}
          >
            <Camera className="h-3.5 w-3.5" /> Scan Recipe / Rx (Sarvam Extract)
          </button>
        </div>
      </div>

      {quota.mode === "cached_showcase" && (
        <div className="mt-4 rounded-xl border border-[#E9CE91] bg-[#FDF4DF] px-4 py-2.5 text-xs text-[#8C5606]">
          <strong>Public live quota reached for today.</strong> Explore our
          pre-seeded heirlooms, Living Ink bounding boxes, cached Bulbul audio,
          and full Sarvam X-Ray below!
        </div>
      )}

      {activeTab === "voice" ? (
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div className="rounded-xl border border-[#E3D4BC] bg-[#EFE6D4]/55 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#1A2238]">
                Record Live (16kHz PCM WAV · max 29.5s)
              </p>
              <select
                value={memberId}
                onChange={(e) => setSelectedMemberId(e.target.value)}
                className="rounded-lg border border-[#C8B08A] bg-[#FBF7EE] px-2.5 py-1 text-xs font-semibold text-[#1A2238]"
              >
                {courtyard.members.map((m: FamilyMember) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.preferredLanguage})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              disabled={race.running}
              onClick={handleToggleMic}
              className={`mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-semibold text-[#FFFDF8] shadow-xs transition ${
                recording
                  ? "bg-[#942F17] animate-pulse"
                  : "bg-[#B84326] hover:bg-[#9E351B]"
              } disabled:opacity-60`}
            >
              {recording ? (
                <>
                  <Square className="h-4 w-4 fill-current" />
                  Stop &amp; Stream to Sarvam ({elapsedSec.toFixed(0)}s / 29s)
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" />
                  Tap to Record Voice Note in Any Indian Language
                </>
              )}
            </button>
          </div>

          <div className="rounded-xl border border-[#E3D4BC] bg-[#FFFDF8] p-4">
            <p className="text-xs font-semibold tracking-wider text-[#8C5606] uppercase">
              Or 1-Click Live Bundled Samples (Real API Run)
            </p>
            <div className="mt-3 space-y-2.5">
              <button
                type="button"
                disabled={race.running}
                onClick={() =>
                  runVoiceSample("voice-ma-recipe-hi", maMember?.id)
                }
                className="flex w-full items-center justify-between rounded-xl border border-[#C8B08A] bg-[#FBF7EE] px-3.5 py-2.5 text-left text-xs font-semibold text-[#1A2238] transition hover:bg-[#FDF4DF] disabled:opacity-60"
              >
                <span className="inline-flex items-center gap-2">
                  <Play className="h-3.5 w-3.5 text-[#B84326]" />
                  Ma&apos;s Native Hindi Voice Sample (22s · CC BY-SA)
                </span>
                <span className="font-telemetry text-[10px] text-[#8C5606]">
                  RUN LIVE →
                </span>
              </button>
              <button
                type="button"
                disabled={race.running}
                onClick={() =>
                  runVoiceSample("voice-appa-story-ta", appaMember?.id)
                }
                className="flex w-full items-center justify-between rounded-xl border border-[#C8B08A] bg-[#FBF7EE] px-3.5 py-2.5 text-left text-xs font-semibold text-[#1A2238] transition hover:bg-[#FDF4DF] disabled:opacity-60"
              >
                <span className="inline-flex items-center gap-2">
                  <Play className="h-3.5 w-3.5 text-[#2B6249]" />
                  Appa&apos;s Native Indian Tamil Sample (22s · CC BY-SA)
                </span>
                <span className="font-telemetry text-[10px] text-[#2B6249]">
                  RUN LIVE →
                </span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div className="rounded-xl border border-[#E3D4BC] bg-[#EFE6D4]/55 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#1A2238]">
                Upload Photo / PDF (auto-compressed JPEG ≤1.2MB)
              </p>
              <div className="flex gap-2">
                <select
                  value={memberId}
                  onChange={(e) => setSelectedMemberId(e.target.value)}
                  className="rounded-lg border border-[#C8B08A] bg-[#FBF7EE] px-2 py-1 text-xs font-semibold text-[#1A2238]"
                >
                  {courtyard.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
                <select
                  value={artifactKind}
                  onChange={(e) =>
                    setArtifactKind(e.target.value as ArtifactKind)
                  }
                  className="rounded-lg border border-[#C8B08A] bg-[#FBF7EE] px-2 py-1 text-xs font-semibold text-[#1A2238]"
                >
                  <option value="auto">Auto Detect</option>
                  <option value="recipe">Handwritten Recipe</option>
                  <option value="prescription">Care / Rx Slip</option>
                  <option value="letter">Old Letter</option>
                </select>
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,application/pdf"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUploadArtifact(f);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              disabled={Boolean(scanStage)}
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1A2238] px-4 py-3.5 text-sm font-semibold text-[#FFFDF8] transition hover:bg-[#2A3554] disabled:opacity-60"
            >
              <Camera className="h-4 w-4" />
              Choose Handwritten Photo or PDF
            </button>
          </div>

          <div className="rounded-xl border border-[#E3D4BC] bg-[#FFFDF8] p-4">
            <p className="text-xs font-semibold tracking-wider text-[#8C5606] uppercase">
              Or 1-Click Live Handwritten Sample Scans
            </p>
            <div className="mt-3 space-y-2.5">
              <button
                type="button"
                disabled={Boolean(scanStage)}
                onClick={() =>
                  runArtifactSample("artifact-recipe-hi", "recipe")
                }
                className="flex w-full items-center justify-between rounded-xl border border-[#C8B08A] bg-[#FBF7EE] px-3.5 py-2.5 text-left text-xs font-semibold text-[#1A2238] transition hover:bg-[#FDF4DF] disabled:opacity-60"
              >
                <span className="inline-flex items-center gap-2">
                  <FileText className="h-3.5 w-3.5 text-[#B84326]" />
                  Scan Ma&apos;s Handwritten Hindi Gajar Halwa Recipe
                </span>
                <span className="font-telemetry text-[10px] text-[#8C5606]">
                  EXTRACT LIVE →
                </span>
              </button>
              <button
                type="button"
                disabled={Boolean(scanStage)}
                onClick={() =>
                  runArtifactSample("artifact-rx-en-hi", "prescription")
                }
                className="flex w-full items-center justify-between rounded-xl border border-[#C8B08A] bg-[#FBF7EE] px-3.5 py-2.5 text-left text-xs font-semibold text-[#1A2238] transition hover:bg-[#EBF3EE] disabled:opacity-60"
              >
                <span className="inline-flex items-center gap-2">
                  <FileText className="h-3.5 w-3.5 text-[#2B6249]" />
                  Scan Fictional Pune Clinic Slip (Zero PII)
                </span>
                <span className="font-telemetry text-[10px] text-[#2B6249]">
                  EXTRACT LIVE →
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live NDJSON System-1 vs System-2 Race Banner */}
      {(race.running || race.transcript || race.prism) && (
        <div className="mt-4 rounded-xl border border-[#323E5E] bg-[#161D30] p-4 text-[#F4EDE0]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-telemetry flex items-center gap-1.5 text-xs font-semibold text-[#E5A93C]">
              <Zap className="h-3.5 w-3.5" />
              LIVE SARVAM STREAM — System-1 (sarvam-prism) vs System-2
              (sarvam-105b)
            </p>
            {race.completedMemory && (
              <button
                type="button"
                onClick={() => onInspectXRay(race.completedMemory!)}
                className="font-telemetry rounded-lg bg-[#E5A93C] px-2.5 py-1 text-[11px] font-bold text-[#161D30]"
              >
                Inspect Full X-Ray →
              </button>
            )}
          </div>

          <div className="mt-3 space-y-2.5 text-xs">
            {race.transcript ? (
              <div className="rounded-lg bg-[#1E2740] p-3">
                <p className="font-telemetry text-[10px] text-[#6FD3A6]">
                  1. saaras:v4 ({race.languageCode} · {race.sttMs}ms)
                </p>
                <p className="mt-1 text-sm text-[#F4EDE0]">{race.transcript}</p>
              </div>
            ) : (
              <p className="font-telemetry flex items-center gap-2 text-[#9AA5BE]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E5A93C]" />
                Transcribing with saaras:v4 + Family Dictionary keyterms...
              </p>
            )}

            {race.prism && (
              <div className="rounded-lg border border-[#6FD3A6]/40 bg-[#1E2740] p-3">
                <p className="font-telemetry text-[11px] font-semibold text-[#6FD3A6]">
                  2. sarvam-prism System-1 Subtext Pulse snapped in{" "}
                  {race.prismMs}ms ⚡ —{" "}
                  {race.running
                    ? "sarvam-105b (System-2) still crafting Call Sparks..."
                    : "sarvam-105b completed!"}
                </p>
                <div className="font-telemetry mt-2 flex flex-wrap gap-2 text-[11px]">
                  <span className="rounded bg-[#161D30] px-2 py-1 text-[#E5A93C]">
                    Theme: {race.prism.category}
                  </span>
                  <span className="rounded bg-[#161D30] px-2 py-1 text-[#F07E5B]">
                    Unspoken Longing:{" "}
                    {Math.round(race.prism.unspokenLonging.score * 100)}%
                  </span>
                  <span className="rounded bg-[#161D30] px-2 py-1 text-[#6FD3A6]">
                    Health Watch:{" "}
                    {Math.round(race.prism.subtleHealthWatch.score * 100)}%
                  </span>
                  <span className="rounded bg-[#161D30] px-2 py-1 text-[#F4EDE0]">
                    Urgency: {race.prism.callUrgency}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4-Step Brass Extract Progress Bar */}
      {scanStage && (
        <div className="mt-4 rounded-xl border border-[#C8B08A] bg-[#FDF4DF] p-4">
          <p className="flex items-center gap-2 text-xs font-semibold text-[#8C5606]">
            {scanStage === "ready" ? (
              <CheckCircle2 className="h-4 w-4 text-[#2B6249]" />
            ) : (
              <Loader2 className="h-4 w-4 animate-spin text-[#B84326]" />
            )}
            Hobby-Safe Async Sarvam Extract Pipeline:{" "}
            <span className="font-telemetry uppercase">{scanStage}</span>
          </p>
          <div className="mt-2.5 grid grid-cols-4 gap-2 text-center text-[11px] font-semibold">
            {[
              { id: "uploading", label: "1. Upload Blob" },
              { id: "extracting", label: "2. Sarvam Extract" },
              { id: "synthesizing", label: "3. Prism + 105B" },
              { id: "ready", label: "4. Living Ink Ready" },
            ].map((st, idx) => {
              const order = [
                "uploading",
                "extracting",
                "parsing_fallback",
                "synthesizing",
                "ready",
              ];
              const curIdx = order.indexOf(scanStage);
              const done = curIdx >= (idx >= 2 ? idx + 1 : idx);
              return (
                <div
                  key={st.id}
                  className={`rounded-lg border px-2 py-1.5 ${
                    done
                      ? "border-[#2B6249] bg-[#EBF3EE] text-[#2B6249]"
                      : "border-[#E3D4BC] bg-[#FBF7EE] text-[#6B655D]"
                  }`}
                >
                  {st.label}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {error && (
        <p className="mt-4 rounded-xl border border-[#E5B2A3] bg-[#FBECE7] px-3.5 py-2.5 text-xs font-medium text-[#9E351B]">
          {error}
        </p>
      )}

      {/* Family Dictionary Bar (saaras:v4 keyterms) */}
      <div className="mt-5 border-t border-[#E3D4BC] pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[#464E63]">
            <Sparkles className="h-3.5 w-3.5 text-[#C98617]" />
            Family Dictionary (<code>saaras:v4 keyterms</code> —{" "}
            {courtyard.familyDictionary.length}/50)
          </p>
          <form onSubmit={handleAddTerm} className="flex items-center gap-1.5">
            <input
              value={newTerm}
              onChange={(e) => setNewTerm(e.target.value)}
              placeholder="Add nickname, dish, medicine..."
              className="rounded-lg border border-[#C8B08A] bg-[#FFFDF8] px-2.5 py-1 text-xs text-[#1A2238] focus:border-[#B84326] focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-[#1A2238] px-2.5 py-1 text-xs font-semibold text-[#FFFDF8] hover:bg-[#2A3554]"
            >
              <Plus className="h-3 w-3" /> Add
            </button>
          </form>
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {courtyard.familyDictionary.map((term) => (
            <span
              key={term}
              className="inline-flex items-center gap-1 rounded-full border border-[#E3D4BC] bg-[#FBF7EE] px-2.5 py-0.5 text-xs text-[#1A2238]"
            >
              {term}
              <button
                type="button"
                aria-label={`Remove ${term}`}
                onClick={() =>
                  updateDictionary(
                    courtyard.familyDictionary.filter((t) => t !== term),
                  )
                }
                className="text-[#6B655D] hover:text-[#B84326]"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
