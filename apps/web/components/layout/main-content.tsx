"use client"

import React from "react"
import { useAtomValue } from "jotai"
import { currentViewAtom } from "@tasktrove/atoms/ui/views"
import type { VoiceCommand } from "@tasktrove/types/voice-commands"
import { PermissionChecker } from "@/components/startup/permission-checker"
import { TodayView } from "@/components/views/today-view"
import { StandardTaskListView } from "@/components/views/task-list-view"
import { TaskViewSidePanelLayout } from "@/components/task/task-view-side-panel-layout"

interface MainContentProps {
  onVoiceCommand: (command: VoiceCommand) => void
}

export function MainContent({ onVoiceCommand }: MainContentProps): React.ReactElement {
  // TODO: Implement voice command functionality
  void onVoiceCommand // Mark as intentionally used for future implementation

  const currentView = useAtomValue(currentViewAtom)

  const listContent = currentView === "today" ? <TodayView /> : <StandardTaskListView />

  return (
    <div className="flex-1 flex flex-col transition-all duration-300 h-full">
      <PermissionChecker />
      <div className="flex-1 flex flex-col h-full">
        <TaskViewSidePanelLayout contentWrapperClassName="overflow-auto" applyContentPadding>
          {listContent}
        </TaskViewSidePanelLayout>
      </div>
    </div>
  )
}
