import { useLayoutEffect, useState, type RefObject } from 'react'

/** YouTube asks for at least this, both ways. */
export const PLAYER_MIN_PAGE = 200
/** What the lists beside it keep. */
const LISTS_KEEP = { left: 320, right: 160 }

/** YouTube's own narrow layout fits from about this width; narrower, the page shows with smaller letters. */
export const PLAYER_PAGE_WIDTH = 556
/** The least room YouTube leaves for what stands around its video before it makes the video smaller. */
const AROUND_VIDEO = 169

/** So high that the video is as wide as the panel. */
export const defaultPageHeight = (width: number): number => {
  const page = Math.max(width, PLAYER_PAGE_WIDTH)
  const height = ((page * 9) / 16 + AROUND_VIDEO) * (width / page)
  return Math.max(PLAYER_MIN_PAGE, Math.ceil(height) + 1)
}

export type PlayerRoom = { width: number; height: number }

/** How wide the panel is, and how high it may be before the lists of its column get too short. */
export function usePlayerRoom(
  root: RefObject<HTMLElement | null>,
  side: 'left' | 'right'
): PlayerRoom | null {
  const [room, setRoom] = useState<PlayerRoom | null>(null)
  useLayoutEffect(() => {
    const panel = root.current
    const column = panel?.parentElement
    if (!panel || !column) {
      return
    }
    // Its fixed neighbours; what stretches is a list.
    const neighbours = (): HTMLElement[] =>
      [...column.children].filter(
        (each): each is HTMLElement =>
          each instanceof HTMLElement && each !== panel && each.matches('[data-look-panel]')
      )
    const gap = Number.parseFloat(getComputedStyle(column).rowGap) || 0
    const measure = (): void => {
      const taken = neighbours().reduce((sum, each) => sum + each.offsetHeight + gap, 0)
      const next = {
        width: panel.clientWidth,
        height: column.clientHeight - taken - gap - LISTS_KEEP[side]
      }
      setRoom((before) =>
        before && before.width === next.width && before.height === next.height ? before : next
      )
    }
    const sizes = new ResizeObserver(measure)
    const watch = (): void => {
      sizes.disconnect()
      for (const each of [column, panel, ...neighbours()]) {
        sizes.observe(each)
      }
      measure()
    }
    watch()
    const children = new MutationObserver(watch)
    children.observe(column, { childList: true })
    return () => {
      sizes.disconnect()
      children.disconnect()
    }
  }, [root, side])
  return room
}
