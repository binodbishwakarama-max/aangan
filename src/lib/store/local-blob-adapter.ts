import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { BlobAdapter } from "@/lib/store/types";

export const LOCAL_BLOB_URL_PREFIX = "/api/local-blob/";

export class LocalBlobPathError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LocalBlobPathError";
  }
}

const EXT_CONTENT_TYPES: Record<string, string> = {
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".webm": "audio/webm",
  ".m4a": "audio/mp4",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".pdf": "application/pdf",
  ".json": "application/json",
};

export function guessContentType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  return EXT_CONTENT_TYPES[ext] ?? "application/octet-stream";
}

export function resolveSafeBlobPath(
  baseDir: string,
  rawPath: string,
): { absolutePath: string; normalizedRelative: string } {
  if (!rawPath || typeof rawPath !== "string") {
    throw new LocalBlobPathError("Blob path must be a non-empty string.");
  }
  if (rawPath.includes("\0") || rawPath.includes("\\")) {
    throw new LocalBlobPathError("Invalid characters in blob path.");
  }

  let candidate = rawPath.trim();
  if (candidate.startsWith(LOCAL_BLOB_URL_PREFIX)) {
    candidate = candidate.slice(LOCAL_BLOB_URL_PREFIX.length);
  }

  if (candidate.startsWith("/") || path.isAbsolute(candidate)) {
    throw new LocalBlobPathError("Absolute paths are not permitted in local blob storage.");
  }

  const segments = candidate.split("/").filter((seg) => seg.length > 0);
  if (segments.length === 0) {
    throw new LocalBlobPathError("Blob path resolved to empty segments.");
  }

  for (const seg of segments) {
    if (seg === "." || seg === ".." || seg.includes("..")) {
      throw new LocalBlobPathError("Path traversal segment rejected.");
    }
  }

  const normalizedRelative = segments.join("/");
  const resolvedBase = path.resolve(baseDir);
  const absolutePath = path.resolve(resolvedBase, normalizedRelative);

  if (
    absolutePath !== resolvedBase &&
    !absolutePath.startsWith(`${resolvedBase}${path.sep}`)
  ) {
    throw new LocalBlobPathError("Resolved blob path escapes base directory.");
  }

  return { absolutePath, normalizedRelative };
}

export class LocalBlobAdapter implements BlobAdapter {
  private readonly baseDir: string;

  constructor(baseDir?: string) {
    const resolved =
      baseDir ??
      process.env.AANGAN_LOCAL_BLOB_DIR ??
      path.join(process.cwd(), ".data", "blobs");
    this.baseDir = path.resolve(/*turbopackIgnore: true*/ resolved);
  }

  async putMedia(
    pathname: string,
    data: Buffer | Uint8Array,
    contentType: string,
  ): Promise<{ url: string; pathname: string }> {
    const { absolutePath, normalizedRelative } = resolveSafeBlobPath(
      this.baseDir,
      pathname,
    );

    const dir = path.dirname(absolutePath);
    await fs.mkdir(dir, { recursive: true });

    const tmpPath = `${absolutePath}.${process.pid}.${crypto.randomBytes(6).toString("hex")}.tmp`;
    await fs.writeFile(tmpPath, Buffer.from(data));
    await fs.rename(tmpPath, absolutePath);

    const metaPath = `${absolutePath}.meta.json`;
    await fs.writeFile(
      metaPath,
      JSON.stringify({ contentType: contentType || guessContentType(absolutePath) }),
      "utf8",
    );

    return {
      url: `${LOCAL_BLOB_URL_PREFIX}${normalizedRelative}`,
      pathname: normalizedRelative,
    };
  }

  async getMediaBytes(
    urlOrPathname: string,
  ): Promise<{ buffer: Buffer; contentType: string }> {
    const { absolutePath } = resolveSafeBlobPath(this.baseDir, urlOrPathname);
    const buffer = await fs.readFile(absolutePath);

    let contentType = guessContentType(absolutePath);
    try {
      const metaRaw = await fs.readFile(`${absolutePath}.meta.json`, "utf8");
      const meta = JSON.parse(metaRaw) as { contentType?: string };
      if (typeof meta.contentType === "string" && meta.contentType.length > 0) {
        contentType = meta.contentType;
      }
    } catch {
      // Fallback to extension-derived content type when sidecar is absent.
    }

    return { buffer, contentType };
  }
}
