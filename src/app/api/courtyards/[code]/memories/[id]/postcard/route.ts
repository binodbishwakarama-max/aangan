import { nanoid } from "nanoid";
import { NextResponse } from "next/server";
import { LivingPostcardSchema, type LivingPostcard } from "@/types/domain";
import { getStorage } from "@/lib/store";

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string; id: string }> },
) {
  try {
    const { code, id } = await context.params;
    const storage = getStorage();
    const courtyard = await storage.getCourtyard(code);
    if (!courtyard) {
      return NextResponse.json({ error: "Courtyard not found" }, { status: 404 });
    }

    const memory = courtyard.memories.find((m) => m.id === id);
    if (!memory) {
      return NextResponse.json({ error: "Memory not found" }, { status: 404 });
    }

    // Privacy Guardrail: Health / prescription memories are strictly private
    if (
      memory.prismResult?.category === "health_care" ||
      memory.structuredData?.kind === "prescription"
    ) {
      return NextResponse.json(
        {
          error:
            "Care & prescription notes stay private inside your family courtyard.",
          code: "HEALTH_CARD_PRIVATE",
        },
        { status: 403 },
      );
    }

    const member = courtyard.members.find((m) => m.id === memory.memberId);
    const token = nanoid(10);

    const secretTip =
      memory.structuredData?.kind === "recipe"
        ? memory.structuredData.secretTip
        : undefined;
    const secretTipBox = memory.annotations?.find(
      (a) => a.highlightGroup === "tip" || a.field === "secret_tip",
    );
    const audioUrl =
      memory.audioUrl ??
      memory.narrationAudioUrls[member?.preferredLanguage ?? "hi-IN"] ??
      Object.values(memory.narrationAudioUrls)[0];

    const postcard: LivingPostcard = LivingPostcardSchema.parse({
      token,
      createdAt: new Date().toISOString(),
      memberName: member?.name ?? "Family",
      memberRelation: member?.relation ?? "Loved One",
      languageCode: member?.preferredLanguage ?? "hi-IN",
      title: memory.title,
      titleNative: memory.titleNative,
      quoteNative: memory.originalText.slice(0, 320),
      quoteRomanized: memory.romanizedText?.slice(0, 320),
      quoteEnglish: (
        memory.translations["en-IN"] ??
        memory.warmSummary ??
        memory.originalText
      ).slice(0, 320),
      secretTip,
      callSpark:
        member?.callSparks[0]?.question ??
        `Ask ${member?.name ?? "them"} about the story behind "${memory.title}".`,
      artifactImageUrl: memory.artifactImageUrl,
      secretTipBboxNorm: secretTipBox?.bboxNorm ?? secretTipBox?.regionNorm,
      audioUrl,
      audioSource: memory.audioUrl ? "original" : "bulbul",
      courtyardName: courtyard.name,
    });

    await storage.savePostcard(postcard);

    const origin = new URL(request.url).origin;
    return NextResponse.json(
      {
        token,
        publicUrl: `${origin}/p/${token}`,
        postcard,
      },
      { status: 201 },
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create postcard" },
      { status: 500 },
    );
  }
}
