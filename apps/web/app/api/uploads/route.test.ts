import { describe, it, expect, afterEach } from "vitest"
import { NextRequest } from "next/server"
import { unlink } from "fs/promises"
import path from "path"
import { POST } from "./route"
import { GET } from "./[filename]/route"
import { getUploadsDir } from "@/lib/utils/image-uploads"

// Minimal valid 1x1 transparent PNG bytes
const VALID_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
])

describe("Image Upload & Serving API (/api/uploads)", () => {
  const createdFiles: string[] = []

  afterEach(async () => {
    for (const filename of createdFiles.splice(0)) {
      await unlink(path.join(getUploadsDir(), filename)).catch(() => undefined)
    }
  })

  it("uploads a valid PNG image and serves it via GET /api/uploads/[filename]", async () => {
    const formData = new FormData()
    formData.append("file", new File([VALID_PNG_BYTES], "screenshot.png", { type: "image/png" }))

    const uploadReq = new NextRequest("http://localhost:3000/api/uploads", {
      method: "POST",
      body: formData,
    })

    const uploadRes = await POST(uploadReq)
    expect(uploadRes.status).toBe(201)

    const body: unknown = await uploadRes.json()
    expect(body).toEqual(
      expect.objectContaining({
        url: expect.stringMatching(/^\/api\/uploads\/[a-f0-9-]+\.png$/),
        alt: "screenshot",
      }),
    )

    const url =
      body && typeof body === "object" && "url" in body && typeof body.url === "string"
        ? body.url
        : ""
    const filename = path.basename(url)
    createdFiles.push(filename)

    const getReq = new NextRequest(`http://localhost:3000${url}`, { method: "GET" })
    const getRes = await GET(getReq, { params: Promise.resolve({ filename }) })

    expect(getRes.status).toBe(200)
    expect(getRes.headers.get("Content-Type")).toBe("image/png")
    expect(getRes.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable")
    expect(getRes.headers.get("X-Content-Type-Options")).toBe("nosniff")

    const servedBytes = Buffer.from(await getRes.arrayBuffer())
    expect(servedBytes.equals(VALID_PNG_BYTES)).toBe(true)
  })

  it("rejects unsupported MIME types", async () => {
    const formData = new FormData()
    formData.append("file", new File(["hello"], "notes.txt", { type: "text/plain" }))

    const req = new NextRequest("http://localhost:3000/api/uploads", {
      method: "POST",
      body: formData,
    })

    const res = await POST(req)
    expect(res.status).toBe(400)
  })

  it("rejects files whose bytes do not match their declared image MIME type", async () => {
    const formData = new FormData()
    formData.append("file", new File(["not actually a png"], "fake.png", { type: "image/png" }))

    const req = new NextRequest("http://localhost:3000/api/uploads", {
      method: "POST",
      body: formData,
    })

    const res = await POST(req)
    expect(res.status).toBe(400)
  })

  it("rejects path traversal attempts on GET /api/uploads/[filename]", async () => {
    const req = new NextRequest("http://localhost:3000/api/uploads/..%2Fdata.json", {
      method: "GET",
    })

    const res = await GET(req, { params: Promise.resolve({ filename: "../data.json" }) })
    expect(res.status).toBe(400)
  })

  it("returns 404 for a valid but missing image filename", async () => {
    const req = new NextRequest("http://localhost:3000/api/uploads/missing-file.png", {
      method: "GET",
    })

    const res = await GET(req, { params: Promise.resolve({ filename: "missing-file.png" }) })
    expect(res.status).toBe(404)
  })
})
