"use client"

import React from "react"
import { useAtomValue } from "jotai"
import { selectAtom } from "jotai/utils"
import { projectAtoms } from "@tasktrove/atoms/core/projects"
import { filteredTasksAtom } from "@tasktrove/atoms/ui/filtered-tasks"
import { currentViewAtom, currentViewStateAtom } from "@tasktrove/atoms/ui/views"
import { currentRouteContextAtom } from "@tasktrove/atoms/ui/navigation"
import { INBOX_PROJECT_ID } from "@tasktrove/types/constants"
import type { Project } from "@tasktrove/types/core"
import type { VoiceCommand } from "@tasktrove/types/voice-commands"
import { KanbanBoard } from "@/components/views/kanban-board"
import { CalendarView } from "@/components/views/calendar-view"
import { PermissionChecker } from "@/components/startup/permission-checker"
import { TodayView } from "@/components/views/today-view"
import { StandardTaskListView } from "@/components/views/task-list-view"
import { TaskViewSidePanelLayout } from "@/components/task/task-view-side-panel-layout"

interface MainContentProps {
  onVoiceCommand: (command: VoiceCommand) => void
}

const mainContentViewModeAtom = selectAtom(currentViewStateAtom, (state) => state.viewMode)

export function MainContent({ onVoiceCommand }: MainContentProps): React.ReactElement {
  // TODO: Implement voice command functionality
  void onVoiceCommand // Mark as intentionally used for future implementation

  const currentView = useAtomValue(currentViewAtom)
  const viewMode = useAtomValue(mainContentViewModeAtom)
  const routeContext = useAtomValue(currentRouteContextAtom)
  const filteredTasks = useAtomValue(filteredTasksAtom)
  const allProjects = useAtomValue(projectAtoms.derived.allProjects)

  const currentProjectId = routeContext.routeType === "project" ? routeContext.viewId : null

  const getProjectForView = (): Project | undefined => {
    if (routeContext.routeType === "project" && currentProjectId) {
      return allProjects.find((p: Project) => p.id === currentProjectId)
    }
    if (currentView === "inbox") {
      return allProjects.find((p: Project) => p.id === INBOX_PROJECT_ID)
    }
    return undefined
  }

  const renderContent = () => {
    if (currentView === "calendar") {
      return <CalendarView tasks={filteredTasks} onDateClick={() => {}} />
    }

    const projectForView = getProjectForView()

    if (viewMode === "kanban") {
      return <KanbanBoard project={projectForView} />
    }

    if (viewMode === "calendar") {
      return <CalendarView tasks={filteredTasks} onDateClick={() => {}} project={projectForView} />
    }

    const listContent = currentView === "today" ? <TodayView /> : <StandardTaskListView />

    return (
      <TaskViewSidePanelLayout contentWrapperClassName="overflow-auto" applyContentPadding>
        {listContent}
      </TaskViewSidePanelLayout>
    )
  }

  return (
    <div className="flex-1 flex flex-col h-full">
      <PermissionChecker />
      <div className="flex-1 flex flex-col h-full">{renderContent()}</div>
    </div>
  )
}
