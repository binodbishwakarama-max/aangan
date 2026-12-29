"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { Check, Copy, ExternalLink, MessageCircle, X } from "lucide-react";
import type { FamilyMember } from "@/types/domain";
import { SUPPORTED_LANGUAGES } from "@/lib/i18n/languages";

interface GharLinkQrModalProps {
  code: string;
  ownerName: string;
  member: FamilyMember;
  onClose: () => void;
}

export function GharLinkQrModal({
  code,
  ownerName,
  member,
  onClose,
}: GharLinkQrModalProps) {
  const [qrSvg, setQrSvg] = useState<string>("");
  const [copied, setCopied] = useState(false);

  const relativePath = `/c/${code}/ghar/${member.slug}`;
  const fullUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}${relativePath}`
      : relativePath;

  useEffect(() => {
    void QRCode.toString(fullUrl, {
      type: "svg",
      margin: 1,
      color: { dark: "#1A2238", light: "#FBF7EE" },
    }).then(setQrSvg);
  }, [fullUrl]);

  const lang = SUPPORTED_LANGUAGES.find(
    (l) => l.code === member.preferredLanguage,
  );
  const waText = encodeURIComponent(
    `Namaste ${member.name}! Tap this link to hear ${ownerName}'s question & send a voice note or recipe photo in ${lang?.englishName ?? "your language"} (no login needed): ${fullUrl}`,
  );
  const cleanDigits = member.phoneOrWhatsapp?.replace(/[^\d]/g, "");
  const waUrl = cleanDigits
    ? `https://wa.me/${cleanDigits}?text=${waText}`
    : `https://wa.me/?text=${waText}`;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(fullUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A2238]/45 p-4 backdrop-blur-xs">
      <div className="courtyard-card w-full max-w-md rounded-2xl p-6">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#8C5606] uppercase">
              Zero-Login Parent Link
            </p>
            <h3 className="font-editorial text-2xl font-semibold text-[#1A2238]">
              {member.name}&apos;s Ghar Link ({lang?.nativeName})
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

        <p className="mt-2 text-xs text-[#464E63]">
          Scan on any phone to open {member.name}&apos;s 100% localized{" "}
          <strong>{lang?.englishName}</strong> screen (giant Listen, Speak &amp;
          Snap Photo buttons — zero login, zero app install).
        </p>

        <div className="mt-4 flex justify-center rounded-2xl border border-[#C8B08A] bg-[#FBF7EE] p-4">
          {qrSvg ? (
            <div
              className="h-44 w-44"
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
          ) : (
            <div className="flex h-44 w-44 items-center justify-center text-xs text-[#6B655D]">
              Generating QR...
            </div>
          )}
        </div>

        <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#E3D4BC] bg-[#EFE6D4] px-3 py-2">
          <code className="font-telemetry flex-1 truncate text-xs text-[#1A2238]">
            {fullUrl}
          </code>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded-lg bg-[#FBF7EE] px-2.5 py-1 text-xs font-semibold text-[#1A2238] hover:bg-[#E8DCC4]"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#2B6249]" /> Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" /> Copy
              </>
            )}
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2B6249] px-4 py-2.5 text-sm font-semibold text-[#FFFDF8] hover:bg-[#1D543C]"
          >
            <MessageCircle className="h-4 w-4" />
            WhatsApp Link
          </a>
          <Link
            href={relativePath}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#B84326] px-4 py-2.5 text-sm font-semibold text-[#FFFDF8] hover:bg-[#9E351B]"
          >
            <ExternalLink className="h-4 w-4" />
            Open Now
          </Link>
        </div>
      </div>
    </div>
  );
}
