"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Camera,
  CheckCircle2,
  Loader2,
  Mic,
  PhoneCall,
  Square,
  Volume2,
  X,
} from "lucide-react";
import type { FamilyMember } from "@/types/domain";
import { getGharStrings } from "@/lib/i18n/ghar-strings";
import { SUPPORTED_LANGUAGES } from "@/lib/i18n/languages";
import { ensureIndicFontLoaded } from "@/lib/i18n/font-loader";
import {
  createVoiceRecorder,
  type VoiceRecorderController,
} from "@/lib/media/browser-recorder";
import { compressImageToJpeg } from "@/lib/media/image-compress";

interface GharShellProps {
  code: string;
  courtyardName: string;
  ownerName: string;
  ownerPhone?: string;
  member: FamilyMember;
}

export function GharShell({
  code,
  courtyardName,
  ownerName,
  ownerPhone,
  member,
}: GharShellProps) {
  const copy = getGharStrings(member.preferredLanguage);
  const langMeta = SUPPORTED_LANGUAGES.find(
    (l) => l.code === member.preferredLanguage,
  );
  const isIndic = Boolean(langMeta?.isIndic);

  const [playingPrompt, setPlayingPrompt] = useState(false);
  const [loadingPromptAudio, setLoadingPromptAudio] = useState(false);
  const [promptAudioUrl, setPromptAudioUrl] = useState<string | undefined>(
    member.activeStoryPrompt?.audioUrl,
  );
  const [recording, setRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recorderRef = useRef<VoiceRecorderController | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    ensureIndicFontLoaded(member.preferredLanguage);
  }, [member.preferredLanguage]);

  const promptText =
    member.activeStoryPrompt?.textLocalized ??
    member.activeStoryPrompt?.textOriginal ??
    `${copy.greeting} ${member.name}!`;

  const handleListenPrompt = async () => {
    setError(null);
    if (playingPrompt && audioRef.current) {
      audioRef.current.pause();
      setPlayingPrompt(false);
      return;
    }

    let url = promptAudioUrl;
    if (!url) {
      setLoadingPromptAudio(true);
      try {
        const res = await fetch(`/api/courtyards/${code}/tts`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            languageCode: member.preferredLanguage,
            text: promptText,
          }),
        });
        const data = await res.json();
        if (res.ok && data.audioUrl) {
          url = data.audioUrl;
          setPromptAudioUrl(url);
        }
      } catch {
        setError("Audio is temporarily unavailable.");
      } finally {
        setLoadingPromptAudio(false);
      }
    }

    if (url && audioRef.current) {
      audioRef.current.src = url;
      try {
        await audioRef.current.play();
        setPlayingPrompt(true);
      } catch {
        setPlayingPrompt(false);
      }
    }
  };

  const sendVoiceBlob = async (wavBlob: Blob) => {
    setSubmitting(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("memberId", member.id);
      form.append("source", "parent_ghar");
      form.append("audio", wavBlob, "ghar-voice.wav");
      const res = await fetch(`/api/courtyards/${code}/memories/voice`, {
        method: "POST",
        body: form,
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || "Could not send voice note");
      }
      // Consume NDJSON stream so server finishes saving
      const reader = res.body?.getReader();
      if (reader) {
        while (true) {
          const { done } = await reader.read();
          if (done) break;
        }
      }
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send voice note");
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartSpeak = async () => {
    setError(null);
    const rec = createVoiceRecorder({
      onTick: (s) => setElapsedSec(s),
      onAutoStop: (res) => {
        setRecording(false);
        void sendVoiceBlob(res.wavBlob);
      },
      onError: (c) => {
        setRecording(false);
        setError(
          c === "webview_blocked"
            ? "Please open this link in Chrome or Safari to use the microphone."
            : "Microphone permission is needed to record.",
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

  const handleStopAndSend = async () => {
    if (!recorderRef.current) return;
    try {
      const res = await recorderRef.current.stop();
      setRecording(false);
      await sendVoiceBlob(res.wavBlob);
    } catch (err) {
      setRecording(false);
      setError(
        err instanceof Error && err.message === "too_short"
          ? "Please speak for at least 1 second."
          : "Could not save recording — please try again.",
      );
    }
  };

  const handleCancelRecording = () => {
    recorderRef.current?.cancel();
    setRecording(false);
    setElapsedSec(0);
  };

  const handlePhotoSelected = async (file: File) => {
    setSubmitting(true);
    setError(null);
    try {
      const compressed = await compressImageToJpeg(file);
      const form = new FormData();
      form.append("memberId", member.id);
      form.append("artifactKind", "auto");
      form.append("file", compressed.blob, compressed.filename);
      const res = await fetch(`/api/courtyards/${code}/memories/artifact`, {
        method: "POST",
        body: form,
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || "Could not send photo");
      }
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Photo upload failed");
    } finally {
      setSubmitting(false);
    }
  };

  const cleanOwnerPhone = ownerPhone?.replace(/[^+\d]/g, "");

  return (
    <main
      data-script={isIndic ? "indic" : undefined}
      className="mx-auto flex min-h-screen max-w-[430px] flex-col bg-[#F6F0E4] px-4 pb-8 text-[#1A2238]"
    >
      {/* Minimal 56px Header */}
      <header className="flex h-14 items-center justify-between border-b border-[#E3D4BC]">
        <div className="flex items-center gap-2">
          <span className="font-editorial text-lg font-bold text-[#1A2238]">
            Aangan
          </span>
          <span className="text-xs text-[#6B655D]">· {courtyardName}</span>
        </div>
        <Link
          href={`/c/${code}`}
          className="rounded-lg border border-[#C8B08A] bg-[#FBF7EE] px-2.5 py-1 text-xs font-semibold text-[#1A2238]"
        >
          {langMeta?.shortBadge ?? member.preferredLanguage}
        </Link>
      </header>

      <audio
        ref={audioRef}
        onEnded={() => setPlayingPrompt(false)}
        className="hidden"
      />

      {sent ? (
        <section className="my-auto flex flex-col items-center py-10 text-center">
          <CheckCircle2 className="h-16 w-16 text-[#1D543C]" />
          <h1 className="mt-4 text-3xl font-bold text-[#1A2238]">
            {copy.sentTitle}
          </h1>
          <p className="mt-2 text-lg text-[#464E63]">
            {copy.greeting} {member.name} — {ownerName} will see this right away.
          </p>

          <div className="mt-8 w-full space-y-4">
            {cleanOwnerPhone && (
              <a
                href={`tel:${cleanOwnerPhone}`}
                className="flex min-h-[68px] w-full items-center justify-center gap-3 rounded-2xl bg-[#1D543C] px-6 text-xl font-bold text-[#FFFDF8] shadow-md"
              >
                <PhoneCall className="h-6 w-6" />
                {copy.callNow} ({ownerName})
              </a>
            )}
            <button
              type="button"
              onClick={() => {
                setSent(false);
                setError(null);
              }}
              className="flex min-h-[64px] w-full items-center justify-center rounded-2xl border-2 border-[#1A2238] bg-[#FFFDF8] px-6 text-xl font-bold text-[#1A2238]"
            >
              {copy.sendAnother}
            </button>
          </div>
        </section>
      ) : (
        <div className="mt-5 flex flex-1 flex-col gap-5">
          {/* Greeting */}
          <div>
            <h1 className="text-2xl font-bold text-[#1A2238]">
              {copy.greeting}, {member.name}
            </h1>
          </div>

          {/* Sunlit Sunday Prompt Card */}
          <section className="rounded-3xl border-2 border-[#C8B08A] bg-[#FFFDF8] p-5 shadow-xs">
            <p className="text-sm font-bold tracking-wide text-[#8C5606] uppercase">
              {copy.promptLabel} · {ownerName}
            </p>
            <p className="mt-2.5 text-xl leading-relaxed font-semibold text-[#1A2238]">
              {promptText}
            </p>
            <button
              type="button"
              disabled={loadingPromptAudio}
              onClick={handleListenPrompt}
              className="mt-4 flex min-h-[64px] w-full items-center justify-center gap-3 rounded-2xl bg-[#1D543C] px-5 text-xl font-bold text-[#FFFDF8] shadow-sm active:scale-[0.99] disabled:opacity-60"
            >
              {loadingPromptAudio ? (
                <Loader2 className="h-6 w-6 animate-spin" />
              ) : playingPrompt ? (
                <Square className="h-6 w-6 fill-current" />
              ) : (
                <Volume2 className="h-6 w-6" />
              )}
              {playingPrompt ? copy.stop : copy.listen}
            </button>
          </section>

          {/* 84px Giant Deep Terracotta Tap-to-Speak Button */}
          <button
            type="button"
            disabled={submitting}
            onClick={handleStartSpeak}
            className="flex min-h-[84px] w-full flex-col items-center justify-center rounded-3xl bg-[#942F17] px-6 py-4 text-[#FFFDF8] shadow-lg active:scale-[0.99] disabled:opacity-60"
          >
            <span className="flex items-center gap-3 text-2xl font-bold">
              <Mic className="h-7 w-7" />
              {submitting ? copy.sending : copy.speakBtn}
            </span>
            <span className="mt-1 text-sm font-medium text-[#FBF7EE]/90">
              {copy.speakSub}
            </span>
          </button>

          {/* 76px Deep Indigo Snap-a-Photo Button */}
          <input
            ref={photoInputRef}
            type="file"
            accept="image/jpeg,image/png"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handlePhotoSelected(f);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            disabled={submitting}
            onClick={() => photoInputRef.current?.click()}
            className="flex min-h-[76px] w-full flex-col items-center justify-center rounded-3xl bg-[#1A2238] px-6 py-3.5 text-[#FFFDF8] shadow-md active:scale-[0.99] disabled:opacity-60"
          >
            <span className="flex items-center gap-3 text-xl font-bold">
              <Camera className="h-6 w-6" />
              {copy.photoBtn}
            </span>
            <span className="mt-0.5 text-sm font-medium text-[#E3D4BC]">
              {copy.photoSub}
            </span>
          </button>

          {error && (
            <p className="rounded-2xl border-2 border-[#942F17] bg-[#FBECE7] p-4 text-base font-semibold text-[#942F17]">
              {error}
            </p>
          )}
        </div>
      )}

      {/* Fullscreen Recording Overlay */}
      {recording && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-[#161D30] px-6 py-12 text-[#FFFDF8]">
          <div className="text-center">
            <p className="text-lg font-semibold text-[#E5A93C]">
              {copy.listening}
            </p>
            <p className="font-telemetry mt-3 text-5xl font-bold">
              {Math.max(0, Math.ceil(29.5 - elapsedSec))}s
            </p>
          </div>

          <div className="flex h-28 w-28 items-center justify-center rounded-full bg-[#942F17] animate-pulse shadow-2xl">
            <Mic className="h-12 w-12 text-[#FFFDF8]" />
          </div>

          <div className="w-full max-w-sm space-y-4">
            <button
              type="button"
              onClick={handleStopAndSend}
              className="flex min-h-[76px] w-full items-center justify-center gap-3 rounded-3xl bg-[#1D543C] px-6 text-2xl font-bold text-[#FFFDF8]"
            >
              <Square className="h-6 w-6 fill-current" />
              {copy.stopAndSend}
            </button>
            <button
              type="button"
              onClick={handleCancelRecording}
              className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl border border-[#323E5E] text-lg font-semibold text-[#9AA5BE]"
            >
              <X className="h-5 w-5" />
              {copy.cancel}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
