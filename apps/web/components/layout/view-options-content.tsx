"use client"

import type React from "react"
import { useAtomValue, useSetAtom } from "jotai"
import { VIEW_CONFIG_OPTIONS } from "@tasktrove/constants"
import {
  currentViewAtom,
  currentViewStateAtom,
  setViewOptionsAtom,
} from "@tasktrove/atoms/ui/views"
import { showTaskPanelAtom } from "@tasktrove/atoms/ui/dialogs"

import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import {
  Settings2,
  SidebarOpen,
  Minimize2,
  CheckSquare,
  AlertTriangle,
  Archive,
} from "lucide-react"
import { HelpPopover } from "@/components/ui/help-popover"
import { useTranslation } from "@tasktrove/i18n"

interface ViewOptionsContentProps {
  onAdvancedSearch?: () => void
}

export function ViewOptionsContent({ onAdvancedSearch }: ViewOptionsContentProps) {
  void onAdvancedSearch // Mark as intentionally unused
  // Translation setup
  const { t } = useTranslation("layout")

  const currentView = useAtomValue(currentViewAtom)
  const viewState = useAtomValue(currentViewStateAtom)
  const showTaskPanel = useAtomValue(showTaskPanelAtom)
  const setViewOptions = useSetAtom(setViewOptionsAtom)

  const getViewConfig = (view: string) => {
    switch (view) {
      case "today":
        return VIEW_CONFIG_OPTIONS.today
      case "inbox":
        return VIEW_CONFIG_OPTIONS.inbox
      case "upcoming":
        return VIEW_CONFIG_OPTIONS.upcoming
      case "recent":
        return VIEW_CONFIG_OPTIONS.recent
      case "completed":
        return VIEW_CONFIG_OPTIONS.completed
      case "all":
        return VIEW_CONFIG_OPTIONS.all
      case "calendar":
        return VIEW_CONFIG_OPTIONS.calendar
      default:
        return {
          calendarDisabled: false,
          showCompletedDisabled: false,
        }
    }
  }

  const viewConfig = getViewConfig(currentView)

  const isShowCompletedDisabled = () => {
    return viewConfig.showCompletedDisabled
  }

  return (
    <>
      {/* Header */}
      <div className="flex items-center gap-2 pb-3 border-b">
        <Settings2 className="h-5 w-5" />
        <h3 className="text-lg font-semibold text-foreground">
          {t("viewOptions.title", "View Options")}
        </h3>
        <HelpPopover
          title={t("viewOptions.title", "View Options")}
          content={
            <div className="space-y-3">
              <p>
                {t(
                  "viewOptions.help.description",
                  "Customize how you view and organize your tasks:",
                )}
              </p>
              <ul className="list-disc pl-4 space-y-1">
                <li>
                  <strong>{t("viewOptions.help.displayOptions.label", "Display Options:")}</strong>{" "}
                  {t(
                    "viewOptions.help.displayOptions.description",
                    "Toggle completed tasks, side panel, and compact view",
                  )}
                </li>
                <li>
                  <strong>{t("viewOptions.help.sortFilter.label", "Sort & Filter:")}</strong>{" "}
                  {t(
                    "viewOptions.help.sortFilter.description",
                    "Organize tasks by priority, due date, or other criteria",
                  )}
                </li>
              </ul>
              <div className="mt-3 p-2 bg-muted rounded-md">
                <p className="text-sm text-muted-foreground">
                  <strong>{t("viewOptions.help.tip.label", "Tip:")}</strong>{" "}
                  {t(
                    "viewOptions.help.tip.description",
                    "Your view preferences are saved per route and will persist between sessions.",
                  )}
                </p>
              </div>
            </div>
          }
          align="start"
        />
      </div>
      <div className="space-y-4 pt-4">
        {/* Display Options Section */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Label className="text-sm font-medium">
              {t("viewOptions.displayOptions.label", "Display Options")}
            </Label>
            <HelpPopover
              title={t("viewOptions.displayOptions.label", "Display Options")}
              content={
                <div className="space-y-3">
                  <p>
                    {t(
                      "viewOptions.displayOptions.help.description",
                      "Control what's visible in your task view:",
                    )}
                  </p>
                  <ul className="list-disc pl-4 space-y-1">
                    <li>
                      <strong>
                        {t("viewOptions.displayOptions.completed.label", "Completed Tasks:")}
                      </strong>{" "}
                      {t(
                        "viewOptions.displayOptions.completed.description",
                        "Show or hide tasks that have been completed",
                      )}
                    </li>
                    <li>
                      <strong>
                        {t("viewOptions.displayOptions.archived.label", "Archived Tasks:")}
                      </strong>{" "}
                      {t(
                        "viewOptions.displayOptions.archived.description",
                        "Show or hide tasks you've archived",
                      )}
                    </li>
                    <li>
                      <strong>
                        {t("viewOptions.displayOptions.overdue.label", "Overdue Tasks:")}
                      </strong>{" "}
                      {t(
                        "viewOptions.displayOptions.overdue.description",
                        "Show or hide tasks that are past their due date",
                      )}
                    </li>
                    <li>
                      <strong>
                        {t("viewOptions.displayOptions.sidePanel.label", "Side Panel:")}
                      </strong>{" "}
                      {t(
                        "viewOptions.displayOptions.sidePanel.description",
                        "Toggle the side panel for additional task details",
                      )}
                    </li>
                    <li>
                      <strong>
                        {t("viewOptions.displayOptions.compact.label", "Compact View:")}
                      </strong>{" "}
                      {t(
                        "viewOptions.displayOptions.compact.description",
                        "Use a more condensed layout to fit more tasks on screen",
                      )}
                    </li>
                  </ul>
                  <div className="mt-3 p-2 bg-muted rounded-md">
                    <p className="text-sm text-muted-foreground">
                      💡{" "}
                      {t(
                        "viewOptions.displayOptions.help.tip",
                        "Tip: These settings are saved per view and will persist between sessions",
                      )}
                    </p>
                  </div>
                </div>
              }
            />
          </div>

          <div className="flex items-center justify-between">
            <Label htmlFor="show-completed" className="text-sm font-medium flex items-center gap-2">
              <CheckSquare className="h-3 w-3" />
              {t("viewOptions.displayOptions.completed.title", "Completed Tasks")}
            </Label>
            <Switch
              id="show-completed"
              checked={viewState.showCompleted}
              onCheckedChange={(checked) => setViewOptions({ showCompleted: checked })}
              disabled={isShowCompletedDisabled()}
              className="cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between">
            <Label htmlFor="show-archived" className="text-sm font-medium flex items-center gap-2">
              <Archive className="h-3 w-3" />
              {t("viewOptions.displayOptions.archived.title", "Archived Tasks")}
            </Label>
            <Switch
              id="show-archived"
              checked={viewState.showArchived ?? false}
              onCheckedChange={(checked) => setViewOptions({ showArchived: checked })}
              className="cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between">
            <Label htmlFor="show-overdue" className="text-sm font-medium flex items-center gap-2">
              <AlertTriangle className="h-3 w-3" />
              {t("viewOptions.displayOptions.overdue.title", "Overdue Tasks")}
            </Label>
            <Switch
              id="show-overdue"
              checked={viewState.showOverdue}
              onCheckedChange={(checked) => setViewOptions({ showOverdue: checked })}
              className="cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between">
            <Label
              htmlFor="show-side-panel"
              className="text-sm font-medium flex items-center gap-2"
            >
              <SidebarOpen className="h-3 w-3" />
              {t("viewOptions.displayOptions.sidePanel.title", "Side Panel")}
            </Label>
            <Switch
              id="show-side-panel"
              checked={showTaskPanel || viewState.showSidePanel}
              onCheckedChange={(checked) => setViewOptions({ showSidePanel: checked })}
              className="cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between">
            <Label htmlFor="compact-view" className="text-sm font-medium flex items-center gap-2">
              <Minimize2 className="h-3 w-3" />
              {t("viewOptions.displayOptions.compact.title", "Compact View")}
            </Label>
            <Switch
              id="compact-view"
              checked={viewState.compactView}
              onCheckedChange={(checked) => setViewOptions({ compactView: checked })}
              className="cursor-pointer"
            />
          </div>
        </div>
      </div>
    </>
  )
}
