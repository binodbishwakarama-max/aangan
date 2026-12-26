import { NextResponse } from "next/server";
import {
  LocalBlobAdapter,
  LocalBlobPathError,
} from "@/lib/store/local-blob-adapter";

interface RouteContext {
  params: Promise<{ path: string[] }>;
}

export async function GET(
  _request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  if (process.env.VERCEL === "1") {
    return new NextResponse("Not Found", { status: 404 });
  }

  const { path: segments } = await context.params;
  if (!Array.isArray(segments) || segments.length === 0) {
    return new NextResponse("Not Found", { status: 404 });
  }

  for (const segment of segments) {
    if (
      !segment ||
      segment === "." ||
      segment === ".." ||
      segment.includes("..") ||
      segment.includes("\\") ||
      segment.includes("\0")
    ) {
      return new NextResponse("Invalid path", { status: 400 });
    }
  }

  const relativePath = segments.join("/");
  if (relativePath.endsWith(".meta.json")) {
    return new NextResponse("Not Found", { status: 404 });
  }
  const adapter = new LocalBlobAdapter();

  try {
    const { buffer, contentType } = await adapter.getMediaBytes(relativePath);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Accept-Ranges": "bytes",
        "Content-Length": String(buffer.byteLength),
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (error) {
    if (error instanceof LocalBlobPathError) {
      return new NextResponse("Invalid path", { status: 400 });
    }
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") {
      return new NextResponse("Not Found", { status: 404 });
    }
    throw error;
  }
}
