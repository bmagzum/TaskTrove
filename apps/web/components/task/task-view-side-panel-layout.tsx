"use client"

import { useCallback, useEffect, useRef, type ReactNode } from "react"
import { useAtomValue, useSetAtom } from "jotai"
import { TaskSidePanel } from "@/components/task/task-side-panel"
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
  type ResizablePanelGroupHandle,
} from "@/components/ui/resizable"
import { useIsMobile } from "@/hooks/use-mobile"
import { cn } from "@/lib/utils"
import { selectedTaskAtom } from "@tasktrove/atoms/ui/selection"
import {
  currentViewStateAtom,
  resetSidePanelStateAtom,
  sidePanelWidthAtom,
  updateGlobalViewOptionsAtom,
} from "@tasktrove/atoms/ui/views"
import { SIDE_PANEL_WIDTH_MAX, SIDE_PANEL_WIDTH_MIN } from "@tasktrove/constants"

type SidePanelLayoutProps = {
  children: ReactNode
  /** Optional class applied to the root container */
  rootClassName?: string
  /** Optional class applied to the scrollable content wrapper */
  contentWrapperClassName?: string
  /** When true, applies default horizontal padding to the content wrapper */
  applyContentPadding?: boolean
}

/**
 * Shared layout wrapper that adds the resizable task side panel to any task-centric view.
 * Centralizing this logic ensures consistent interactions across list, calendar, and kanban views.
 */
export function TaskViewSidePanelLayout({
  children,
  rootClassName,
  contentWrapperClassName,
  applyContentPadding = false,
}: SidePanelLayoutProps) {
  const { showSidePanel } = useAtomValue(currentViewStateAtom)
  const selectedTask = useAtomValue(selectedTaskAtom)
  const sidePanelWidth = useAtomValue(sidePanelWidthAtom)
  const effectiveSidePanelWidth = Math.min(
    SIDE_PANEL_WIDTH_MAX,
    Math.max(SIDE_PANEL_WIDTH_MIN, sidePanelWidth),
  )
  const updateGlobalViewOptions = useSetAtom(updateGlobalViewOptionsAtom)
  const resetSidePanelState = useSetAtom(resetSidePanelStateAtom)
  const isMobile = useIsMobile()
  const panelGroupRef = useRef<ResizablePanelGroupHandle | null>(null)
  const isUserDraggingRef = useRef(false)
  const latestDraggedWidthRef = useRef<number | null>(null)

  // Panel is open only when the user wants it visible AND there is a selected task
  const isPanelOpen = showSidePanel && Boolean(selectedTask)

  // Update panel layout when panel state or width changes (desktop only)
  useEffect(() => {
    if (isMobile || isUserDraggingRef.current) return undefined

    let frame: number | null = null
    const group = panelGroupRef.current
    const hasSetLayout = (group: unknown): group is { setLayout: (sizes: number[]) => void } =>
      group !== null &&
      typeof group === "object" &&
      "setLayout" in group &&
      typeof Reflect.get(group, "setLayout") === "function"

    const groupWithLayout = hasSetLayout(group) ? group : null

    if (!groupWithLayout) {
      return undefined
    }

    frame = window.requestAnimationFrame(() => {
      if (isUserDraggingRef.current) return
      const mainSize = isPanelOpen ? 100 - effectiveSidePanelWidth : 100
      const panelSize = isPanelOpen ? effectiveSidePanelWidth : 0
      try {
        groupWithLayout.setLayout([mainSize, panelSize])
      } catch (error) {
        if (process.env.NODE_ENV !== "production") {
          console.warn("Failed to update side panel layout", error)
        }
      }
    })

    return () => {
      if (frame) {
        window.cancelAnimationFrame(frame)
      }
    }
  }, [isPanelOpen, effectiveSidePanelWidth, isMobile])

  const handleClosePanel = useCallback(() => {
    resetSidePanelState()
  }, [resetSidePanelState])

  // Only persist width changes initiated by actual user dragging so mount/hydration
  // or programmatic panel open/close never overwrites the user's saved custom width.
  const handlePanelResize = useCallback(
    (sizes: number[]) => {
      if (!isPanelOpen || !isUserDraggingRef.current) return
      if (sizes.length >= 2 && sizes[1] !== undefined) {
        const clampedWidth = Math.min(
          SIDE_PANEL_WIDTH_MAX,
          Math.max(SIDE_PANEL_WIDTH_MIN, Math.round(sizes[1])),
        )
        latestDraggedWidthRef.current = clampedWidth
      }
    },
    [isPanelOpen],
  )

  const handleDraggingChange = useCallback(
    (dragging: boolean) => {
      isUserDraggingRef.current = dragging
      if (!dragging && latestDraggedWidthRef.current !== null) {
        const nextWidth = latestDraggedWidthRef.current
        latestDraggedWidthRef.current = null
        if (nextWidth !== effectiveSidePanelWidth) {
          updateGlobalViewOptions({ sidePanelWidth: nextWidth })
        }
      }
    },
    [effectiveSidePanelWidth, updateGlobalViewOptions],
  )

  const renderSidePanel = (variant?: "resizable") => (
    <TaskSidePanel isOpen={isPanelOpen} onClose={handleClosePanel} variant={variant} />
  )

  const contentClasses = cn(
    "flex-1 min-h-0",
    applyContentPadding && "px-2",
    contentWrapperClassName,
  )

  if (isMobile) {
    return (
      <div className={cn("flex flex-1 relative h-full", rootClassName)}>
        <div className={contentClasses}>{children}</div>
        {isPanelOpen ? renderSidePanel() : null}
      </div>
    )
  }

  // When closed, render only the main content so the right side panel never mounts
  // or flashes open during SSR/hydration before collapsing.
  if (!isPanelOpen) {
    return (
      <div className={cn("flex flex-col h-full overflow-hidden", rootClassName)}>
        <div className={cn("h-full", contentClasses)}>{children}</div>
      </div>
    )
  }

  const desktopLayout = (
    <div className={cn("flex flex-col h-full overflow-hidden", rootClassName)}>
      <ResizablePanelGroup
        ref={panelGroupRef}
        direction="horizontal"
        className="flex-1 min-h-0"
        onLayout={handlePanelResize}
      >
        <ResizablePanel
          defaultSize={100 - effectiveSidePanelWidth}
          minSize={20}
          maxSize={100 - SIDE_PANEL_WIDTH_MIN}
        >
          <div className={cn("h-full", contentClasses)}>{children}</div>
        </ResizablePanel>
        <ResizableHandle withHandle={false} onDragging={handleDraggingChange} />
        <ResizablePanel
          defaultSize={effectiveSidePanelWidth}
          minSize={SIDE_PANEL_WIDTH_MIN}
          maxSize={SIDE_PANEL_WIDTH_MAX}
        >
          <div className="h-full">{renderSidePanel("resizable")}</div>
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  )

  return desktopLayout
}
