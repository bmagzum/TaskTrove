import { randomUUID } from "crypto"
import { mkdir, writeFile } from "fs/promises"
import path from "path"
import { NextRequest, NextResponse } from "next/server"
import { withAuthentication } from "@/lib/middleware/auth"
import {
  ALLOWED_IMAGE_MIME_TO_EXT,
  MAX_IMAGE_UPLOAD_BYTES,
  getUploadsDir,
  hasValidImageSignature,
  sanitizeImageAlt,
} from "@/lib/utils/image-uploads"

async function handlePostUpload(request: NextRequest): Promise<NextResponse> {
  try {
    const formData = await request.formData()
    const file = formData.get("file")

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No image file provided" }, { status: 400 })
    }

    const mimeType = file.type.toLowerCase()
    const ext = ALLOWED_IMAGE_MIME_TO_EXT[mimeType]
    if (!ext) {
      return NextResponse.json(
        {
          error: "Unsupported image type. Allowed formats: PNG, JPEG, WebP, GIF, and SVG.",
        },
        { status: 400 },
      )
    }

    if (file.size === 0) {
      return NextResponse.json({ error: "Uploaded image file is empty" }, { status: 400 })
    }

    if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "Image exceeds the 10 MB maximum file size" },
        { status: 413 },
      )
    }

    const buffer = Buffer.from(await file.arrayBuffer())
    if (!hasValidImageSignature(buffer, mimeType)) {
      return NextResponse.json(
        { error: "File contents do not match the declared image type" },
        { status: 400 },
      )
    }

    const uploadsDir = getUploadsDir()
    await mkdir(uploadsDir, { recursive: true })

    const filename = `${randomUUID()}.${ext}`
    const fullPath = path.join(uploadsDir, filename)
    await writeFile(fullPath, buffer)

    return NextResponse.json(
      {
        url: `/api/uploads/${filename}`,
        alt: sanitizeImageAlt(file.name),
      },
      { status: 201 },
    )
  } catch (error) {
    console.error("Failed to upload image:", error)
    return NextResponse.json({ error: "Failed to upload image" }, { status: 500 })
  }
}

export const POST = withAuthentication(handlePostUpload, { allowApiToken: true })
