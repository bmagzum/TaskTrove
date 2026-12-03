"use client"

import React from "react"
import { useSetAtom } from "jotai"
import { Plus } from "lucide-react"
import { useTranslation } from "@tasktrove/i18n"
import { openSectionDialogAtom } from "@tasktrove/atoms/ui/navigation"
import { INBOX_PROJECT_ID } from "@tasktrove/types/constants"
import { SelectionToolbar } from "@/components/task/selection-toolbar"
import { ProjectViewToolbar } from "@/components/task/project-view-toolbar"
import { Section } from "@/components/task/section"
import { TaskViewSidePanelLayout } from "@/components/task/task-view-side-panel-layout"
import type { Project } from "@tasktrove/types/core"

interface KanbanBoardProps {
  project?: Project
}

export const KanbanBoard = React.memo(function KanbanBoard({ project }: KanbanBoardProps) {
  const { t } = useTranslation("task")
  const openSectionDialog = useSetAtom(openSectionDialogAtom)
  const canAddSection = Boolean(project && project.id !== INBOX_PROJECT_ID)

  return (
    <TaskViewSidePanelLayout
      contentWrapperClassName="flex flex-col h-full min-h-0 overflow-hidden"
      applyContentPadding
    >
      <div className="flex flex-col h-full min-h-0">
        {/* Selection Toolbar */}
        <SelectionToolbar />

        {/* Filter Controls, Search Input and Add Task Button */}
        <ProjectViewToolbar />

        {/* Scrollable Kanban Columns */}
        <div className="flex-1 min-h-0 overflow-x-auto [contain:layout_style]">
          <div className="pb-3 flex flex-col sm:flex-row gap-2 h-full min-h-0 sm:min-w-full sm:w-max">
            {project?.sections.map((section, index) => (
              <Section
                key={section.id}
                variant="kanban"
                isCollapsible={false}
                sectionId={section.id}
                projectId={project.id}
                droppableId={`kanban-${project.id}-section-${index}`}
                wrapperClassName="w-full sm:flex-1 sm:min-w-[280px] h-full flex flex-col rounded-lg border bg-muted dark:bg-background min-h-0 overflow-hidden [contain:layout_style]"
              />
            ))}
            {canAddSection && project && (
              <button
                type="button"
                onClick={() => openSectionDialog({ projectId: project.id })}
                className="w-full sm:w-[280px] sm:shrink-0 h-11 sm:h-12 flex items-center justify-center gap-2 rounded-lg border border-dashed border-border/70 bg-muted/40 hover:bg-muted/80 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>{t("actions.addSection", "Add Section")}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </TaskViewSidePanelLayout>
  )
})
