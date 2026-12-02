"use client"

import { useState, useRef } from "react"
import type { JSX } from "react"
import { cn } from "@/lib/utils"
import { MarkdownRenderer } from "./markdown-renderer"
import { EditableDiv } from "./editable-div"
import { getCaretFromPoint } from "@tasktrove/dom-utils"
import { extractImageFilesFromDataTransfer, hasFileDrag } from "@/lib/utils/description-images"

export interface MarkdownEditableDivProps {
  as?: "h1" | "h2" | "h3" | "h4" | "p" | "div" | "span"
  value: string
  onChange: (newValue: string) => void
  onCancel?: () => void
  placeholder?: string
  className?: string
  previewClassName?: string
  editingClassName?: string
  multiline?: boolean
  allowEmpty?: boolean
  autoFocus?: boolean
  onEditingChange?: (isEditing: boolean) => void
  cursorPosition?: "start" | "end"
  markdownEnabled?: boolean
  onImageClick?: (image: { src: string; alt: string }) => void
  onImageUpload?: (files: File[], currentDraftText?: string) => void
  style?: React.CSSProperties
  [key: string]: unknown
}

/**
 * Markdown-enabled click-to-edit component that shows rendered markdown when not editing
 * Once clicked, switches to EditableDiv with cursor position preserved
 * Falls back to plain text editing when markdown is disabled
 */
export function MarkdownEditableDiv({
  as: Component = "div",
  value,
  onChange,
  onCancel,
  placeholder = "",
  className,
  previewClassName,
  editingClassName,
  multiline = false,
  allowEmpty = false,
  onEditingChange,
  cursorPosition = "start",
  markdownEnabled = true,
  onImageClick,
  onImageUpload,
  ...props
}: MarkdownEditableDivProps) {
  const [isEditing, setIsEditing] = useState(false)
  const [isDragOver, setIsDragOver] = useState(false)
  const clickPositionRef = useRef<"start" | "end" | number>(cursorPosition)
  const isInlineComponent = Component === "span"
  const displayContainer: keyof JSX.IntrinsicElements =
    markdownEnabled && !isInlineComponent ? "div" : Component
  const markdownRoot: keyof JSX.IntrinsicElements = isInlineComponent ? "span" : "div"
  const DisplayContainer = displayContainer

  const handleEditingChange = (editing: boolean) => {
    setIsEditing(editing)
    onEditingChange?.(editing)
  }

  const handleTaskToggle = (taskIndex: number) => {
    const toggledValue = toggleTaskItemMarkdown(value, taskIndex)
    onChange(toggledValue)
  }

  const handlePaste = (event: React.ClipboardEvent<HTMLElement>) => {
    if (!onImageUpload) return
    const imageFiles = extractImageFilesFromDataTransfer(event.clipboardData)
    if (imageFiles.length === 0) return

    event.preventDefault()
    event.stopPropagation()

    let draftText: string | undefined
    if (isEditing) {
      const rawDraft = (event.currentTarget.textContent || "").replace(/\u00A0/g, "\n").trim()
      draftText = rawDraft === placeholder ? "" : rawDraft
      // Exit edit mode so EditableDiv's blur cannot overwrite the uploaded image snippet
      setIsEditing(false)
      onEditingChange?.(false)
    }
    onImageUpload(imageFiles, draftText)
  }

  const handleDragEnter = (event: React.DragEvent<HTMLElement>) => {
    if (!onImageUpload || !hasFileDrag(event.dataTransfer)) return
    event.preventDefault()
    event.stopPropagation()
    setIsDragOver(true)
  }

  const handleDragOver = (event: React.DragEvent<HTMLElement>) => {
    if (!onImageUpload || !hasFileDrag(event.dataTransfer)) return
    event.preventDefault()
    event.stopPropagation()
    event.dataTransfer.dropEffect = "copy"
    if (!isDragOver) {
      setIsDragOver(true)
    }
  }

  const handleDragLeave = (event: React.DragEvent<HTMLElement>) => {
    if (!isDragOver) return
    if (
      !(event.relatedTarget instanceof Node) ||
      !event.currentTarget.contains(event.relatedTarget)
    ) {
      setIsDragOver(false)
    }
  }

  const handleDrop = (event: React.DragEvent<HTMLElement>) => {
    if (!onImageUpload) return
    const imageFiles = extractImageFilesFromDataTransfer(event.dataTransfer)
    setIsDragOver(false)
    if (imageFiles.length === 0) return

    event.preventDefault()
    event.stopPropagation()

    let draftText: string | undefined
    if (isEditing) {
      const rawDraft = (event.currentTarget.textContent || "").replace(/\u00A0/g, "\n").trim()
      draftText = rawDraft === placeholder ? "" : rawDraft
      setIsEditing(false)
      onEditingChange?.(false)
    }
    onImageUpload(imageFiles, draftText)
  }

  const handleClick = (event: React.MouseEvent<HTMLElement>) => {
    if (
      event.target instanceof HTMLElement &&
      (event.target.dataset.markdownTaskCheckbox === "true" ||
        event.target.closest('[data-markdown-task-checkbox="true"]') ||
        event.target.dataset.markdownImage === "true" ||
        event.target.closest('[data-markdown-image="true"]'))
    ) {
      return
    }
    if (markdownEnabled) {
      clickPositionRef.current = "end"
    } else {
      const caret = getCaretFromPoint(event.clientX, event.clientY)
      if (caret?.node.nodeType === Node.TEXT_NODE) {
        clickPositionRef.current = caret.offset
      } else {
        clickPositionRef.current = cursorPosition
      }
    }

    setIsEditing(true)
    onEditingChange?.(true)
  }

  if (isEditing) {
    // Create editable props by spreading only allowed properties
    const { style: originalStyle, ...restEditableProps } = props

    return (
      <EditableDiv
        as={Component}
        value={value}
        onChange={onChange}
        onCancel={onCancel}
        placeholder={placeholder}
        className={cn(
          className,
          editingClassName,
          isDragOver && "ring-2 ring-primary/50 bg-primary/5",
        )}
        multiline={multiline}
        allowEmpty={allowEmpty}
        autoFocus={true}
        onEditingChange={handleEditingChange}
        cursorPosition={clickPositionRef.current}
        onPaste={onImageUpload ? handlePaste : undefined}
        onDragEnter={onImageUpload ? handleDragEnter : undefined}
        onDragOver={onImageUpload ? handleDragOver : undefined}
        onDragLeave={onImageUpload ? handleDragLeave : undefined}
        onDrop={onImageUpload ? handleDrop : undefined}
        style={{
          ...(originalStyle || {}),
          maxHeight: "none",
          overflow: "visible",
        }}
        {...restEditableProps}
      />
    )
  }

  // When not editing, display markdown or plain text
  // Filter out MarkdownEditableDiv-specific props that shouldn't be passed to MarkdownRenderer
  const displayProps = Object.fromEntries(
    Object.entries(props).filter(
      ([key]) =>
        ![
          "multiline",
          "allowEmpty",
          "onEditingChange",
          "cursorPosition",
          "onCancel",
          "autoFocus",
          "markdownEnabled",
          "onImageClick",
          "onImageUpload",
        ].includes(key),
    ),
  )

  const displayContent = value || placeholder

  const previewClasses = cn(
    "cursor-text hover:bg-accent px-1 py-0.5 transition-colors",
    !value && placeholder && "text-muted-foreground italic",
    isDragOver && "ring-2 ring-primary/50 bg-primary/5",
    className,
    previewClassName,
  )

  return (
    <DisplayContainer
      className={previewClasses}
      onClick={handleClick}
      onPaste={onImageUpload ? handlePaste : undefined}
      onDragEnter={onImageUpload ? handleDragEnter : undefined}
      onDragOver={onImageUpload ? handleDragOver : undefined}
      onDragLeave={onImageUpload ? handleDragLeave : undefined}
      onDrop={onImageUpload ? handleDrop : undefined}
      data-action="edit"
      data-value={value}
      data-placeholder={placeholder}
      data-multiline={multiline}
      data-drag-over={isDragOver ? "true" : undefined}
      {...displayProps}
    >
      {markdownEnabled ? (
        <MarkdownRenderer
          as={markdownRoot}
          className={className}
          onTaskItemToggle={handleTaskToggle}
          onImageClick={onImageClick}
        >
          {displayContent}
        </MarkdownRenderer>
      ) : (
        displayContent
      )}
    </DisplayContainer>
  )
}

function toggleTaskItemMarkdown(markdown: string, targetTaskIndex: number): string {
  if (targetTaskIndex < 0) {
    return markdown
  }

  const normalized = markdown.replace(/\r\n?/g, "\n")
  const lines = normalized.split("\n")
  let currentTaskIndex = 0
  let insideFence = false

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    if (line === undefined) {
      continue
    }
    const trimmed = line.trim()

    if (trimmed.startsWith("```")) {
      insideFence = !insideFence
      continue
    }

    if (insideFence) {
      continue
    }

    const taskMatch = line.match(/^(\s*(?:>\s*)*)([-*+]|\d+\.)\s+\[( |x|X)\](.*)$/u)

    if (taskMatch === null) {
      continue
    }

    if (currentTaskIndex === targetTaskIndex) {
      const prefix = taskMatch[1] ?? ""
      const marker = taskMatch[2] ?? "-"
      const currentState = taskMatch[3] ?? " "
      const rest = taskMatch[4] ?? ""
      const nextState = currentState.toLowerCase() === "x" ? " " : "x"
      lines[i] = `${prefix}${marker} [${nextState}]${rest}`
      return lines.join("\n")
    }

    currentTaskIndex += 1
  }

  return markdown
}
