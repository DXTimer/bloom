import { useCallback, useEffect, useRef } from 'react'
import { PROJECT_GROUP_HEADER_DRAG_THRESHOLD_PX as THRESHOLD } from '../worktree-list/drag/project-group-header-drag-contract'

export type BotPress = { id: string; x: number; y: number; pointerId: number; pointerType: string }

/** Watches a press on a bot's row until it is let go, or has moved far enough to be a drag. */
export function useBotPress(
  onMoved: (press: BotPress, now: PointerEvent) => void
): (press: BotPress) => void {
  const latest = useRef(onMoved)
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => {
    latest.current = onMoved
  })
  useEffect(() => () => stop.current?.(), [])
  return useCallback((press) => {
    stop.current?.()
    const ending = new AbortController()
    const end = (): void => ending.abort()
    stop.current = end
    const { signal } = ending
    const onMove = (event: PointerEvent): void => {
      if (event.pointerId !== press.pointerId) {
        return
      }
      if ((event.buttons & 1) === 0) {
        end()
      } else if (Math.hypot(event.clientX - press.x, event.clientY - press.y) >= THRESHOLD) {
        end()
        latest.current(press, event)
      }
    }
    window.addEventListener('pointermove', onMove, { signal })
    window.addEventListener('pointerup', end, { signal })
    window.addEventListener('pointercancel', end, { signal })
    window.addEventListener('blur', end, { signal })
  }, [])
}
