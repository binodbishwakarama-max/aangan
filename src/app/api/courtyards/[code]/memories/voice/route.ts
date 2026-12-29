import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { validateAudioFile } from "@/lib/media/magic-bytes";
import { enforceLiveQuota } from "@/lib/quota/guard";
import {
  PipelineError,
  runVoicePipeline,
  type VoiceStreamEvent,
} from "@/lib/sarvam/pipelines";

const SAMPLE_AUDIO_MAP: Record<string, { file: string; mime: string }> = {
  "voice-ma-recipe-hi": { file: "voice-ma-recipe-hi.wav", mime: "audio/wav" },
  "voice-appa-story-ta": { file: "voice-appa-story-ta.wav", mime: "audio/wav" },
};

const TextDebriefSchema = z.object({
  memberId: z.string().min(1),
  textNote: z.string().trim().min(2).max(1500),
  source: z.enum(["parent_ghar", "kid_debrief", "demo_sample"]).default("kid_debrief"),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> },
) {
  const { code } = await context.params;
  const quota = await enforceLiveQuota(request, 1);
  if (!quota.allowed) {
    return NextResponse.json(
      {
        error:
          quota.code === "PUBLIC_QUOTA_EXCEEDED"
            ? "Today's public live Sarvam AI quota is full — explore our pre-seeded heirlooms & X-Ray below."
            : "Too many live requests this hour — please try again shortly.",
        code: quota.code,
        fallbackMode: quota.fallbackMode,
        resetsAtUtc: quota.resetsAtUtc,
        quota: quota.status,
      },
      { status: 429 },
    );
  }

  let memberId = "";
  let source: "parent_ghar" | "kid_debrief" | "demo_sample" = "parent_ghar";
  let audioBuffer: Buffer | undefined;
  let filename = "voice.wav";
  let mimeType = "audio/wav";
  let textNote: string | undefined;

  const contentType = request.headers.get("content-type") ?? "";
  try {
    if (contentType.includes("application/json")) {
      const parsed = TextDebriefSchema.safeParse(await request.json());
      if (!parsed.success) {
        return NextResponse.json(
          { error: "Invalid voice debrief payload", details: parsed.error.flatten() },
          { status: 400 },
        );
      }
      memberId = parsed.data.memberId;
      textNote = parsed.data.textNote;
      source = parsed.data.source;
    } else {
      const form = await request.formData();
      memberId = String(form.get("memberId") ?? "").trim();
      const rawSource = String(form.get("source") ?? "parent_ghar");
      if (
        rawSource === "parent_ghar" ||
        rawSource === "kid_debrief" ||
        rawSource === "demo_sample"
      ) {
        source = rawSource;
      }
      const sampleId = String(form.get("sampleId") ?? "").trim();
      const file = form.get("audio");

      if (!memberId) {
        return NextResponse.json({ error: "memberId is required" }, { status: 400 });
      }

      if (sampleId && SAMPLE_AUDIO_MAP[sampleId]) {
        const entry = SAMPLE_AUDIO_MAP[sampleId];
        const samplePath = path.join(process.cwd(), "public", "samples", entry.file);
        audioBuffer = await fs.readFile(samplePath);
        filename = entry.file;
        mimeType = entry.mime;
        source = "demo_sample";
      } else if (file instanceof File) {
        audioBuffer = Buffer.from(await file.arrayBuffer());
        filename = file.name || "voice.wav";
        const check = validateAudioFile(audioBuffer, file.type || undefined);
        if (!check.ok) {
          return NextResponse.json(
            { error: check.message, code: check.code },
            { status: 400 },
          );
        }
        mimeType = check.mimeType;
      } else {
        return NextResponse.json(
          { error: "Provide an audio file or valid sampleId" },
          { status: 400 },
        );
      }
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid request payload" },
      { status: 400 },
    );
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (ev: VoiceStreamEvent) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(ev)}\n`));
      };
      try {
        await runVoicePipeline({
          courtyardCode: code,
          memberId,
          audioBuffer,
          filename,
          mimeType,
          textNote,
          source,
          onEvent: emit,
        });
      } catch (err) {
        const message =
          err instanceof PipelineError || err instanceof Error
            ? err.message
            : "Voice processing failed";
        emit({ event: "error", message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
