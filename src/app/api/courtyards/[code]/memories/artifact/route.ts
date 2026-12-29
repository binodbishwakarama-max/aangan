import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { ArtifactKindSchema, type ArtifactKind } from "@/types/domain";
import { validateArtifactFile } from "@/lib/media/magic-bytes";
import { enforceLiveQuota } from "@/lib/quota/guard";
import { PipelineError, startArtifactJob } from "@/lib/sarvam/pipelines";

const SAMPLE_ARTIFACT_MAP: Record<
  string,
  { file: string; kind: ArtifactKind }
> = {
  "artifact-recipe-hi": { file: "artifact-recipe-hi.jpg", kind: "recipe" },
  "artifact-rx-en-hi": { file: "artifact-rx-en-hi.jpg", kind: "prescription" },
};

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await context.params;
    const quota = await enforceLiveQuota(request, 2);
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

    const form = await request.formData();
    const memberId = String(form.get("memberId") ?? "").trim();
    if (!memberId) {
      return NextResponse.json({ error: "memberId is required" }, { status: 400 });
    }

    const sampleId = String(form.get("sampleId") ?? "").trim();
    const rawKind = String(form.get("artifactKind") ?? "auto");
    let artifactKind: ArtifactKind = ArtifactKindSchema.safeParse(rawKind).success
      ? (rawKind as ArtifactKind)
      : "auto";

    let fileBuffer: Buffer;
    let filename: string;

    if (sampleId && SAMPLE_ARTIFACT_MAP[sampleId]) {
      const sample = SAMPLE_ARTIFACT_MAP[sampleId];
      const fullPath = path.join(process.cwd(), "public", "samples", sample.file);
      fileBuffer = await fs.readFile(fullPath);
      filename = sample.file;
      if (artifactKind === "auto") artifactKind = sample.kind;
    } else {
      const file = form.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "Provide a file or valid sampleId" },
          { status: 400 },
        );
      }
      fileBuffer = Buffer.from(await file.arrayBuffer());
      filename = file.name || "artifact.jpg";
    }

    const validated = validateArtifactFile(fileBuffer, filename);
    if (!validated.ok) {
      return NextResponse.json(
        { error: validated.message, code: validated.code },
        { status: 400 },
      );
    }

    const started = await startArtifactJob({
      courtyardCode: code,
      memberId,
      fileBuffer,
      filename,
      mimeType: validated.mimeType,
      artifactKind,
    });

    return NextResponse.json(started, { status: 202 });
  } catch (err) {
    if (err instanceof PipelineError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status },
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to start artifact scan" },
      { status: 500 },
    );
  }
}
