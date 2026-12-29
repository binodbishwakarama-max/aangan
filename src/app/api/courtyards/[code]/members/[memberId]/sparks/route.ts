import { NextResponse } from "next/server";
import { z } from "zod";
import { getStorage } from "@/lib/store";

const ToggleSparkSchema = z.object({
  sparkId: z.string().min(1),
  discussed: z.boolean(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ code: string; memberId: string }> },
) {
  try {
    const { code, memberId } = await context.params;
    const parsed = ToggleSparkSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid spark update" }, { status: 400 });
    }

    const storage = getStorage();
    const existing = await storage.getCourtyard(code);
    if (!existing) {
      return NextResponse.json({ error: "Courtyard not found" }, { status: 404 });
    }

    const updated = await storage.updateCourtyardAtomic(code, (current) => ({
      ...current,
      members: current.members.map((m) =>
        m.id !== memberId
          ? m
          : {
              ...m,
              callSparks: m.callSparks.map((s) =>
                s.id === parsed.data.sparkId
                  ? { ...s, discussed: parsed.data.discussed }
                  : s,
              ),
            },
      ),
      updatedAt: new Date().toISOString(),
    }));

    const member = updated.members.find((m) => m.id === memberId);
    if (!member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 });
    }
    const spark = member.callSparks.find((s) => s.id === parsed.data.sparkId);
    return NextResponse.json({ spark, member, courtyard: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to toggle spark" },
      { status: 500 },
    );
  }
}
