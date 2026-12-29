import { nanoid } from "nanoid";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  SpeakerGenderSchema,
  SupportedLanguageCodeSchema,
  type FamilyMember,
} from "@/types/domain";
import { getStorage } from "@/lib/store";

const CreateMemberSchema = z.object({
  name: z.string().trim().min(1).max(60),
  relation: z.string().trim().min(1).max(40),
  preferredLanguage: SupportedLanguageCodeSchema,
  speakerGender: SpeakerGenderSchema.default("Female"),
  phoneOrWhatsapp: z.string().trim().max(24).optional(),
});

const UpdateMemberSchema = z
  .object({
    id: z.string().min(1).optional(),
    memberId: z.string().min(1).optional(),
    name: z.string().trim().min(1).max(60).optional(),
    relation: z.string().trim().min(1).max(40).optional(),
    preferredLanguage: SupportedLanguageCodeSchema.optional(),
    speakerGender: SpeakerGenderSchema.optional(),
    phoneOrWhatsapp: z.string().trim().max(24).optional(),
  })
  .refine((d) => Boolean(d.id || d.memberId), {
    message: "id or memberId is required",
  });

function toSlug(name: string, existingSlugs: Set<string>): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 24) || "family";
  if (!existingSlugs.has(base)) return base;
  let n = 2;
  while (existingSlugs.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await context.params;
    const parsed = CreateMemberSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid family member", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const storage = getStorage();
    const existing = await storage.getCourtyard(code);
    if (!existing) {
      return NextResponse.json({ error: "Courtyard not found" }, { status: 404 });
    }

    let createdMember!: FamilyMember;
    const updated = await storage.updateCourtyardAtomic(code, (current) => {
      const slugs = new Set(current.members.map((m) => m.slug));
      const slug = toSlug(parsed.data.name, slugs);
      createdMember = {
        id: `member-${nanoid(6)}`,
        courtyardId: code,
        slug,
        name: parsed.data.name,
        relation: parsed.data.relation,
        preferredLanguage: parsed.data.preferredLanguage,
        speakerGender: parsed.data.speakerGender,
        phoneOrWhatsapp: parsed.data.phoneOrWhatsapp || undefined,
        lastMeaningfulCallAt: new Date(Date.now() - 4 * 86_400_000).toISOString(),
        driftScore: 0.45,
        callSparks: [
          {
            id: `spark-${nanoid(6)}`,
            question: `Ask ${parsed.data.name} about one favorite dish or childhood memory from home this week.`,
            contextNote: "Warm starter spark — refreshes automatically after their first voice note.",
            category: "story",
            discussed: false,
          },
          {
            id: `spark-${nanoid(6)}`,
            question: `Send ${parsed.data.name} their Ghar Link on WhatsApp so they can reply in their own language.`,
            contextNote: "Zero login required — just one tap to listen and speak.",
            category: "everyday_checkin",
            discussed: false,
          },
          {
            id: `spark-${nanoid(6)}`,
            question: `Check in on ${parsed.data.name}'s daily routine and plan your next unhurried weekend call.`,
            contextNote: "Going beyond 'khana khaya?' builds warmth fast.",
            category: "everyday_checkin",
            discussed: false,
          },
        ],
      };
      return {
        ...current,
        members: [...current.members, createdMember],
        updatedAt: new Date().toISOString(),
      };
    });

    return NextResponse.json(
      { member: createdMember, courtyard: updated },
      { status: 201 },
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to add member" },
      { status: 500 },
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await context.params;
    const parsed = UpdateMemberSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid member update", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const storage = getStorage();
    const existing = await storage.getCourtyard(code);
    if (!existing) {
      return NextResponse.json({ error: "Courtyard not found" }, { status: 404 });
    }
    const targetId = parsed.data.id ?? parsed.data.memberId!;
    if (!existing.members.some((m) => m.id === targetId)) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 });
    }

    let updatedMember: FamilyMember | undefined;
    const updated = await storage.updateCourtyardAtomic(code, (current) => ({
      ...current,
      members: current.members.map((m) => {
        if (m.id !== targetId) return m;
        updatedMember = {
          ...m,
          name: parsed.data.name ?? m.name,
          relation: parsed.data.relation ?? m.relation,
          preferredLanguage: parsed.data.preferredLanguage ?? m.preferredLanguage,
          speakerGender: parsed.data.speakerGender ?? m.speakerGender,
          phoneOrWhatsapp:
            parsed.data.phoneOrWhatsapp !== undefined
              ? parsed.data.phoneOrWhatsapp || undefined
              : m.phoneOrWhatsapp,
        };
        return updatedMember;
      }),
      updatedAt: new Date().toISOString(),
    }));

    return NextResponse.json({ member: updatedMember, courtyard: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update member" },
      { status: 500 },
    );
  }
}
