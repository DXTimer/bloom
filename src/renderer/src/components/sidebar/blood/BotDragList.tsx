import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type ReactNode,
  type RefObject
} from 'react'
import { flushSync } from 'react-dom'
import { FolderMinus } from 'lucide-react'
import { BotPinnedHeader } from '@/components/bots/folders/BotFolderRow'
import type { useBotWindowScopedLists } from '@/components/bots/hosts/bot-window-scope'
import { BotSidebarDragContext } from '@/components/bots/sidebar/ordering/BotSidebarDragFrame'
import { useBotSidebarReorder } from '@/components/bots/sidebar/ordering/use-bot-sidebar-reorder'
import type { useBotSidebarList } from '@/components/bots/sidebar/use-bot-sidebar-list'
import type { useReviewFolder } from '@/components/bots/sharing/use-review-folder'
import { useTranslate } from '@/i18n/use-translate'
import { WorktreeSidebarDropIndicator } from '../worktree-list/drag/WorktreeSidebarDropIndicator'
import type { BloodControl } from './blood-paint'
import type { BotPress } from './use-bot-press'
import { NOT_SELECTED } from './bot-not-selected'

type BotList = ReturnType<typeof useBotSidebarList>
export type BotDrag = ReturnType<typeof useBotSidebarReorder>
export type BotDragListHandle = {
  /** Gives Orca's drag the press Blood had, and where the pointer is by now. */
  start: (press: BotPress, now: PointerEvent) => void
}

/** Blood has painted the new order by then. */
const SETTLES_MS = 60
const OWN_ROW = '[data-worktree-card-surface], [data-bot-folder-header]'

/** Orca's own bot list over Blood's, there only while a bot or a folder is dragged. */
export function BotDragList({
  ref,
  list,
  order,
  allEntries,
  place,
  header,
  offset,
  onReview,
  onDrag,
  onEnd,
  rowOf
}: {
  ref: RefObject<BotDragListHandle | null>
  list: BotList
  order: readonly string[]
  allEntries: ReturnType<typeof useBotWindowScopedLists>['allEntries']
  place: { top: number; height: number }
  /** The Bots header Blood drew. */
  header: BloodControl | undefined
  /** How far Blood's list was scrolled when it came. */
  offset: number
  onReview: ReturnType<typeof useReviewFolder>
  onDrag: (dragging: boolean) => void
  /** Over; `by` is how far the drag scrolled the list. */
  onEnd: (by: number) => void
  rowOf: (entry: BotList['rows'][number], index: number, drag: BotDrag) => ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const holder = useRef<HTMLDivElement>(null)
  const { arranged, entries, rows, grouped, pinned, layout, savedPlaces } = list
  const drag = useBotSidebarReorder(
    entries,
    holder,
    true,
    list.manual,
    list.showOrder,
    grouped
      ? { layout, rows, order, visibleEntries: arranged, savedPlaces, ...NOT_SELECTED }
      : undefined,
    NOT_SELECTED,
    pinned ? allEntries : undefined,
    pinned?.listed,
    savedPlaces
  )
  const dragging = drag.state.draggingGroupId !== null
  const latest = useRef({ onEnd, offset })
  useLayoutEffect(() => {
    latest.current = { ...latest.current, onEnd }
  })
  useLayoutEffect(() => {
    holder.current?.scrollTo({ top: latest.current.offset, behavior: 'instant' })
  }, [])
  useLayoutEffect(() => {
    onDrag(dragging)
    return () => onDrag(false)
  }, [dragging, onDrag])
  useEffect(() => {
    if (dragging) {
      return undefined
    }
    const timer = setTimeout(() => {
      const { onEnd, offset } = latest.current
      onEnd((holder.current?.scrollTop ?? offset) - offset)
    }, SETTLES_MS)
    return () => clearTimeout(timer)
  }, [dragging])
  useImperativeHandle(ref, () => ({
    start: ({ id, x, y, pointerId, pointerType }, now) => {
      const row = holder.current
        ?.querySelector(`[data-bot-row="${CSS.escape(id)}"]`)
        ?.querySelector(OWN_ROW)
      const send = (type: string, clientX: number, clientY: number): void =>
        flushSync(() => {
          row?.dispatchEvent(
            new PointerEvent(type, {
              clientX,
              clientY,
              pointerId,
              pointerType,
              isPrimary: true,
              buttons: 1,
              bubbles: true,
              cancelable: true
            })
          )
        })
      send('pointerdown', x, y)
      send('pointermove', now.clientX, now.clientY)
    }
  }))
  return (
    <BotSidebarDragContext value={drag}>
      {header ? (
        // Orca's drag looks for this heading: a drop on it takes a bot out of its folder.
        <div
          data-sidebar-section-header="bots"
          className="absolute -z-10"
          style={{
            left: header.rect[0],
            top: header.rect[1],
            width: header.rect[2],
            height: header.rect[3]
          }}
        />
      ) : null}
      <div
        ref={holder}
        data-bot-sidebar-list=""
        // Blood's last row reaches into the pixel under a list that ends between two.
        className="bot-sidebar-scrollbar absolute inset-x-0 z-10 flex flex-col overflow-y-auto overscroll-y-contain bg-worktree-sidebar px-1 shadow-[0_1px_0_var(--worktree-sidebar)] [overflow-anchor:none]"
        style={place}
      >
        {pinned ? (
          <BotPinnedHeader list={list} onReview={(asked, isPin) => void onReview(asked, isPin)} />
        ) : null}
        <div data-bot-rows="" className="shrink-0">
          {rows.map((entry, index) => (
            <div
              key={entry.id}
              data-bot-row={entry.id}
              className={index > 0 && index === list.topCount ? 'pt-3' : undefined}
            >
              {rowOf(entry, index, drag)}
            </div>
          ))}
        </div>
        {dragging && grouped && drag.draggedKeys.some((key) => grouped.byKey.has(key)) ? (
          <div
            data-bot-no-folder=""
            className="sticky bottom-0 z-10 flex h-8 shrink-0 items-center justify-center gap-2 rounded-md border border-dashed border-worktree-sidebar-border bg-worktree-sidebar text-sm text-worktree-sidebar-foreground"
          >
            <FolderMinus className="size-4" />
            {t('bots.folders.none', 'No folder')}
          </div>
        ) : null}
        {!grouped && dragging && drag.dropIndicatorY !== null ? (
          <WorktreeSidebarDropIndicator y={drag.dropIndicatorY} />
        ) : null}
      </div>
    </BotSidebarDragContext>
  )
}
