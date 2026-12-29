import { useCallback, useLayoutEffect, useState, type RefObject } from 'react'
import type { useBotWindowScopedLists } from '@/components/bots/hosts/bot-window-scope'
import { useBotSidebarReorder } from '@/components/bots/sidebar/ordering/use-bot-sidebar-reorder'
import type {
  BotSidebarRowSelection,
  BotSidebarSelectionEntry
} from '@/components/bots/sidebar/ordering/use-bot-sidebar-selection'
import type { useBotSidebarList } from '@/components/bots/sidebar/use-bot-sidebar-list'

/** Blood has painted the new order by then. */
const SETTLES_MS = 60
const nothing = (): void => {}
/** Blood has no way yet to select several bots. */
const NO_ENTRIES: readonly BotSidebarSelectionEntry[] = []
const NO_SELECTION: BotSidebarRowSelection = {
  isMultiSelected: false,
  isBatchSelection: false,
  onSelectionGesture: () => false,
  onContextMenuSelect: () => NO_ENTRIES,
  onClearSelection: nothing
}
export const notSelected = (): BotSidebarRowSelection => NO_SELECTION
const SELECTION = { selectedEntries: NO_ENTRIES, clearSelection: nothing }

/** Orca's own drag of bots and folders, given what SidebarBotsSectionContent.tsx gives it. */
export function useBotListDrag(args: {
  list: ReturnType<typeof useBotSidebarList>
  holder: RefObject<HTMLDivElement | null>
  order: readonly string[]
  allEntries: ReturnType<typeof useBotWindowScopedLists>['allEntries']
  canReorder: boolean
  onDrag: (dragging: boolean) => void
}): {
  drag: ReturnType<typeof useBotSidebarReorder>
  dragging: boolean
  /** Orca's own list lies over Blood's during a drag, and until Blood shows what came of it. */
  lifted: boolean
  /** An effect: once a drag is over, does `then` and puts Orca's list away. */
  settle: (then: () => void) => (() => void) | undefined
} {
  const { list, holder, order, allEntries, canReorder, onDrag } = args
  const { arranged, entries, rows, grouped, pinned, layout } = list
  const drag = useBotSidebarReorder(
    entries,
    holder,
    canReorder,
    list.manual,
    list.showOrder,
    grouped ? { layout, rows, order, visibleEntries: arranged, ...SELECTION } : undefined,
    SELECTION,
    pinned ? allEntries : undefined,
    pinned?.listed
  )
  const dragging = drag.state.draggingGroupId !== null
  const [lifted, setLifted] = useState(false)
  if (dragging && !lifted) {
    setLifted(true)
  }
  useLayoutEffect(() => {
    onDrag(dragging)
    return () => onDrag(false)
  }, [dragging, onDrag])
  const settle = useCallback(
    (then: () => void) => {
      if (!lifted || dragging) {
        return undefined
      }
      const timer = setTimeout(() => {
        then()
        setLifted(false)
      }, SETTLES_MS)
      return () => clearTimeout(timer)
    },
    [dragging, lifted]
  )
  return { drag, dragging, lifted, settle }
}
