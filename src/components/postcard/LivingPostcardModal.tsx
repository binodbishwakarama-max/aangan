"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { toPng } from "html-to-image";
import {
  Download,
  ExternalLink,
  Loader2,
  MessageCircle,
  Printer,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import type { HeirloomMemory, LivingPostcard } from "@/types/domain";
import { SUPPORTED_LANGUAGES } from "@/lib/i18n/languages";

interface LivingPostcardModalProps {
  code: string;
  memory: HeirloomMemory;
  onClose: () => void;
}

export function LivingPostcardModal({
  code,
  memory,
  onClose,
}: LivingPostcardModalProps) {
  const [postcard, setPostcard] = useState<LivingPostcard | null>(null);
  const [publicUrl, setPublicUrl] = useState<string>("");
  const [qrSvg, setQrSvg] = useState<string>("");
  const [scriptMode, setScriptMode] = useState<"native" | "romanized" | "english">("native");
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    const mint = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/courtyards/${code}/memories/${memory.id}/postcard`,
          { method: "POST" },
        );
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Could not create Living Postcard");
        }
        if (!active) return;
        const pc: LivingPostcard = data.postcard;
        setPostcard(pc);
        const fullUrl =
          typeof window !== "undefined"
            ? `${window.location.origin}/p/${pc.token}`
            : `/p/${pc.token}`;
        setPublicUrl(fullUrl);
        const svg = await QRCode.toString(fullUrl, {
          type: "svg",
          margin: 1,
          color: { dark: "#1A2238", light: "#FBF7EE" },
        });
        if (active) setQrSvg(svg);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Could not generate postcard",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void mint();
    return () => {
      active = false;
    };
  }, [code, memory.id]);

  const handleDownloadPng = async () => {
    if (!cardRef.current || !postcard) return;
    setDownloading(true);
    try {
      const dataUrl = await toPng(cardRef.current, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: "#FBF7EE",
      });
      const a = document.createElement("a");
      a.download = `aangan-postcard-${postcard.token}.png`;
      a.href = dataUrl;
      a.click();
    } catch {
      setError("PNG export failed — you can use Print A5 instead.");
    } finally {
      setDownloading(false);
    }
  };

  const langMeta = SUPPORTED_LANGUAGES.find(
    (l) => l.code === (postcard?.languageCode ?? memory.originalLanguage),
  );

  const activeQuote = postcard
    ? scriptMode === "native"
      ? postcard.quoteNative
      : scriptMode === "romanized"
        ? postcard.quoteRomanized || postcard.quoteEnglish
        : postcard.quoteEnglish
    : "";

  const waShareUrl = postcard
    ? `https://wa.me/?text=${encodeURIComponent(
        `Hear ${postcard.memberName}'s Living Heirloom Postcard — "${postcard.title}": ${publicUrl}`,
      )}`
    : "#";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#161D30]/60 p-4 backdrop-blur-xs">
      <div className="courtyard-card w-full max-w-2xl rounded-2xl p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2 print:hidden">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.16em] text-[#8C5606] uppercase">
              Living Heirloom Postcard · स्मृति पत्र
            </p>
            <h3 className="font-editorial text-xl font-semibold text-[#1A2238]">
              Printable A5 Card with Scannable Voice QR
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#6B655D] hover:bg-[#EFE6D4]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {loading && (
          <div className="flex flex-col items-center justify-center py-14 text-sm text-[#464E63]">
            <Loader2 className="h-6 w-6 animate-spin text-[#B84326]" />
            <p className="mt-3">Minting heirloom postcard &amp; QR link...</p>
          </div>
        )}

        {error && !loading && (
          <div className="mt-4 rounded-xl border border-[#E5B2A3] bg-[#FBECE7] p-4 text-sm text-[#9E351B]">
            {error}
          </div>
        )}

        {postcard && !loading && (
          <>
            {/* Toggle Script on Postcard */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
              <div className="inline-flex rounded-xl border border-[#C8B08A] bg-[#EFE6D4] p-0.5 text-xs font-semibold">
                {(["native", "romanized", "english"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setScriptMode(mode)}
                    className={`rounded-lg px-2.5 py-1 capitalize transition ${
                      scriptMode === mode
                        ? "bg-[#B84326] text-[#FFFDF8]"
                        : "text-[#464E63] hover:text-[#1A2238]"
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
              <Link
                href={`/p/${postcard.token}`}
                target="_blank"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#B84326] hover:underline"
              >
                Open Public Player <ExternalLink className="h-3 w-3" />
              </Link>
            </div>

            {/* Printable Dak Postcard Surface */}
            <div
              ref={cardRef}
              className="mt-4 rounded-2xl border-2 border-[#C8B08A] bg-[#FBF7EE] p-5 shadow-inner sm:p-6"
            >
              <div className="flex items-start justify-between gap-3 border-b border-dashed border-[#C8B08A] pb-3">
                <div>
                  <p className="font-editorial text-xs font-semibold tracking-[0.14em] text-[#8C5606] uppercase">
                    {postcard.courtyardName} · Living Heirloom
                  </p>
                  <h4 className="font-editorial mt-0.5 text-2xl font-semibold text-[#1A2238]">
                    {postcard.title}
                  </h4>
                  {postcard.titleNative &&
                    postcard.titleNative !== postcard.title && (
                      <p
                        data-script={langMeta?.isIndic ? "indic" : undefined}
                        className="text-sm text-[#6B655D]"
                      >
                        {postcard.titleNative}
                      </p>
                    )}
                </div>
                <span className="dak-stamp shrink-0 rounded-md px-2.5 py-1 text-center text-[11px] font-semibold text-[#1A2238]">
                  {postcard.memberName}
                  <br />
                  <span className="text-[10px] font-normal text-[#6B655D]">
                    {langMeta?.shortBadge ?? postcard.languageCode}
                  </span>
                </span>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-12">
                {postcard.artifactImageUrl && (
                  <div className="sm:col-span-5">
                    <img
                      src={postcard.artifactImageUrl}
                      alt={postcard.title}
                      className="h-44 w-full rounded-xl border border-[#C8B08A] object-cover"
                    />
                  </div>
                )}

                <div
                  className={`flex flex-col justify-between space-y-3 ${
                    postcard.artifactImageUrl ? "sm:col-span-7" : "sm:col-span-12"
                  }`}
                >
                  <blockquote
                    data-script={
                      scriptMode === "native" && langMeta?.isIndic
                        ? "indic"
                        : undefined
                    }
                    className="rounded-xl border border-[#E3D4BC] bg-[#FFFDF8] p-3.5 text-sm leading-relaxed text-[#1A2238]"
                  >
                    &ldquo;{activeQuote}&rdquo;
                  </blockquote>

                  {postcard.secretTip && (
                    <div className="rounded-xl border border-dashed border-[#A82B4A]/50 bg-[#FBECE7]/60 px-3 py-2 text-xs text-[#1A2238]">
                      <span className="font-semibold text-[#A82B4A]">
                        ★ Secret Tip:{" "}
                      </span>
                      {postcard.secretTip}
                    </div>
                  )}
                </div>
              </div>

              {/* Footer with Scannable QR + Call Spark */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-dashed border-[#C8B08A] pt-4">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="flex items-center gap-1 text-[11px] font-semibold tracking-wider text-[#8C5606] uppercase">
                    <Sparkles className="h-3 w-3 text-[#C98617]" />
                    Next Call Spark
                  </p>
                  <p className="text-xs font-medium text-[#1A2238]">
                    {postcard.callSpark}
                  </p>
                  <p className="flex items-center gap-1 text-[11px] text-[#6B655D]">
                    <Volume2 className="h-3 w-3 text-[#B84326]" />
                    Scan QR to hear{" "}
                    {postcard.audioSource === "original"
                      ? `${postcard.memberName}'s voice`
                      : "Bulbul regional narration"}
                  </p>
                </div>

                {qrSvg && (
                  <div
                    className="h-24 w-24 shrink-0 rounded-xl border border-[#C8B08A] bg-[#FFFDF8] p-1.5 [&>svg]:h-full [&>svg]:w-full"
                    dangerouslySetInnerHTML={{ __html: qrSvg }}
                  />
                )}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-3 print:hidden">
              <button
                type="button"
                disabled={downloading}
                onClick={handleDownloadPng}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#B84326] px-4 py-2.5 text-xs font-semibold text-[#FFFDF8] transition hover:bg-[#9E351B] disabled:opacity-60"
              >
                <Download className="h-4 w-4" />
                {downloading ? "Saving PNG..." : "Download PNG"}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#C8B08A] bg-[#EFE6D4] px-4 py-2.5 text-xs font-semibold text-[#1A2238] transition hover:bg-[#E8DCC4]"
              >
                <Printer className="h-4 w-4 text-[#8C5606]" />
                Print A5 Card
              </button>
              <a
                href={waShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2B6249] px-4 py-2.5 text-xs font-semibold text-[#FFFDF8] transition hover:bg-[#1D543C]"
              >
                <MessageCircle className="h-4 w-4" />
                Share on WhatsApp
              </a>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
