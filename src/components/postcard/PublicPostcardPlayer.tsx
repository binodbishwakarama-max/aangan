"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Pause, Play, Sparkles, Volume2 } from "lucide-react";
import type { LivingPostcard } from "@/types/domain";
import { SUPPORTED_LANGUAGES } from "@/lib/i18n/languages";
import { ensureIndicFontLoaded } from "@/lib/i18n/font-loader";

interface PublicPostcardPlayerProps {
  postcard: LivingPostcard;
}

export function PublicPostcardPlayer({ postcard }: PublicPostcardPlayerProps) {
  const [scriptMode, setScriptMode] = useState<"native" | "romanized" | "english">("native");
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    ensureIndicFontLoaded(postcard.languageCode);
  }, [postcard.languageCode]);

  const langMeta = SUPPORTED_LANGUAGES.find(
    (l) => l.code === postcard.languageCode,
  );

  const activeQuote =
    scriptMode === "native"
      ? postcard.quoteNative
      : scriptMode === "romanized"
        ? postcard.quoteRomanized || postcard.quoteEnglish
        : postcard.quoteEnglish;

  const handleToggleAudio = async () => {
    const audio = audioRef.current;
    if (!audio || !postcard.audioUrl) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      try {
        await audio.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    }
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-between px-4 py-8">
      <div>
        <header className="text-center">
          <p className="text-xs font-semibold tracking-[0.18em] text-[#8C5606] uppercase">
            Aangan · आँगन · Living Heirloom Postcard
          </p>
          <p className="mt-1 text-xs text-[#6B655D]">
            From {postcard.courtyardName}
          </p>
        </header>

        <article className="courtyard-card mt-5 rounded-3xl border-2 border-[#C8B08A] p-6">
          <div className="flex items-start justify-between gap-3 border-b border-dashed border-[#C8B08A] pb-4">
            <div>
              <h1 className="font-editorial text-2xl font-semibold text-[#1A2238]">
                {postcard.title}
              </h1>
              {postcard.titleNative &&
                postcard.titleNative !== postcard.title && (
                  <p
                    data-script={langMeta?.isIndic ? "indic" : undefined}
                    className="mt-0.5 text-sm text-[#6B655D]"
                  >
                    {postcard.titleNative}
                  </p>
                )}
            </div>
            <span className="dak-stamp shrink-0 rounded-md px-2.5 py-1 text-center text-xs font-semibold text-[#1A2238]">
              {postcard.memberName}
              <br />
              <span className="text-[10px] font-normal text-[#6B655D]">
                {postcard.memberRelation}
              </span>
            </span>
          </div>

          {postcard.artifactImageUrl && (
            <div className="mt-4 overflow-hidden rounded-2xl border border-[#C8B08A]">
              <img
                src={postcard.artifactImageUrl}
                alt={postcard.title}
                className="max-h-72 w-full object-cover"
              />
            </div>
          )}

          {/* Giant Heirloom Audio Button */}
          {postcard.audioUrl && (
            <div className="mt-5">
              <audio
                ref={audioRef}
                src={postcard.audioUrl}
                onEnded={() => setPlaying(false)}
                className="hidden"
              />
              <button
                type="button"
                onClick={handleToggleAudio}
                className="flex w-full items-center justify-center gap-3 rounded-2xl bg-[#B84326] px-5 py-4 text-base font-semibold text-[#FFFDF8] shadow-md transition hover:bg-[#9E351B]"
              >
                {playing ? (
                  <>
                    <Pause className="h-5 w-5 fill-current" />
                    Pause {postcard.memberName}&apos;s Voice
                  </>
                ) : (
                  <>
                    <Play className="h-5 w-5 fill-current" />
                    Play{" "}
                    {postcard.audioSource === "original"
                      ? `${postcard.memberName}'s Original Voice`
                      : "Regional Voice Narration"}
                  </>
                )}
              </button>
              <p className="mt-1.5 flex items-center justify-center gap-1 text-[11px] text-[#6B655D]">
                <Volume2 className="h-3 w-3 text-[#C98617]" />
                Powered by Sarvam AI ({langMeta?.englishName ?? postcard.languageCode})
              </p>
            </div>
          )}

          {/* 3-Script Reader */}
          <div className="mt-5 space-y-2.5">
            <div className="inline-flex rounded-xl border border-[#C8B08A] bg-[#EFE6D4] p-0.5 text-xs font-semibold">
              {(["native", "romanized", "english"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setScriptMode(mode)}
                  className={`rounded-lg px-3 py-1 capitalize transition ${
                    scriptMode === mode
                      ? "bg-[#1A2238] text-[#FFFDF8]"
                      : "text-[#464E63] hover:text-[#1A2238]"
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
            <blockquote
              data-script={
                scriptMode === "native" && langMeta?.isIndic
                  ? "indic"
                  : undefined
              }
              className="rounded-2xl border border-[#E3D4BC] bg-[#FFFDF8] p-4 text-base leading-relaxed text-[#1A2238]"
            >
              &ldquo;{activeQuote}&rdquo;
            </blockquote>
          </div>

          {postcard.secretTip && (
            <div className="mt-4 rounded-xl border border-dashed border-[#A82B4A]/60 bg-[#FBECE7]/60 p-3.5 text-xs text-[#1A2238]">
              <p className="font-semibold text-[#A82B4A]">★ Secret Family Tip</p>
              <p className="mt-1">{postcard.secretTip}</p>
            </div>
          )}

          <div className="mt-4 rounded-xl border border-[#E9CE91] bg-[#FDF4DF] p-3.5">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#8C5606] uppercase">
              <Sparkles className="h-3.5 w-3.5 text-[#C98617]" />
              Call Spark
            </p>
            <p className="mt-1 text-sm font-medium text-[#1A2238]">
              {postcard.callSpark}
            </p>
          </div>
        </article>
      </div>

      <footer className="mt-8 text-center">
        <Link
          href="/"
          className="inline-flex items-center justify-center rounded-xl bg-[#1A2238] px-5 py-3 text-sm font-semibold text-[#FFFDF8] transition hover:bg-[#2A3554]"
        >
          Start Your Own Family Courtyard →
        </Link>
        <p className="mt-2 text-[11px] text-[#6B655D]">
          Aangan · Built for the Sarvam AI Year-End Hackathon
        </p>
      </footer>
    </main>
  );
}
