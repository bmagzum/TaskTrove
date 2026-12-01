"use client"

import * as React from "react"
import * as CheckboxPrimitive from "@radix-ui/react-checkbox"
import { CheckIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { getPriorityColor } from "@/lib/color-utils"

type TaskCheckboxProps = React.ComponentProps<typeof CheckboxPrimitive.Root> & {
  indicatorClassName?: string
  priority?: number
  hasDescription?: boolean
  compact?: boolean
}

const PRIORITY_CHECKBOX_COLORS: Record<string, { root: string; indicator: string }> = {
  "text-red-500": {
    root: cn(
      "border-red-500 text-red-500",
      "hover:border-red-500",
      "hover:bg-red-500/10",
      "data-[state=checked]:bg-red-500/15",
      "data-[state=checked]:border-red-500",
      "focus-visible:ring-2",
      "focus-visible:ring-red-500/40",
    ),
    indicator: "text-red-500",
  },
  "text-orange-500": {
    root: cn(
      "border-orange-500 text-orange-500",
      "hover:border-orange-500",
      "hover:bg-orange-500/10",
      "data-[state=checked]:bg-orange-500/15",
      "data-[state=checked]:border-orange-500",
      "focus-visible:ring-2",
      "focus-visible:ring-orange-500/40",
    ),
    indicator: "text-orange-500",
  },
  "text-blue-500": {
    root: cn(
      "border-blue-500 text-blue-500",
      "hover:border-blue-500",
      "hover:bg-blue-500/10",
      "data-[state=checked]:bg-blue-500/15",
      "data-[state=checked]:border-blue-500",
      "focus-visible:ring-2",
      "focus-visible:ring-blue-500/40",
    ),
    indicator: "text-blue-500",
  },
}

const DEFAULT_COLOR_CLASSES = cn(
  "border-muted-foreground/70 text-muted-foreground/70",
  "hover:border-primary hover:text-primary",
  "hover:bg-accent/30",
  "data-[state=checked]:bg-primary/30",
  "data-[state=checked]:border-primary",
  "data-[state=checked]:text-primary-foreground",
  "focus-visible:ring-2",
  "focus-visible:ring-ring/50",
)

function TaskCheckbox({
  className,
  indicatorClassName,
  priority,
  hasDescription = false,
  compact = false,
  ...props
}: TaskCheckboxProps) {
  const priorityColorKey = typeof priority === "number" ? getPriorityColor(priority) : undefined
  const priorityClasses = priorityColorKey ? PRIORITY_CHECKBOX_COLORS[priorityColorKey] : undefined
  const isChecked = props.checked === true

  return (
    <CheckboxPrimitive.Root
      data-slot="task-checkbox"
      className={cn(
        // Base styles with transparent background
        "peer inline-flex items-center justify-center cursor-pointer flex-shrink-0 transition-all duration-200 outline-none",
        // Compact vs normal sizing
        compact ? "h-[13px] w-[13px]" : "h-[15px] w-[15px]",
        // Always use a rounded square box; inner glyph indicates a description/note
        "rounded-[5px]",
        // Border width baseline
        "border-[1.5px]",
        // Color styles - priority aware fallback
        priorityClasses?.root ?? DEFAULT_COLOR_CLASSES,
        // Disabled state
        "disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    >
      {hasDescription && !isChecked && (
        <svg
          data-slot="task-checkbox-note-glyph"
          aria-hidden="true"
          viewBox="0 0 10 10"
          className={cn("pointer-events-none", compact ? "h-[9px] w-[9px]" : "h-[10px] w-[10px]")}
          fill="none"
        >
          <line
            x1="2"
            y1="2.6"
            x2="8"
            y2="2.6"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <circle cx="2.3" cy="5.1" r="0.65" fill="currentColor" />
          <line
            x1="4.2"
            y1="5.1"
            x2="8"
            y2="5.1"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <circle cx="2.3" cy="7.5" r="0.65" fill="currentColor" />
          <line
            x1="4.2"
            y1="7.5"
            x2="8"
            y2="7.5"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </svg>
      )}
      <CheckboxPrimitive.Indicator
        data-slot="task-checkbox-indicator"
        className={cn(
          "flex items-center justify-center text-primary transition-none",
          priorityClasses?.indicator,
          indicatorClassName,
        )}
      >
        <CheckIcon className={compact ? "size-2 stroke-[3]" : "size-2.5 stroke-[3]"} />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}

export { TaskCheckbox }
