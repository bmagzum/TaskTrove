"use client"

import React, { useState } from "react"
import { ChevronsUpDown, LogOut, Settings, AlertTriangle } from "lucide-react"
import { signOut } from "next-auth/react"
import { toast } from "@/lib/toast"
import { useAtomValue, useSetAtom } from "jotai"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/custom/sidebar"
import { useTranslation } from "@tasktrove/i18n"
import { userAtom } from "@tasktrove/atoms/data/base/atoms"
import { openSettingsDialogAtom, openUserProfileDialogAtom } from "@tasktrove/atoms/ui/dialogs"
import { ComingSoonWrapper } from "@/components/ui/coming-soon-wrapper"
import { LogoutConfirmDialog } from "@/components/dialogs/logout-confirm-dialog"
import { refreshBrowser } from "@tasktrove/dom-utils"
import { UserAvatar } from "@/components/ui/custom/user-avatar"
import { RoleBadge } from "@/components/navigation/role-badge"
import { isMobileApp } from "@/lib/utils/env"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"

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
  /** Optional issue banner shown in the dropdown + badge on the trigger (mobile). */
  issue?: NavUserIssue | NavUserIssue[] | null
  /** Optional menu items to prepend to the default list. */
  extraMenuItems?: ContextMenuItem[]
  /** Optional corner badge rendered on the trigger (mobile). */
  cornerBadge?: React.ReactNode
}

export function NavUser({ onSignOut, issue, extraMenuItems, cornerBadge }: NavUserProps = {}) {
  // Translation setup
  const { t } = useTranslation("navigation")

  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false)
  const [issueDialogOpen, setIssueDialogOpen] = useState(false)
  const [issueDialogIssue, setIssueDialogIssue] = useState<NavUserIssue | null>(null)
  const openSettingsDialog = useSetAtom(openSettingsDialogAtom)
  const openUserProfileDialog = useSetAtom(openUserProfileDialogAtom)

  // Get user data from atom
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

  const issueBanner = issues.length ? (
    <>
      <DropdownMenuGroup>
        {issues.map((item, index) => (
          <DropdownMenuItem
            key={`${item.label}-${index}`}
            onSelect={(event) => event.preventDefault()}
            className="cursor-default focus:bg-background"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle
                className={`mt-0.5 h-4 w-4 ${getIssueIconClass(item.variant ?? "warning")}`}
              />
              <div className="space-y-1">
                <p className="text-sm font-semibold leading-tight">{item.label}</p>
                {item.description && (
                  <p className="text-xs leading-snug text-muted-foreground whitespace-pre-line">
                    {item.description}
                  </p>
                )}
                {item.details && (
                  <button
                    type="button"
                    className="text-xs font-semibold text-primary hover:underline"
                    onClick={() => {
                      setIssueDialogIssue(item)
                      setIssueDialogOpen(true)
                    }}
                  >
                    Details
                  </button>
                )}
                {item.linkHref && (
                  <a
                    className="text-xs font-semibold text-primary hover:underline"
                    href={item.linkHref}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {item.linkLabel ?? "View guide"}
                  </a>
                )}
              </div>
            </div>
          </DropdownMenuItem>
        ))}
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
    </>
  ) : null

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

  const visibleMenuItems: ContextMenuItem[] = extraMenuItems?.length ? [...extraMenuItems] : []

  const dropdownTrigger = isMobileApp() ? (
    <div className="relative">
      <button type="button" className="flex items-center justify-center">
        <UserAvatar username={user.username} avatar={user.avatar} size={8} showInitials={true} />
      </button>
      {triggerBadge}
    </div>
  ) : (
    <SidebarMenuButton
      size="lg"
      className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
    >
      <UserAvatar
        username={user.username}
        avatar={user.avatar}
        size="sm"
        showInitials={true}
        className="ring-2 ring-background"
      />
      <div className="flex flex-1 items-center gap-1.5 text-left text-sm leading-tight">
        <span className="truncate font-semibold">{user.username}</span>
        <RoleBadge user={user} />
      </div>
      <ChevronsUpDown className="h-4 w-4 text-muted-foreground" />
    </SidebarMenuButton>
  )

  const dropdown = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{dropdownTrigger}</DropdownMenuTrigger>
      <DropdownMenuContent
        className="w-[--radix-dropdown-menu-trigger-width] min-w-56 rounded-lg"
        side={isMobileApp() ? "bottom" : "right"}
        align="end"
        sideOffset={4}
      >
        <DropdownMenuLabel className="p-0 font-normal">
          <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
            <div
              className="flex items-center gap-2 flex-1 cursor-pointer hover:bg-accent rounded p-1 transition-colors"
              onClick={openUserProfileDialog}
              title="Edit Profile"
            >
              <UserAvatar
                username={user.username}
                avatar={user.avatar}
                size="sm"
                showInitials={true}
                className="ring-2 ring-background"
              />
              <div className="grid text-left text-sm leading-tight">
                <span className="truncate font-semibold">{user.username}</span>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={openSettingsDialog}
                className="opacity-60 hover:opacity-100 transition-opacity rounded hover:bg-accent p-2"
                title={t("userMenu.settings", "Settings")}
              >
                <Settings className="h-4 w-4" />
              </button>
              <button
                onClick={handleSignOut}
                className="opacity-60 hover:opacity-100 transition-opacity rounded hover:bg-accent p-2"
                title={t("userMenu.signOut", "Sign out")}
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </DropdownMenuLabel>
        {(Boolean(issueBanner) || visibleMenuItems.length > 0) && <DropdownMenuSeparator />}
        {issueBanner}
        {visibleMenuItems.length > 0 && (
          <DropdownMenuGroup>
            {visibleMenuItems.map((item, index) => (
              <DropdownMenuItem
                key={index}
                onClick={item.comingSoon ? undefined : item.onClick}
                className={`cursor-pointer ${item.itemClassName ?? ""}`}
              >
                {item.comingSoon ? (
                  <ComingSoonWrapper
                    disabled={true}
                    featureName={item.label}
                    className="flex items-center w-full"
                  >
                    <item.icon className="mr-4 h-4 w-4" />
                    {item.label}
                  </ComingSoonWrapper>
                ) : (
                  <>
                    <item.icon className={`mr-2 h-4 w-4 ${item.iconClassName ?? ""}`} />
                    {item.label}
                  </>
                )}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )

  return (
    <>
      {isMobileApp() ? (
        <SidebarMenu className="items-center">
          <SidebarMenuItem>{dropdown}</SidebarMenuItem>
        </SidebarMenu>
      ) : (
        dropdown
      )}

      {issueDialogIssue?.details && (
        <Dialog open={issueDialogOpen} onOpenChange={setIssueDialogOpen}>
          <DialogContent className="max-w-xl">
            <DialogHeader>
              <DialogTitle>{issueDialogIssue.label}</DialogTitle>
            </DialogHeader>
            <pre className="max-h-[60vh] whitespace-pre-wrap rounded-md bg-muted p-3 text-xs text-foreground">
              {issueDialogIssue.details}
            </pre>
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
