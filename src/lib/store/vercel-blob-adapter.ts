import { head, put } from "@vercel/blob";
import type { BlobAdapter } from "@/lib/store/types";

export class VercelBlobAdapter implements BlobAdapter {
  constructor(private readonly token: string) {}

  async putMedia(
    pathname: string,
    data: Buffer | Uint8Array,
    contentType: string,
  ): Promise<{ url: string; pathname: string }> {
    const cleanPath = pathname.replace(/^\/+/, "");
    if (!cleanPath || cleanPath.includes("..")) {
      throw new Error(`Invalid blob pathname: ${pathname}`);
    }

    const result = await put(cleanPath, Buffer.from(data), {
      access: "public",
      contentType,
      addRandomSuffix: false,
      allowOverwrite: true,
      token: this.token,
    });

    return {
      url: result.url,
      pathname: result.pathname,
    };
  }

  async getMediaBytes(
    urlOrPathname: string,
  ): Promise<{ buffer: Buffer; contentType: string }> {
    let targetUrl = urlOrPathname;
    if (!/^https?:\/\//i.test(targetUrl)) {
      const meta = await head(targetUrl.replace(/^\/+/, ""), {
        token: this.token,
      });
      targetUrl = meta.url;
    }

    const response = await fetch(targetUrl);
    if (!response.ok) {
      throw new Error(
        `Failed to fetch media from Vercel Blob (${response.status}): ${targetUrl}`,
      );
    }

    const arrayBuffer = await response.arrayBuffer();
    return {
      buffer: Buffer.from(arrayBuffer),
      contentType:
        response.headers.get("content-type") ?? "application/octet-stream",
    };
  }
}
