"use client"

import React, { useState } from "react"
import { LogOut, Settings, User, AlertTriangle } from "lucide-react"
import { signOut } from "next-auth/react"
import { toast } from "@/lib/toast"
import { useAtomValue, useSetAtom } from "jotai"
import { SidebarMenu, SidebarMenuItem } from "@/components/ui/custom/sidebar"
import { useTranslation } from "@tasktrove/i18n"
import { userAtom } from "@tasktrove/atoms/data/base/atoms"
import { openSettingsDialogAtom, openUserProfileDialogAtom } from "@tasktrove/atoms/ui/dialogs"
import { LogoutConfirmDialog } from "@/components/dialogs/logout-confirm-dialog"
import { refreshBrowser } from "@tasktrove/dom-utils"
import { UserAvatar } from "@/components/ui/custom/user-avatar"
import { RoleBadge } from "@/components/navigation/role-badge"
import { isMobileApp } from "@/lib/utils/env"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

interface ContextMenuItem {
  icon: React.ComponentType<{ className?: string }>
  label: string
  onClick?: () => void
  comingSoon?: boolean
  iconClassName?: string
  itemClassName?: string
}

export type NavUserIssue = {
  label: string
  description?: string
  variant?: "warning" | "destructive" | "info"
  linkHref?: string
  linkLabel?: string
  details?: string
}

export type NavUserMenuItem = ContextMenuItem

type NavUserProps = {
  /** Optional override for sign-out handling (e.g., mobile clears stored tokens). */
  onSignOut?: () => Promise<void> | void
  /** Optional issue banner shown via alert icon + badge on the user row. */
  issue?: NavUserIssue | NavUserIssue[] | null
  /** Optional extra action items to prepend to the inline icon buttons. */
  extraMenuItems?: ContextMenuItem[]
  /** Optional corner badge rendered on the avatar. */
  cornerBadge?: React.ReactNode
}

export function NavUser({ onSignOut, issue, extraMenuItems, cornerBadge }: NavUserProps = {}) {
  const { t } = useTranslation("navigation")

  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false)
  const [issueDialogOpen, setIssueDialogOpen] = useState(false)
  const [issueDialogIssue, setIssueDialogIssue] = useState<NavUserIssue | null>(null)
  const openSettingsDialog = useSetAtom(openSettingsDialogAtom)
  const openUserProfileDialog = useSetAtom(openUserProfileDialogAtom)

  const user = useAtomValue(userAtom)

  const issues = Array.isArray(issue) ? issue.filter(Boolean) : issue ? [issue] : []
  const primaryIssue = issues[0]
  const issueTone = primaryIssue?.variant ?? "warning"
  const getIssueBadgeClass = (variant: NavUserIssue["variant"]) =>
    variant === "destructive"
      ? "bg-destructive text-destructive-foreground"
      : variant === "info"
        ? "bg-blue-500 text-white"
        : "bg-amber-500 text-white"
  const getIssueIconClass = (variant: NavUserIssue["variant"]) =>
    variant === "destructive"
      ? "text-destructive"
      : variant === "info"
        ? "text-blue-500"
        : "text-amber-500"
  const issueBadgeClass = getIssueBadgeClass(issueTone)

  const issueBadge = primaryIssue ? (
    <span
      className={`absolute -right-1 -top-1 inline-flex min-h-4 min-w-4 items-center justify-center rounded-full border border-background px-1 text-[10px] font-bold leading-none shadow-sm ${issueBadgeClass}`}
    >
      !
    </span>
  ) : null
  const triggerBadge = cornerBadge ?? issueBadge

  const handleSignOut = () => {
    setLogoutDialogOpen(true)
  }

  const handleConfirmLogout = async () => {
    if (onSignOut) {
      await onSignOut()
      return
    }

    await signOut({ redirect: false }) // disable redirect to avoid redirecting to wrong URL behind reverse proxy: https://github.com/nextauthjs/next-auth/issues/10928
    toast.success("Signed out")
    refreshBrowser()
  }

  const settingsLabel = t("userMenu.settings", "Settings")
  const editProfileLabel = t("userMenu.editProfile", "Edit Profile")
  const signOutLabel = t("userMenu.signOut", "Sign out")

  const actionItems: ContextMenuItem[] = [
    ...(extraMenuItems ?? []),
    {
      icon: Settings,
      label: settingsLabel,
      onClick: openSettingsDialog,
    },
    {
      icon: User,
      label: editProfileLabel,
      onClick: openUserProfileDialog,
    },
    {
      icon: LogOut,
      label: signOutLabel,
      onClick: handleSignOut,
    },
  ]

  const userRow = isMobileApp() ? (
    <div className="relative">
      <button
        type="button"
        onClick={openSettingsDialog}
        aria-label={settingsLabel}
        title={settingsLabel}
        className="flex items-center justify-center cursor-pointer"
      >
        <UserAvatar username={user.username} avatar={user.avatar} size={8} showInitials={true} />
      </button>
      {triggerBadge}
    </div>
  ) : (
    <div
      data-testid="nav-user-row"
      className={cn(
        "group/user flex w-full items-center gap-2 rounded-md p-2 text-left text-sm transition-colors",
        "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
        "group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0",
      )}
    >
      <div className="relative flex-shrink-0">
        <UserAvatar
          username={user.username}
          avatar={user.avatar}
          size="sm"
          showInitials={true}
          className="ring-2 ring-background"
        />
        {triggerBadge}
      </div>

      <div className="flex flex-1 items-center gap-1.5 min-w-0 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
        <span className="truncate font-semibold">{user.username}</span>
        <RoleBadge user={user} />
      </div>

      <div
        data-testid="nav-user-actions"
        className={cn(
          "ml-auto flex items-center gap-0.5 shrink-0 transition-opacity",
          "opacity-0 pointer-events-none",
          "group-hover/user:opacity-100 group-hover/user:pointer-events-auto",
          "focus-within:opacity-100 focus-within:pointer-events-auto",
          "max-sm:opacity-100 max-sm:pointer-events-auto",
          "group-data-[collapsible=icon]:hidden",
        )}
      >
        {primaryIssue && (
          <button
            type="button"
            onClick={() => {
              setIssueDialogIssue(primaryIssue)
              setIssueDialogOpen(true)
            }}
            aria-label={primaryIssue.label}
            title={
              primaryIssue.description
                ? `${primaryIssue.label}: ${primaryIssue.description}`
                : primaryIssue.label
            }
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-background/80 hover:text-foreground transition-colors cursor-pointer"
          >
            <AlertTriangle
              className={cn("h-4 w-4", getIssueIconClass(primaryIssue.variant ?? "warning"))}
            />
          </button>
        )}
        {actionItems.map((item, index) => {
          const Icon = item.icon
          return (
            <button
              key={`${item.label}-${index}`}
              type="button"
              onClick={item.comingSoon ? undefined : item.onClick}
              disabled={item.comingSoon}
              aria-label={item.label}
              title={item.label}
              className={cn(
                "inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-background/80 hover:text-foreground transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
                item.itemClassName,
              )}
            >
              <Icon className={cn("h-4 w-4", item.iconClassName)} />
            </button>
          )
        })}
      </div>
    </div>
  )

  return (
    <>
      {isMobileApp() ? (
        <SidebarMenu className="items-center">
          <SidebarMenuItem>{userRow}</SidebarMenuItem>
        </SidebarMenu>
      ) : (
        userRow
      )}

      {issueDialogIssue && (
        <Dialog open={issueDialogOpen} onOpenChange={setIssueDialogOpen}>
          <DialogContent className="max-w-xl">
            <DialogHeader>
              <DialogTitle>{issueDialogIssue.label}</DialogTitle>
            </DialogHeader>
            {issueDialogIssue.description && (
              <p className="text-sm text-muted-foreground whitespace-pre-line">
                {issueDialogIssue.description}
              </p>
            )}
            {issueDialogIssue.details && (
              <pre className="max-h-[60vh] whitespace-pre-wrap rounded-md bg-muted p-3 text-xs text-foreground">
                {issueDialogIssue.details}
              </pre>
            )}
            {issueDialogIssue.linkHref && (
              <a
                className="text-xs font-semibold text-primary hover:underline"
                href={issueDialogIssue.linkHref}
                target="_blank"
                rel="noreferrer"
              >
                {issueDialogIssue.linkLabel ?? "View guide"}
              </a>
            )}
          </DialogContent>
        </Dialog>
      )}
      <LogoutConfirmDialog
        open={logoutDialogOpen}
        onOpenChange={setLogoutDialogOpen}
        onConfirm={handleConfirmLogout}
      />
    </>
  )
}
