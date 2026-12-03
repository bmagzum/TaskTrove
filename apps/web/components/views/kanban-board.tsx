"use client"

import React from "react"
import { SelectionToolbar } from "@/components/task/selection-toolbar"
import { ProjectViewToolbar } from "@/components/task/project-view-toolbar"
import { Section } from "@/components/task/section"
import { TaskViewSidePanelLayout } from "@/components/task/task-view-side-panel-layout"
import type { Project } from "@tasktrove/types/core"

interface KanbanBoardProps {
  project?: Project
}

export const KanbanBoard = React.memo(function KanbanBoard({ project }: KanbanBoardProps) {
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
          <div
            className={`pb-3 flex flex-col sm:flex-row gap-2 h-full min-h-0 ${(project?.sections.length || 0) <= 1 ? "" : "sm:min-w-max"}`}
          >
            {project?.sections.map((section, index) => (
              <Section
                key={section.id}
                variant="kanban"
                isCollapsible={false}
                sectionId={section.id}
                projectId={project.id}
                droppableId={`kanban-${project.id}-section-${index}`}
                wrapperClassName="w-full sm:w-[280px] sm:shrink-0 h-full my-1 flex flex-col rounded-lg border bg-muted dark:bg-background min-h-0 overflow-hidden [contain:layout_style]"
              />
            ))}
          </div>
        </div>
      </div>
    </TaskViewSidePanelLayout>
  )
})
