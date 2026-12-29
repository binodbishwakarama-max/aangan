import { NextResponse } from "next/server";
import { advanceArtifactJob, PipelineError } from "@/lib/sarvam/pipelines";

export async function GET(
  _request: Request,
  context: { params: Promise<{ code: string; id: string }> },
) {
  try {
    const { code, id } = await context.params;
    const result = await advanceArtifactJob({
      courtyardCode: code,
      memoryId: id,
    });
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof PipelineError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status },
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to poll artifact status" },
      { status: 500 },
    );
  }
}
