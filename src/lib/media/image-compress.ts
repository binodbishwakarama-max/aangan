export const MAX_IMAGE_BYTES = 1_200_000;
export const MAX_PDF_BYTES = 3_500_000;

export interface CompressedArtifact {
  blob: Blob;
  filename: string;
  width: number;
  height: number;
}

export async function compressImageToJpeg(
  file: File,
  maxBytes: number = MAX_IMAGE_BYTES,
  maxDim: number = 1800,
): Promise<CompressedArtifact> {
  if (
    file.type === "application/pdf" ||
    file.name.toLowerCase().endsWith(".pdf")
  ) {
    if (file.size > MAX_PDF_BYTES) {
      throw new Error("PDF is larger than 3.5 MB — please upload a smaller scan.");
    }
    return { blob: file, filename: file.name, width: 0, height: 0 };
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error(
      "Could not read this image format. Please upload a JPEG or PNG photo.",
    );
  }

  try {
    const qualities = [0.84, 0.72, 0.6, 0.48];
    const dims = [maxDim, 1400, 1100];

    for (const limit of dims) {
      const scale = Math.min(1, limit / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context unavailable");
      ctx.drawImage(bitmap, 0, 0, width, height);

      for (const q of qualities) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/jpeg", q),
        );
        if (blob && blob.size <= maxBytes) {
          const base = file.name.replace(/\.[^.]+$/, "") || "artifact";
          return { blob, filename: `${base}.jpg`, width, height };
        }
      }
    }

    throw new Error("Photo is still larger than 1.2 MB after compression.");
  } finally {
    bitmap.close();
  }
}
