import { NextResponse } from "next/server";
import { z } from "zod";
import { SupportedLanguageCodeSchema } from "@/types/domain";
import { enforceLiveQuota } from "@/lib/quota/guard";
import { synthesizeSpeech } from "@/lib/sarvam/bulbul";
import { getBlobStorage, getStorage } from "@/lib/store";

const TtsBodySchema = z.object({
  memoryId: z.string().min(1),
  languageCode: SupportedLanguageCodeSchema,
  text: z.string().trim().min(1).max(2500).optional(),
  speaker: z.string().trim().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await context.params;
    const parsed = TtsBodySchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid TTS request", details: parsed.error.flatten() },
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

    const cacheKey = `${code}:${parsed.data.memoryId}:${parsed.data.languageCode}:${parsed.data.speaker ?? "default"}`;
    const cachedUrl =
      (!parsed.data.text && memory.narrationAudioUrls[parsed.data.languageCode]) ||
      (await storage.getTtsCache(cacheKey));

    if (cachedUrl) {
      return NextResponse.json({ audioUrl: cachedUrl, cached: true });
    }

    const quota = await enforceLiveQuota(request, 1, storage);
    if (!quota.allowed) {
      return NextResponse.json(
        {
          error: "Public live audio quota reached for today.",
          code: quota.code,
          fallbackMode: quota.fallbackMode,
        },
        { status: 429 },
      );
    }

    const member = courtyard.members.find((m) => m.id === memory.memberId);
    const textToSpeak =
      parsed.data.text ??
      memory.translations[parsed.data.languageCode] ??
      (parsed.data.languageCode === memory.originalLanguage
        ? memory.originalText
        : memory.narrationScript ?? memory.warmSummary);

    const tts = await synthesizeSpeech({
      text: textToSpeak,
      languageCode: parsed.data.languageCode,
      speaker: parsed.data.speaker,
      gender: member?.speakerGender,
    });

    const blob = getBlobStorage();
    const uploaded = await blob.putMedia(
      `courtyards/${code}/tts/${memory.id}-${parsed.data.languageCode}-${Date.now()}.mp3`,
      tts.audioBuffer,
      tts.contentType,
    );

    await storage.setTtsCache(cacheKey, uploaded.url);
    if (!parsed.data.text) {
      await storage.updateCourtyardAtomic(code, (current) => ({
        ...current,
        memories: current.memories.map((m) =>
          m.id === memory.id
            ? {
                ...m,
                narrationAudioUrls: {
                  ...m.narrationAudioUrls,
                  [parsed.data.languageCode]: uploaded.url,
                },
              }
            : m,
        ),
        updatedAt: new Date().toISOString(),
      }));
    }

    return NextResponse.json({
      audioUrl: uploaded.url,
      cached: false,
      speakerUsed: tts.speakerUsed,
      telemetry: tts.telemetry,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "TTS synthesis failed" },
      { status: 500 },
    );
  }
}
