"use client";

import React, { useRef, useState } from "react";
import { Loader2, Mic, Pause, Play, Sparkles } from "lucide-react";
import type { HeirloomMemory, SupportedLanguageCode } from "@/types/domain";
import { SUPPORTED_LANGUAGES } from "@/lib/i18n/languages";

interface BrassRadioPlayerProps {
  code: string;
  memory: HeirloomMemory;
  memberName: string;
  defaultLanguage: SupportedLanguageCode;
  onMemoryUpdated: (updated: HeirloomMemory) => void;
}

const BARS = [35, 62, 85, 48, 92, 68, 40, 78, 95, 55, 42, 74, 88, 52, 66, 90, 46, 70, 82, 38];

export function BrassRadioPlayer({
  code,
  memory,
  memberName,
  defaultLanguage,
  onMemoryUpdated,
}: BrassRadioPlayerProps) {
  const hasOriginal = Boolean(memory.audioUrl);
  const [track, setTrack] = useState<"original" | "bulbul">(
    hasOriginal ? "original" : "bulbul",
  );
  const [ttsLang, setTtsLang] = useState<SupportedLanguageCode>(defaultLanguage);
  const [playing, setPlaying] = useState(false);
  const [loadingTts, setLoadingTts] = useState(false);
  const [rate, setRate] = useState<0.85 | 1>(1);
  const [error, setError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const activeUrl =
    track === "original"
      ? memory.audioUrl
      : memory.narrationAudioUrls[ttsLang];

  const playUrl = async (url: string) => {
    if (!audioRef.current) return;
    audioRef.current.src = url;
    audioRef.current.playbackRate = rate;
    try {
      await audioRef.current.play();
      setPlaying(true);
    } catch {
      setPlaying(false);
    }
  };

  const handlePlayToggle = async () => {
    setError(null);
    if (playing && audioRef.current) {
      audioRef.current.pause();
      setPlaying(false);
      return;
    }

    if (activeUrl) {
      await playUrl(activeUrl);
      return;
    }

    // On-demand Bulbul v4-flash narration
    setLoadingTts(true);
    try {
      const res = await fetch(`/api/courtyards/${code}/tts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          memoryId: memory.id,
          languageCode: ttsLang,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Audio generation failed");
      onMemoryUpdated({
        ...memory,
        narrationAudioUrls: {
          ...memory.narrationAudioUrls,
          [ttsLang]: data.audioUrl,
        },
      });
      await playUrl(data.audioUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not play audio");
    } finally {
      setLoadingTts(false);
    }
  };

  return (
    <div className="rounded-xl border border-[#C8B08A] bg-[#EFE6D4] px-3.5 py-2.5">
      <audio
        ref={audioRef}
        onEnded={() => setPlaying(false)}
        onPause={() => setPlaying(false)}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={loadingTts}
            onClick={handlePlayToggle}
            aria-label={playing ? "Pause audio" : "Play audio"}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#B84326] text-[#FFFDF8] shadow-xs ring-2 ring-[#C8B08A] transition hover:bg-[#9E351B] disabled:opacity-60"
          >
            {loadingTts ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : playing ? (
              <Pause className="h-4 w-4 fill-current" />
            ) : (
              <Play className="ml-0.5 h-4 w-4 fill-current" />
            )}
          </button>

          <div className="flex items-end gap-0.5 h-6" aria-hidden="true">
            {BARS.map((h, i) => (
              <span
                key={i}
                style={{ height: `${h}%` }}
                className={`w-1 rounded-full transition-colors ${
                  playing
                    ? i % 2 === 0
                      ? "bg-[#B84326]"
                      : "bg-[#C98617]"
                    : "bg-[#A98C5E]/70"
                }`}
              />
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#C8B08A] bg-[#FBF7EE] p-0.5 text-[11px] font-semibold">
            {hasOriginal && (
              <button
                type="button"
                onClick={() => {
                  setTrack("original");
                  setPlaying(false);
                  audioRef.current?.pause();
                }}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 ${
                  track === "original"
                    ? "bg-[#B84326] text-[#FFFDF8]"
                    : "text-[#464E63]"
                }`}
              >
                <Mic className="h-3 w-3" /> {memberName}&apos;s Voice
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setTrack("bulbul");
                setPlaying(false);
                audioRef.current?.pause();
              }}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 ${
                track === "bulbul"
                  ? "bg-[#2B6249] text-[#FFFDF8]"
                  : "text-[#464E63]"
              }`}
            >
              <Sparkles className="h-3 w-3" /> Bulbul v4-flash
            </button>
          </div>

          {track === "bulbul" && (
            <select
              aria-label="Bulbul narration language"
              value={ttsLang}
              onChange={(e) => {
                setTtsLang(e.target.value as SupportedLanguageCode);
                setPlaying(false);
                audioRef.current?.pause();
              }}
              className="font-telemetry rounded-lg border border-[#C8B08A] bg-[#FBF7EE] px-2 py-1 text-[11px] text-[#1A2238]"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.code}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => {
              const next = rate === 1 ? 0.85 : 1;
              setRate(next);
              if (audioRef.current) audioRef.current.playbackRate = next;
            }}
            className="font-telemetry rounded-lg border border-[#C8B08A] bg-[#FBF7EE] px-2 py-1 text-[11px] font-semibold text-[#464E63] hover:text-[#1A2238]"
          >
            {rate}x
          </button>
        </div>
      </div>

      {error && <p className="mt-2 text-xs text-[#9E351B]">{error}</p>}
    </div>
  );
}
