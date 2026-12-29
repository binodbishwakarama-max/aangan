export const MAX_IMAGE_BYTES = Math.floor(1.5 * 1024 * 1024); // 1.5 MB
export const MAX_PDF_BYTES = Math.floor(3.5 * 1024 * 1024); // 3.5 MB
export const MAX_AUDIO_BYTES = Math.floor(3.5 * 1024 * 1024); // 3.5 MB

export type MediaValidationErrorCode =
  | "UNSUPPORTED_FORMAT"
  | "FILE_TOO_LARGE"
  | "EMPTY_FILE";

export type ValidateArtifactFileResult =
  | {
      ok: true;
      mimeType: "image/jpeg" | "image/png" | "application/pdf";
      ext: "jpg" | "png" | "pdf";
    }
  | {
      ok: false;
      code: MediaValidationErrorCode;
      message: string;
    };

export type ValidateAudioFileResult =
  | {
      ok: true;
      mimeType: string;
      ext: string;
    }
  | {
      ok: false;
      code: MediaValidationErrorCode;
      message: string;
    };

function isWebp(buf: Buffer): boolean {
  return (
    buf.byteLength >= 12 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  );
}

function isGif(buf: Buffer): boolean {
  if (buf.byteLength < 6) return false;
  const header = buf.subarray(0, 6).toString("ascii");
  return header === "GIF89a" || header === "GIF87a";
}

function isJpeg(buf: Buffer): boolean {
  return (
    buf.byteLength >= 3 &&
    buf[0] === 0xff &&
    buf[1] === 0xd8 &&
    buf[2] === 0xff
  );
}

function isPng(buf: Buffer): boolean {
  return (
    buf.byteLength >= 4 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  );
}

function isPdf(buf: Buffer): boolean {
  return (
    buf.byteLength >= 5 && buf.subarray(0, 5).toString("ascii") === "%PDF-"
  );
}

function isWav(buf: Buffer): boolean {
  return (
    buf.byteLength >= 12 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WAVE"
  );
}

function isWebm(buf: Buffer): boolean {
  return (
    buf.byteLength >= 4 &&
    buf[0] === 0x1a &&
    buf[1] === 0x45 &&
    buf[2] === 0xdf &&
    buf[3] === 0xa3
  );
}

function isMp4Container(buf: Buffer): boolean {
  return (
    buf.byteLength >= 8 && buf.subarray(4, 8).toString("ascii") === "ftyp"
  );
}

function isOgg(buf: Buffer): boolean {
  return (
    buf.byteLength >= 4 && buf.subarray(0, 4).toString("ascii") === "OggS"
  );
}

function isMp3(buf: Buffer): boolean {
  if (buf.byteLength >= 3 && buf.subarray(0, 3).toString("ascii") === "ID3") {
    return true;
  }
  return (
    buf.byteLength >= 2 &&
    buf[0] === 0xff &&
    (buf[1] === 0xfb ||
      buf[1] === 0xf3 ||
      buf[1] === 0xf2 ||
      buf[1] === 0xfa)
  );
}

export function validateArtifactFile(
  buf: Buffer,
  filename?: string,
): ValidateArtifactFileResult {
  if (!buf || buf.byteLength === 0) {
    return {
      ok: false,
      code: "EMPTY_FILE",
      message: "Uploaded artifact file is empty.",
    };
  }

  if (isWebp(buf)) {
    return {
      ok: false,
      code: "UNSUPPORTED_FORMAT",
      message:
        "WebP images (.webp) are not supported by Sarvam Document AI. Please upload a JPEG, PNG, or PDF.",
    };
  }

  if (isGif(buf)) {
    return {
      ok: false,
      code: "UNSUPPORTED_FORMAT",
      message:
        "GIF images (.gif) are not supported by Sarvam Document AI. Please upload a JPEG, PNG, or PDF.",
    };
  }

  if (isJpeg(buf)) {
    if (buf.byteLength > MAX_IMAGE_BYTES) {
      return {
        ok: false,
        code: "FILE_TOO_LARGE",
        message: "Image exceeds the 1.5 MB upload cap.",
      };
    }
    return { ok: true, mimeType: "image/jpeg", ext: "jpg" };
  }

  if (isPng(buf)) {
    if (buf.byteLength > MAX_IMAGE_BYTES) {
      return {
        ok: false,
        code: "FILE_TOO_LARGE",
        message: "Image exceeds the 1.5 MB upload cap.",
      };
    }
    return { ok: true, mimeType: "image/png", ext: "png" };
  }

  if (isPdf(buf)) {
    if (buf.byteLength > MAX_PDF_BYTES) {
      return {
        ok: false,
        code: "FILE_TOO_LARGE",
        message: "PDF exceeds the 3.5 MB upload cap.",
      };
    }
    return { ok: true, mimeType: "application/pdf", ext: "pdf" };
  }

  const lowerName = filename?.trim().toLowerCase() ?? "";
  if (lowerName.endsWith(".webp") || lowerName.endsWith(".gif")) {
    return {
      ok: false,
      code: "UNSUPPORTED_FORMAT",
      message:
        "WebP and GIF images are not supported. Please upload a JPEG, PNG, or PDF.",
    };
  }

  return {
    ok: false,
    code: "UNSUPPORTED_FORMAT",
    message:
      "Unsupported artifact format. Please upload a valid JPEG, PNG, or PDF.",
  };
}

export function validateAudioFile(
  buf: Buffer,
  mimeHint?: string,
): ValidateAudioFileResult {
  if (!buf || buf.byteLength === 0) {
    return {
      ok: false,
      code: "EMPTY_FILE",
      message: "Uploaded audio clip is empty.",
    };
  }

  if (isWebp(buf) || isGif(buf) || isJpeg(buf) || isPng(buf) || isPdf(buf)) {
    return {
      ok: false,
      code: "UNSUPPORTED_FORMAT",
      message: "Image or PDF files cannot be processed as voice audio.",
    };
  }

  let detected: { mimeType: string; ext: string } | null = null;
  if (isWav(buf)) {
    detected = { mimeType: "audio/wav", ext: "wav" };
  } else if (isWebm(buf)) {
    detected = { mimeType: "audio/webm", ext: "webm" };
  } else if (isMp4Container(buf)) {
    const cleanHint = mimeHint?.split(";")[0]?.trim().toLowerCase();
    detected = {
      mimeType: cleanHint === "audio/m4a" ? "audio/mp4" : "audio/mp4",
      ext: "m4a",
    };
  } else if (isOgg(buf)) {
    detected = { mimeType: "audio/ogg", ext: "ogg" };
  } else if (isMp3(buf)) {
    detected = { mimeType: "audio/mpeg", ext: "mp3" };
  }

  if (!detected) {
    return {
      ok: false,
      code: "UNSUPPORTED_FORMAT",
      message:
        "Unsupported audio format. Please record or upload WAV, WebM, MP4/M4A, Ogg, or MP3 audio.",
    };
  }

  if (buf.byteLength > MAX_AUDIO_BYTES) {
    return {
      ok: false,
      code: "FILE_TOO_LARGE",
      message: "Audio clip exceeds the 3.5 MB upload cap.",
    };
  }

  return {
    ok: true,
    mimeType: detected.mimeType,
    ext: detected.ext,
  };
}
