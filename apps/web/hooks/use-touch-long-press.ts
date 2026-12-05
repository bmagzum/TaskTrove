"use client"

import { useCallback, useEffect, useRef } from "react"
import type React from "react"

interface UseTouchLongPressOptions {
  onLongPress: () => void
  delayMs?: number
  moveThresholdPx?: number
}

/**
 * Triggers `onLongPress` after a steady touch hold (`delayMs`, default 500ms)
 * while cancelling on scroll movement (`> moveThresholdPx`) and suppressing
 * the trailing synthetic click so mobile navigation does not fire.
 */
export function useTouchLongPress({
  onLongPress,
  delayMs = 500,
  moveThresholdPx = 10,
}: UseTouchLongPressOptions) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const startPointRef = useRef<{ x: number; y: number } | null>(null)
  const suppressNextClickRef = useRef(false)
  const onLongPressRef = useRef(onLongPress)
  onLongPressRef.current = onLongPress

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  useEffect(() => clearTimer, [clearTimer])

  const onTouchStart = useCallback(
    (e: React.TouchEvent) => {
      if (e.touches.length !== 1) {
        clearTimer()
        startPointRef.current = null
        return
      }
      const touch = e.touches[0]
      if (!touch) return
      clearTimer()
      suppressNextClickRef.current = false
      startPointRef.current = { x: touch.clientX, y: touch.clientY }
      timerRef.current = setTimeout(() => {
        timerRef.current = null
        startPointRef.current = null
        suppressNextClickRef.current = true
        onLongPressRef.current()
      }, delayMs)
    },
    [clearTimer, delayMs],
  )

  const onTouchMove = useCallback(
    (e: React.TouchEvent) => {
      if (timerRef.current === null || !startPointRef.current) return
      const touch = e.touches[0]
      if (!touch) return
      const dx = touch.clientX - startPointRef.current.x
      const dy = touch.clientY - startPointRef.current.y
      if (Math.hypot(dx, dy) > moveThresholdPx) {
        clearTimer()
        startPointRef.current = null
      }
    },
    [clearTimer, moveThresholdPx],
  )

  const onTouchEnd = useCallback(
    (e: React.TouchEvent) => {
      clearTimer()
      startPointRef.current = null
      if (suppressNextClickRef.current) {
        e.preventDefault()
      }
    },
    [clearTimer],
  )

  const onTouchCancel = useCallback(() => {
    clearTimer()
    startPointRef.current = null
    suppressNextClickRef.current = false
  }, [clearTimer])

  const onClickCapture = useCallback((e: React.MouseEvent) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false
      e.preventDefault()
      e.stopPropagation()
    }
  }, [])

  return {
    onTouchStart,
    onTouchMove,
    onTouchEnd,
    onTouchCancel,
    onClickCapture,
  }
}
