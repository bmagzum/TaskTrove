const IMAGE_EXTENSION_PATTERN = /\.(png|jpe?g|webp|gif|svg)$/i

export function isImageFile(file: File): boolean {
  if (file.type && file.type.toLowerCase().startsWith("image/")) {
    return true
  }
  return IMAGE_EXTENSION_PATTERN.test(file.name)
}

/**
 * Extracts image File objects from BOTH DataTransfer.files and DataTransfer.items
 * (handling differences across Chromium, Firefox, Safari, and Wayland screenshot tools),
 * deduplicating by name, size, and MIME type.
 */
export function extractImageFilesFromDataTransfer(
  dataTransfer: DataTransfer | null | undefined,
): File[] {
  if (!dataTransfer) return []

  const seen = new Set<string>()
  const images: File[] = []

  const addIfImage = (file: File | null | undefined) => {
    if (!file || !isImageFile(file)) return
    const key = `${file.name}|${file.size}|${file.type}`
    if (seen.has(key)) return
    seen.add(key)
    images.push(file)
  }

  // Check DataTransfer.files first (widely populated on drop and many clipboard pastes)
  for (const file of Array.from(dataTransfer.files)) {
    addIfImage(file)
  }

  // Also check DataTransfer.items (required for screenshot clipboard pastes in Chromium/Firefox)
  for (const item of Array.from(dataTransfer.items)) {
    if (item.kind === "file") {
      addIfImage(item.getAsFile())
    }
  }

  return images
}

/**
 * Checks whether a drag event carries file payloads.
 * During dragenter/dragover, many browsers omit item.type until drop, so checking
 * types.includes("Files") ensures preventDefault() is reliably called.
 */
export function hasFileDrag(dataTransfer: DataTransfer | null | undefined): boolean {
  if (!dataTransfer) return false
  if (Array.from(dataTransfer.types).includes("Files")) {
    return true
  }
  if (dataTransfer.files.length > 0) {
    return true
  }
  return Array.from(dataTransfer.items).some((item) => item.kind === "file")
}

export interface UploadedImageResult {
  url: string
  alt: string
  markdown: string
}

/**
 * Uploads one or more image files to POST /api/uploads and returns their URLs and Markdown snippets.
 */
export async function uploadImageFiles(files: File[]): Promise<UploadedImageResult[]> {
  const imageFiles = files.filter(isImageFile)
  const results: UploadedImageResult[] = []

  for (const file of imageFiles) {
    const formData = new FormData()
    formData.append("file", file)

    const response = await fetch("/api/uploads", {
      method: "POST",
      body: formData,
    })

    if (!response.ok) {
      const payload: unknown = await response.json().catch(() => null)
      const errorMessage =
        payload &&
        typeof payload === "object" &&
        "error" in payload &&
        typeof payload.error === "string"
          ? payload.error
          : "Failed to upload image"
      throw new Error(errorMessage)
    }

    const data: unknown = await response.json()
    if (!data || typeof data !== "object" || !("url" in data) || typeof data.url !== "string") {
      throw new Error("Invalid upload response")
    }

    const alt = "alt" in data && typeof data.alt === "string" && data.alt ? data.alt : "image"
    results.push({
      url: data.url,
      alt,
      markdown: `![${alt}](${data.url})`,
    })
  }

  return results
}

export interface MarkdownImageMatch {
  alt: string
  url: string
  raw: string
}

const MARKDOWN_IMAGE_PATTERN = /!\[([^\]]*)\]\(([^)\s]+)\)/g

/**
 * Extracts Markdown image references ![alt](url) from a description string.
 */
export function extractMarkdownImages(markdown: string): MarkdownImageMatch[] {
  if (!markdown) return []
  const matches: MarkdownImageMatch[] = []
  MARKDOWN_IMAGE_PATTERN.lastIndex = 0
  let match = MARKDOWN_IMAGE_PATTERN.exec(markdown)

  while (match !== null) {
    const raw = match[0]
    const alt = match[1] ?? "image"
    const url = match[2] ?? ""
    if (url) {
      matches.push({ alt: alt || "image", url, raw })
    }
    match = MARKDOWN_IMAGE_PATTERN.exec(markdown)
  }

  return matches
}

/**
 * Removes a single Markdown image snippet from a description string, tidying surrounding blank lines.
 */
export function removeMarkdownImage(markdown: string, rawSnippet: string): string {
  const index = markdown.indexOf(rawSnippet)
  if (index === -1) return markdown

  const before = markdown.slice(0, index)
  const after = markdown.slice(index + rawSnippet.length)
  return `${before}${after}`.replace(/\n{3,}/g, "\n\n").trim()
}
