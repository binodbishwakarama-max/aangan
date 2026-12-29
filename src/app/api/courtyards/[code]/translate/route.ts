import { NextResponse } from "next/server";
import { z } from "zod";
import { SupportedLanguageCodeSchema } from "@/types/domain";
import { enforceLiveQuota } from "@/lib/quota/guard";
import { translateText } from "@/lib/sarvam/mayura";
import { getStorage } from "@/lib/store";

const TranslateBodySchema = z.object({
  memoryId: z.string().min(1),
  targetLang: SupportedLanguageCodeSchema,
  outputScript: z
    .enum(["roman", "fully-native", "spoken-form-in-native"])
    .nullable()
    .optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await context.params;
    const parsed = TranslateBodySchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid translate request", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const storage = getStorage();
    const courtyard = await storage.getCourtyard(code);
    if (!courtyard) {
      return NextResponse.json({ error: "Courtyard not found" }, { status: 404 });
    }
    const memory = courtyard.memories.find((m) => m.id === parsed.data.memoryId);
    if (!memory) {
      return NextResponse.json({ error: "Memory not found" }, { status: 404 });
    }

    if (parsed.data.outputScript === "roman" && memory.romanizedText) {
      return NextResponse.json({ text: memory.romanizedText, cached: true });
    }
    if (!parsed.data.outputScript && memory.translations[parsed.data.targetLang]) {
      return NextResponse.json({
        text: memory.translations[parsed.data.targetLang],
        cached: true,
      });
    }

    const quota = await enforceLiveQuota(request, 1, storage);
    if (!quota.allowed) {
      return NextResponse.json(
        {
          error: "Public live translation quota reached for today.",
          code: quota.code,
          fallbackMode: quota.fallbackMode,
        },
        { status: 429 },
      );
    }

    const member = courtyard.members.find((m) => m.id === memory.memberId);
    const res = await translateText({
      input: memory.originalText,
      sourceLang: memory.originalLanguage || "auto",
      targetLang: parsed.data.targetLang,
      mode: "modern-colloquial",
      outputScript: parsed.data.outputScript ?? null,
      speakerGender: member?.speakerGender,
    });

    await storage.updateCourtyardAtomic(code, (current) => ({
      ...current,
      memories: current.memories.map((m) => {
        if (m.id !== memory.id) return m;
        if (parsed.data.outputScript === "roman") {
          return { ...m, romanizedText: res.translatedText };
        }
        return {
          ...m,
          translations: {
            ...m.translations,
            [parsed.data.targetLang]: res.translatedText,
          },
        };
      }),
      updatedAt: new Date().toISOString(),
    }));

    return NextResponse.json({
      text: res.translatedText,
      cached: false,
      telemetry: res.telemetry,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Translation failed" },
      { status: 500 },
    );
  }
}
