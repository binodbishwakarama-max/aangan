import { NextResponse } from "next/server";
import { getStorage } from "@/lib/store";
import { createSeedCourtyard } from "@/lib/store/seed";

export async function POST(
  _request: Request,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await context.params;
    const storage = getStorage();
    const fresh = createSeedCourtyard(code);
    await storage.saveCourtyard(fresh);
    return NextResponse.json({ courtyard: fresh });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Reset failed" },
      { status: 500 },
    );
  }
}
