import { nanoid } from "nanoid";
import { NextResponse } from "next/server";
import { z } from "zod";
import type { StoryPrompt } from "@/types/domain";
import { enforceLiveQuota } from "@/lib/quota/guard";
import { synthesizeSpeech } from "@/lib/sarvam/bulbul";
import { translateText } from "@/lib/sarvam/mayura";
import { getBlobStorage, getStorage } from "@/lib/store";

const CreatePromptSchema = z.object({
  memberId: z.string().min(1),
  textOriginal: z.string().trim().min(3).max(500),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await context.params;
    const parsed = CreatePromptSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid story prompt", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const storage = getStorage();
    const courtyard = await storage.getCourtyard(code);
    if (!courtyard) {
      return NextResponse.json({ error: "Courtyard not found" }, { status: 404 });
    }
    const member = courtyard.members.find((m) => m.id === parsed.data.memberId);
    if (!member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 });
    }

    const quota = await enforceLiveQuota(request, 1, storage);
    if (!quota.allowed) {
      return NextResponse.json(
        {
          error: "Public live quota reached for today.",
          code: quota.code,
          fallbackMode: quota.fallbackMode,
        },
        { status: 429 },
      );
    }

    let textLocalized = parsed.data.textOriginal;
    const steps = [];
    if (member.preferredLanguage !== "en-IN") {
      const tr = await translateText({
        input: parsed.data.textOriginal,
        sourceLang: "en-IN",
        targetLang: member.preferredLanguage,
        mode: "modern-colloquial",
        outputScript: "spoken-form-in-native",
        speakerGender: member.speakerGender,
      });
      textLocalized = tr.translatedText;
      steps.push(tr.telemetry);
    }

    const tts = await synthesizeSpeech({
      text: textLocalized,
      languageCode: member.preferredLanguage,
      gender: member.speakerGender,
    });
    steps.push(tts.telemetry);

    const blob = getBlobStorage();
    const uploaded = await blob.putMedia(
      `courtyards/${code}/prompts/${member.id}-${Date.now()}.mp3`,
      tts.audioBuffer,
      tts.contentType,
    );

    const prompt: StoryPrompt = {
      id: `prompt-${nanoid(6)}`,
      textOriginal: parsed.data.textOriginal,
      textLocalized,
      audioUrl: uploaded.url,
      createdAt: new Date().toISOString(),
    };

    const updated = await storage.updateCourtyardAtomic(code, (current) => ({
      ...current,
      members: current.members.map((m) =>
        m.id === member.id ? { ...m, activeStoryPrompt: prompt } : m,
      ),
      updatedAt: new Date().toISOString(),
    }));

    return NextResponse.json(
      {
        prompt,
        member: updated.members.find((m) => m.id === member.id),
        courtyard: updated,
        telemetry: steps,
      },
      { status: 200 },
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create prompt" },
      { status: 500 },
    );
  }
}
