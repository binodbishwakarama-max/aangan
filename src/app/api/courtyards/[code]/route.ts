import { NextResponse } from "next/server";
import { z } from "zod";
import { getQuotaStatus } from "@/lib/quota/guard";
import { sanitizeKeyterms } from "@/lib/sarvam/saaras";
import { getStorage } from "@/lib/store";

const PatchCourtyardSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  ownerName: z.string().trim().min(1).max(60).optional(),
  ownerPhone: z.string().trim().max(24).optional(),
  familyDictionary: z.array(z.string()).optional(),
});

export async function GET(
  request: Request,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await context.params;
    const storage = getStorage();
    const courtyard = await storage.getCourtyard(code);
    if (!courtyard) {
      return NextResponse.json(
        { error: "Courtyard not found", code: "NOT_FOUND" },
        { status: 404 },
      );
    }
    const quota = await getQuotaStatus(request, storage);
    return NextResponse.json({ courtyard, quota });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal error" },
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
    const raw = await request.json();
    const parsed = PatchCourtyardSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid courtyard update", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const storage = getStorage();
    const existing = await storage.getCourtyard(code);
    if (!existing) {
      return NextResponse.json(
        { error: "Courtyard not found", code: "NOT_FOUND" },
        { status: 404 },
      );
    }

    const updated = await storage.updateCourtyardAtomic(code, (current) => ({
      ...current,
      name: parsed.data.name ?? current.name,
      ownerName: parsed.data.ownerName ?? current.ownerName,
      ownerPhone:
        parsed.data.ownerPhone !== undefined
          ? parsed.data.ownerPhone || undefined
          : current.ownerPhone,
      familyDictionary:
        parsed.data.familyDictionary !== undefined
          ? sanitizeKeyterms(parsed.data.familyDictionary)
          : current.familyDictionary,
      updatedAt: new Date().toISOString(),
    }));

    return NextResponse.json({ courtyard: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal error" },
      { status: 500 },
    );
  }
}
