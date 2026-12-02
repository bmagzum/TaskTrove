import path from "path"
import { DEFAULT_DATA_DIR } from "@tasktrove/constants"

export const MAX_IMAGE_UPLOAD_BYTES = 10 * 1024 * 1024 // 10 MB

export const ALLOWED_IMAGE_MIME_TO_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/svg+xml": "svg",
}

export const ALLOWED_IMAGE_EXT_TO_MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  svg: "image/svg+xml",
}

export function getUploadsDir(): string {
  return path.join(process.cwd(), DEFAULT_DATA_DIR, "uploads")
}

/**
 * Validates that the binary buffer matches the expected image magic bytes (or SVG markup).
 */
export function hasValidImageSignature(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length === 0) return false

  switch (mimeType) {
    case "image/png":
      return (
        buffer.length >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
      )

    case "image/jpeg":
      return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff

    case "image/gif": {
      if (buffer.length < 6) return false
      const header = buffer.subarray(0, 6).toString("ascii")
      return header === "GIF87a" || header === "GIF89a"
    }

    case "image/webp": {
      if (buffer.length < 12) return false
      const riff = buffer.subarray(0, 4).toString("ascii")
      const webp = buffer.subarray(8, 12).toString("ascii")
      return riff === "RIFF" && webp === "WEBP"
    }

    case "image/svg+xml": {
      const sample = buffer.subarray(0, Math.min(buffer.length, 4096)).toString("utf8")
      return /<svg[\s>]/i.test(sample)
    }

    default:
      return false
  }
}

/**
 * Produces a safe alt-text label from an uploaded filename (strips path, extension, and brackets).
 */
export function sanitizeImageAlt(originalName: string | undefined): string {
  if (!originalName) return "image"
  const base = path.basename(originalName)
  const withoutExt = base.replace(/\.[^.]+$/, "")
  const cleaned = withoutExt.replace(/[[\]()]/g, "").trim()
  return cleaned || "image"
}

/**
 * Validates a filename segment for GET /api/uploads/[filename] to block path traversal.
 */
export function isSafeUploadFilename(filename: string): boolean {
  if (!filename || filename !== path.basename(filename)) return false
  if (filename.includes("..") || filename.includes("/") || filename.includes("\\")) return false
  return /^[a-zA-Z0-9._-]+$/.test(filename)
}
