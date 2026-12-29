"use client";

import React, { useRef, useState } from "react";
import {
  CheckCircle2,
  Circle,
  HeartPulse,
  MessageCircle,
  Mic,
  PhoneCall,
  Send,
  Square,
  X,
} from "lucide-react";
import type { Courtyard, FamilyMember, HeirloomMemory } from "@/types/domain";
import { createVoiceRecorder, type VoiceRecorderController } from "@/lib/media/browser-recorder";
import { WarmthRingAvatar } from "./WarmthRingAvatar";

interface CallCompanionDrawerProps {
  code: string;
  member: FamilyMember;
  memories: HeirloomMemory[];
  onClose: () => void;
  onCourtyardUpdated: (courtyard: Courtyard) => void;
}

export function CallCompanionDrawer({
  code,
  member,
  memories,
  onClose,
  onCourtyardUpdated,
}: CallCompanionDrawerProps) {
  const [textNote, setTextNote] = useState("");
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const recorderRef = useRef<VoiceRecorderController | null>(null);

  const memberCareNotes = memories.filter(
    (m) =>
      m.memberId === member.id &&
      (m.prismResult?.category === "health_care" ||
        m.structuredData?.kind === "prescription"),
  );

  const cleanPhone = member.phoneOrWhatsapp?.replace(/[^\d+]/g, "");
  const waDigits = member.phoneOrWhatsapp?.replace(/[^\d]/g, "");

  const toggleSpark = async (sparkId: string, discussed: boolean) => {
    try {
      const res = await fetch(
        `/api/courtyards/${code}/members/${member.id}/sparks`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sparkId, discussed }),
        },
      );
      if (res.ok) {
        const data = await res.json();
        onCourtyardUpdated(data.courtyard);
      }
    } catch {
      // Non-blocking toggle
    }
  };

  const consumeNdjsonStream = async (res: Response) => {
    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson.error || "Debrief failed");
    }
    const reader = res.body?.getReader();
    if (!reader) return;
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
          setStatusMsg("Saaras v4 transcribed — scoring warmth with Sarvam Prism...");
        } else if (ev.event === "prism") {
          setStatusMsg(`Sarvam Prism scored in ${ev.latencyMs}ms — refreshing Call Sparks...`);
        } else if (ev.event === "complete" && ev.courtyard) {
          onCourtyardUpdated(ev.courtyard);
          setStatusMsg("Call logged! Warmth ring refreshed & 3 new sparks ready.");
        } else if (ev.event === "error") {
          throw new Error(ev.message);
        }
      }
    }
  };

  const submitVoiceDebrief = async (wavBlob: Blob) => {
    setSubmitting(true);
    setError(null);
    setStatusMsg("Sending 30s debrief to Saaras v4...");
    try {
      const form = new FormData();
      form.append("memberId", member.id);
      form.append("source", "kid_debrief");
      form.append("audio", wavBlob, "debrief.wav");
      const res = await fetch(`/api/courtyards/${code}/memories/voice`, {
        method: "POST",
        body: form,
      });
      await consumeNdjsonStream(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Voice debrief failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleRecord = async () => {
    if (recording && recorderRef.current) {
      try {
        const result = await recorderRef.current.stop();
        setRecording(false);
        await submitVoiceDebrief(result.wavBlob);
      } catch (err) {
        setRecording(false);
        setError(
          err instanceof Error && err.message === "too_short"
            ? "Recording too short — speak for at least 1 second."
            : err instanceof Error && err.message === "silent"
              ? "Didn't catch your voice — speak a bit closer."
              : "Could not finish recording.",
        );
      }
      return;
    }

    setError(null);
    setStatusMsg(null);
    const rec = createVoiceRecorder({
      onTick: (sec) => setElapsed(sec),
      onAutoStop: (res) => {
        setRecording(false);
        void submitVoiceDebrief(res.wavBlob);
      },
      onError: (code) => {
        setRecording(false);
        setError(`Microphone issue (${code}). Use the quick text note below.`);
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

  const handleTextDebrief = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!textNote.trim()) return;
    setSubmitting(true);
    setError(null);
    setStatusMsg("Logging call recap via Sarvam Prism + Sarvam-105B...");
    try {
      const res = await fetch(`/api/courtyards/${code}/memories/voice`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          memberId: member.id,
          textNote: textNote.trim(),
          source: "kid_debrief",
        }),
      });
      await consumeNdjsonStream(res);
      setTextNote("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save note");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#1A2238]/40 backdrop-blur-xs">
      <aside className="flex h-full w-full max-w-lg flex-col border-l border-[#C8B08A] bg-[#FBF7EE] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E3D4BC] px-6 py-4">
          <div className="flex items-center gap-3">
            <WarmthRingAvatar
              name={member.name}
              driftScore={member.driftScore}
              size={44}
            />
            <div>
              <h3 className="font-editorial text-xl font-semibold text-[#1A2238]">
                Calling {member.name}
              </h3>
              <p className="text-xs text-[#6B655D]">
                {member.relation} · Real human call companion
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#6B655D] hover:bg-[#EFE6D4]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#8C5606] uppercase">
              Beyond &ldquo;Khana Khaya?&rdquo; — Tap to Check Off
            </p>
            <div className="mt-2.5 space-y-2.5">
              {member.callSparks.map((spark) => (
                <button
                  key={spark.id}
                  type="button"
                  onClick={() => toggleSpark(spark.id, !spark.discussed)}
                  className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                    spark.discussed
                      ? "border-[#B7D3C2] bg-[#EBF3EE]/70 text-[#6B655D]"
                      : "border-[#E3D4BC] bg-[#FFFDF8] text-[#1A2238] hover:border-[#C98617]"
                  }`}
                >
                  {spark.discussed ? (
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#2B6249]" />
                  ) : (
                    <Circle className="mt-0.5 h-5 w-5 shrink-0 text-[#C8B08A]" />
                  )}
                  <div>
                    <p
                      className={`text-sm font-medium ${spark.discussed ? "line-through" : ""}`}
                    >
                      {spark.question}
                    </p>
                    <p className="mt-1 text-xs text-[#6B655D]">
                      {spark.contextNote}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {memberCareNotes.length > 0 && (
            <div className="rounded-xl border border-[#B7D3C2] bg-[#EBF3EE] p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-[#2B6249]">
                <HeartPulse className="h-4 w-4" />
                Care Reminder (Friendly family check-in, not medical advice)
              </p>
              <p className="mt-1 text-xs text-[#1A2238]">
                {memberCareNotes[0].warmSummary}
              </p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <a
              href={cleanPhone ? `tel:${cleanPhone}` : "#"}
              onClick={(e) => {
                if (!cleanPhone) {
                  e.preventDefault();
                  setStatusMsg(
                    `Tip: Add ${member.name}'s number via Edit to dial directly from here.`,
                  );
                }
              }}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#B84326] px-4 py-3 text-sm font-semibold text-[#FFFDF8] hover:bg-[#9E351B]"
            >
              <PhoneCall className="h-4 w-4" />
              Call Phone
            </a>
            <a
              href={
                waDigits
                  ? `https://wa.me/${waDigits}`
                  : "https://wa.me/"
              }
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2B6249] px-4 py-3 text-sm font-semibold text-[#FFFDF8] hover:bg-[#1D543C]"
            >
              <MessageCircle className="h-4 w-4" />
              WhatsApp Call
            </a>
          </div>

          <div className="border-t border-[#E3D4BC] pt-5">
            <p className="text-xs font-semibold tracking-wider text-[#1A2238] uppercase">
              Just Hung Up? 30-Second Voice Debrief
            </p>
            <p className="mt-1 text-xs text-[#464E63]">
              Speak in Hinglish or English — Aangan resets {member.name}&apos;s
              warmth ring to Today and crafts 3 fresh Call Sparks for next week.
            </p>

            <button
              type="button"
              disabled={submitting}
              onClick={handleToggleRecord}
              className={`mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-[#FFFDF8] transition ${
                recording
                  ? "bg-[#942F17] animate-pulse"
                  : "bg-[#1A2238] hover:bg-[#2A3554]"
              } disabled:opacity-60`}
            >
              {recording ? (
                <>
                  <Square className="h-4 w-4 fill-current" />
                  Stop &amp; Save Debrief ({elapsed.toFixed(0)}s / 29s)
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" />
                  Tap for 30s Post-Call Debrief (saaras:v4)
                </>
              )}
            </button>

            <form onSubmit={handleTextDebrief} className="mt-3 flex gap-2">
              <input
                value={textNote}
                onChange={(e) => setTextNote(e.target.value)}
                placeholder="Or type a quick 1-line call note..."
                className="flex-1 rounded-xl border border-[#C8B08A] bg-[#FFFDF8] px-3 py-2 text-sm text-[#1A2238] focus:border-[#B84326] focus:outline-none"
              />
              <button
                type="submit"
                disabled={submitting || !textNote.trim()}
                className="inline-flex items-center gap-1 rounded-xl bg-[#C98617] px-3.5 py-2 text-sm font-semibold text-[#FFFDF8] hover:bg-[#8C5606] disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>

            {statusMsg && (
              <p className="mt-3 rounded-lg border border-[#B7D3C2] bg-[#EBF3EE] px-3 py-2 text-xs font-medium text-[#2B6249]">
                {statusMsg}
              </p>
            )}
            {error && (
              <p className="mt-3 rounded-lg border border-[#E5B2A3] bg-[#FBECE7] px-3 py-2 text-xs font-medium text-[#9E351B]">
                {error}
              </p>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
