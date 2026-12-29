"use client";

import React, { useState } from "react";
import { X } from "lucide-react";
import type {
  Courtyard,
  FamilyMember,
  SpeakerGender,
  SupportedLanguageCode,
} from "@/types/domain";
import { SUPPORTED_LANGUAGES } from "@/lib/i18n/languages";

interface MemberModalProps {
  code: string;
  mode: "add" | "edit" | "owner";
  member?: FamilyMember;
  courtyard: Courtyard;
  onClose: () => void;
  onSaved: (courtyard: Courtyard) => void;
}

export function MemberModal({
  code,
  mode,
  member,
  courtyard,
  onClose,
  onSaved,
}: MemberModalProps) {
  const [name, setName] = useState(
    mode === "owner" ? courtyard.name : member?.name ?? "",
  );
  const [relation, setRelation] = useState(
    mode === "owner" ? courtyard.ownerName : member?.relation ?? "Mother",
  );
  const [preferredLanguage, setPreferredLanguage] =
    useState<SupportedLanguageCode>(member?.preferredLanguage ?? "hi-IN");
  const [speakerGender, setSpeakerGender] = useState<SpeakerGender>(
    member?.speakerGender ?? "Female",
  );
  const [phone, setPhone] = useState(
    mode === "owner"
      ? courtyard.ownerPhone ?? ""
      : member?.phoneOrWhatsapp ?? "",
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (mode === "owner") {
        const res = await fetch(`/api/courtyards/${code}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            ownerName: relation.trim(),
            ownerPhone: phone.trim(),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not update courtyard");
        onSaved(data.courtyard);
        onClose();
        return;
      }

      const res = await fetch(`/api/courtyards/${code}/members`, {
        method: mode === "add" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(mode === "edit" && member ? { id: member.id } : {}),
          name: name.trim(),
          relation: relation.trim(),
          preferredLanguage,
          speakerGender,
          phoneOrWhatsapp: phone.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save member");
      onSaved(data.courtyard);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A2238]/45 p-4 backdrop-blur-xs">
      <div className="courtyard-card w-full max-w-md rounded-2xl p-6">
        <div className="flex items-center justify-between">
          <h3 className="font-editorial text-xl font-semibold text-[#1A2238]">
            {mode === "owner"
              ? "Courtyard & Owner Settings"
              : mode === "add"
                ? "Add Family Member"
                : `Edit ${member?.name}`}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#6B655D] hover:bg-[#EFE6D4]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#464E63]">
              {mode === "owner" ? "Courtyard Name" : "Name (e.g. Ma, Nani, Dada)"}
            </label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#C8B08A] bg-[#FFFDF8] px-3 py-2 text-sm text-[#1A2238] focus:border-[#B84326] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#464E63]">
              {mode === "owner" ? "Your Name (shown to parents)" : "Relation"}
            </label>
            <input
              required
              value={relation}
              onChange={(e) => setRelation(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#C8B08A] bg-[#FFFDF8] px-3 py-2 text-sm text-[#1A2238] focus:border-[#B84326] focus:outline-none"
            />
          </div>

          {mode !== "owner" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#464E63]">
                  Mother Tongue (11 langs)
                </label>
                <select
                  value={preferredLanguage}
                  onChange={(e) =>
                    setPreferredLanguage(e.target.value as SupportedLanguageCode)
                  }
                  className="mt-1 w-full rounded-xl border border-[#C8B08A] bg-[#FFFDF8] px-3 py-2 text-sm text-[#1A2238] focus:border-[#B84326] focus:outline-none"
                >
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.englishName} ({l.nativeName})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#464E63]">
                  Voice / Grammar Gender
                </label>
                <select
                  value={speakerGender}
                  onChange={(e) =>
                    setSpeakerGender(e.target.value as SpeakerGender)
                  }
                  className="mt-1 w-full rounded-xl border border-[#C8B08A] bg-[#FFFDF8] px-3 py-2 text-sm text-[#1A2238] focus:border-[#B84326] focus:outline-none"
                >
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                </select>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#464E63]">
              {mode === "owner"
                ? "Your Phone / WhatsApp (for parent's Call Now button)"
                : "Phone / WhatsApp (optional, e.g. +9198...)"}
            </label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98..."
              className="mt-1 w-full rounded-xl border border-[#C8B08A] bg-[#FFFDF8] px-3 py-2 text-sm text-[#1A2238] focus:border-[#B84326] focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-lg bg-[#FBECE7] px-3 py-2 text-xs text-[#9E351B]">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#C8B08A] px-4 py-2 text-sm font-medium text-[#464E63] hover:bg-[#EFE6D4]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#B84326] px-4 py-2 text-sm font-semibold text-[#FFFDF8] hover:bg-[#9E351B] disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
