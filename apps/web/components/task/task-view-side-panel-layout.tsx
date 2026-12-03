"use client"

import { useCallback, useLayoutEffect, useRef, type ReactNode } from "react"
import { useAtomValue, useSetAtom } from "jotai"
import { selectAtom } from "jotai/utils"
import { TaskSidePanel } from "@/components/task/task-side-panel"
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
  type ResizablePanelGroupHandle,
} from "@/components/ui/resizable"
import { useIsMobile } from "@/hooks/use-mobile"
import { cn } from "@/lib/utils"
import { hasSelectedTaskAtom } from "@tasktrove/atoms/ui/selection"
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

const showSidePanelAtom = selectAtom(currentViewStateAtom, (state) => state.showSidePanel)
showSidePanelAtom.debugLabel = "currentViewStateAtom"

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
  const showSidePanel = useAtomValue(showSidePanelAtom)
  const hasSelectedTask = useAtomValue(hasSelectedTaskAtom)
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
  const isPanelOpen = showSidePanel && hasSelectedTask

  // Update panel layout synchronously before paint when panel state or width changes (desktop only)
  useLayoutEffect(() => {
    if (isMobile || isUserDraggingRef.current) return undefined

    const group = panelGroupRef.current
    const hasSetLayout = (
      group: unknown,
    ): group is { setLayout: (sizes: number[]) => void; getLayout?: () => number[] } =>
      group !== null &&
      typeof group === "object" &&
      "setLayout" in group &&
      typeof Reflect.get(group, "setLayout") === "function"

    const groupWithLayout = hasSetLayout(group) ? group : null

    if (!groupWithLayout) {
      return undefined
    }

    const mainSize = isPanelOpen ? 100 - effectiveSidePanelWidth : 100
    const panelSize = isPanelOpen ? effectiveSidePanelWidth : 0
    const currentLayout =
      typeof groupWithLayout.getLayout === "function" ? groupWithLayout.getLayout() : null
    if (Array.isArray(currentLayout)) {
      // Skip imperative setLayout until both resizable panels are registered (avoids "Invalid 0 panel layout")
      if (currentLayout.length !== 2) {
        return undefined
      }
      if (
        Math.abs((currentLayout[0] ?? 0) - mainSize) < 0.5 &&
        Math.abs((currentLayout[1] ?? 0) - panelSize) < 0.5
      ) {
        return undefined
      }
    }

    try {
      groupWithLayout.setLayout([mainSize, panelSize])
    } catch (error) {
      if (process.env.NODE_ENV !== "production") {
        console.warn("Failed to update side panel layout", error)
      }
    }

    return undefined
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

  // Keep ResizablePanelGroup mounted on desktop so opening/closing the side panel
  // never unmounts or remounts the main view children.
  const desktopLayout = (
    <div className={cn("flex flex-col h-full overflow-hidden", rootClassName)}>
      <ResizablePanelGroup
        ref={panelGroupRef}
        direction="horizontal"
        className="flex-1 min-h-0"
        onLayout={handlePanelResize}
      >
        <ResizablePanel
          defaultSize={isPanelOpen ? 100 - effectiveSidePanelWidth : 100}
          minSize={20}
          maxSize={isPanelOpen ? 100 - SIDE_PANEL_WIDTH_MIN : 100}
        >
          <div className={cn("h-full", contentClasses)}>{children}</div>
        </ResizablePanel>
        <ResizableHandle
          withHandle={false}
          onDragging={handleDraggingChange}
          className={isPanelOpen ? undefined : "hidden"}
        />
        <ResizablePanel
          defaultSize={isPanelOpen ? effectiveSidePanelWidth : 0}
          minSize={isPanelOpen ? SIDE_PANEL_WIDTH_MIN : 0}
          maxSize={isPanelOpen ? SIDE_PANEL_WIDTH_MAX : 0}
          className={isPanelOpen ? undefined : "hidden"}
        >
          <div className="h-full">{isPanelOpen ? renderSidePanel("resizable") : null}</div>
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  )

  return desktopLayout
}
