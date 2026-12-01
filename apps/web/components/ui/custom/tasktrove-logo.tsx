import React from "react"
import { cn } from "@/lib/utils"
import { useHalloween } from "@/app/contexts/halloween-context"

interface TaskTroveLogoProps {
  className?: string
  size?: "sm" | "md" | "lg"
  badge?: React.ReactNode
}

const SIZE_CLASSES = {
  sm: "text-xl",
  md: "text-2xl",
  lg: "text-3xl",
} as const

export const getLogoFontStyle = () =>
  cn(
    "font-semibold tracking-[0.4em] text-sidebar-foreground uppercase",
    "transition-colors duration-200",
    "hover:text-primary",
    "hover:[text-shadow:0.5px_0_0_currentColor]",
  )

export const getLogoUnderlineStyle = () =>
  cn(
    "relative pb-1",
    "after:content-[''] after:absolute after:bottom-0 after:left-0 after:right-[0.4em] after:h-[1px]",
    "after:bg-sidebar-foreground/30 after:transition-all after:duration-200",
    "hover:after:bg-primary hover:after:h-[2px]",
  )

export function TaskTroveLogo({ className, size = "md", badge }: TaskTroveLogoProps) {
  const { isHalloweenEnabled } = useHalloween()

  // 🎃 Replace "O" with pumpkin emoji when Halloween theme is enabled
  const displayText = isHalloweenEnabled ? "TaskTr🎃ve" : "TaskTrove"

  return (
    <h1
      className={cn(
        "cursor-default flex flex-col items-center gap-2",
        SIZE_CLASSES[size],
        className,
      )}
    >
      <span className={cn(getLogoFontStyle(), getLogoUnderlineStyle())}>{displayText}</span>
      {badge}
    </h1>
  )
}
