import { readFile } from "fs/promises"
import path from "path"
import { NextResponse } from "next/server"
import type { EnhancedRequest } from "@/lib/middleware/api-logger"
import { withAuthentication } from "@/lib/middleware/auth"
import {
  ALLOWED_IMAGE_EXT_TO_MIME,
  getUploadsDir,
  isSafeUploadFilename,
} from "@/lib/utils/image-uploads"

interface UploadRouteContext {
  params: Promise<{ filename: string }>
}

async function serveUploadedImage(filename: string): Promise<NextResponse> {
  if (!isSafeUploadFilename(filename)) {
    return NextResponse.json({ error: "Invalid filename" }, { status: 400 })
  }

  const ext = path.extname(filename).slice(1).toLowerCase()
  const contentType = ALLOWED_IMAGE_EXT_TO_MIME[ext]
  if (!contentType) {
    return NextResponse.json({ error: "Unsupported file type" }, { status: 400 })
  }

  const uploadsDir = getUploadsDir()
  const resolvedBase = path.resolve(uploadsDir)
  const resolvedFile = path.resolve(uploadsDir, filename)

  // Defense-in-depth path-traversal guard
  if (!resolvedFile.startsWith(`${resolvedBase}${path.sep}`)) {
    return NextResponse.json({ error: "Invalid filename" }, { status: 400 })
  }

  try {
    const fileBuffer = await readFile(resolvedFile)
    const headers: Record<string, string> = {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    }

    if (ext === "svg") {
      headers["Content-Security-Policy"] = "sandbox"
    }

    return new NextResponse(fileBuffer, {
      status: 200,
      headers,
    })
  } catch (error) {
    const errCode = error instanceof Error && "code" in error ? error.code : undefined
    if (errCode === "ENOENT") {
      return NextResponse.json({ error: "Image not found" }, { status: 404 })
    }
    console.error("Failed to serve uploaded image:", error)
    return NextResponse.json({ error: "Failed to read image" }, { status: 500 })
  }
}

export async function GET(
  request: EnhancedRequest,
  context: UploadRouteContext,
): Promise<NextResponse> {
  const { filename } = await context.params
  const handler = withAuthentication(async () => serveUploadedImage(filename), {
    allowApiToken: true,
  })
  return handler(request)
}
