import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject
} from 'react'
import { FolderMinus } from 'lucide-react'
import {
  LazyBotCreationDialog,
  LazyBotGroupMembersDialog
} from '@/components/bots/create/lazy-bot-dialogs'
import { useBotWindowScopedLists } from '@/components/bots/hosts/bot-window-scope'
import { BotFolderProvider } from '@/components/bots/folders/BotFolderProvider'
import { BotPinnedHeader } from '@/components/bots/folders/BotFolderRow'
import { unfoldBotFolder } from '@/components/bots/folders/bot-folder-storage'
import { useReviewFolder } from '@/components/bots/sharing/use-review-folder'
import { BotSidebarDragContext } from '@/components/bots/sidebar/ordering/BotSidebarDragFrame'
import { BotSidebarSearchHost } from '@/components/bots/sidebar/BotSidebarSearch'
import { useBotSidebarSearch } from '@/components/bots/sidebar/use-bot-sidebar-search'
import { useBotSidebarList } from '@/components/bots/sidebar/use-bot-sidebar-list'
import { useSidebarBotCreation } from '@/components/bots/sidebar/use-sidebar-bot-creation'
import { selectActiveBotGroupRoomId } from '@/lib/bot-group-catalog'
import { useBotsEnabled } from '@/lib/bot-catalog'
import { useKnownNoBot } from '@/lib/bot-known-no-bot'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { findBotGroupRoom, type BotGroup } from '#shared/bots/groups/bot-group'
import { BOTS_GROUP_KEY } from '#shared/sidebar-list/sections/group-keys'
import { folderWorkspaceKey } from '#shared/workspace/identity/workspace-scope'
import { sidebarSectionVisibility } from '../sidebar-section-visibility'
import { WorktreeSidebarDropIndicator } from '../worktree-list/drag/WorktreeSidebarDropIndicator'
import { selectSidebarCycleOrigin } from '../worktree-list/navigation/sidebar-keyboard-cycle-state'
import type { BloodMenuSubject } from './BloodMenu'
import type { BloodLook } from './blood-look'
import type { BloodControl } from './blood-paint'
import { BLOOD_TOLD, type BloodTold } from './blood-surface'
import { pressFold } from './bot-lines'
import { BloodBotRow } from './BloodBotRow'
import { NO_BOT_ROWS, useBotFeed, type BloodBotRows, type ShownBot } from './use-bot-feed'
import { ownRow, PINS_HEADER, reviewButton } from './bot-row-read'
import { notSelected, useBotListDrag } from './use-bot-list-drag'
import { scrollToRow, useBotInView } from './use-bot-in-view'
import { spotKey, useBotListPlace } from './use-bot-list-place'
import { useBotFolderActions, usePinKeys, type BotFolderActions } from './use-pin-keys'

export type BloodBotsHandle = {
  menuOf: (told: BloodTold) => BloodMenuSubject | null
  /** Puts Orca's own row where Blood drew it, and gives what opens its card. */
  cardTrigger: (control: BloodControl) => Element | null
  /** Takes hold of the row under a press, which Orca's own drag does. */
  grab: (control: BloodControl, press: GrabPoint) => void
  /** Moves the pin whose button has the focus. */
  pinKey: (row: BloodControl['row'], event: KeyboardEvent) => void
  /** Whether the click was for a bot. */
  answer: (told: BloodTold) => boolean
}

type GrabPoint = Pick<PointerEvent, 'clientX' | 'clientY' | 'pointerId' | 'pointerType'>

const ORIGIN_FIELDS = ['activeView', 'activeWorkspaceKey', 'activeWorktreeId'] as const
const nothing = (): void => {}
/** From the bots to the Threads header, blood/sidebar/sidebar.blood. */
const UNDER_BOTS = 21
const FIND_FIELD = 38
/** The button for a first bot, over folders that are left. */
const FIRST_BOT = 24
/** Between the pinned rows and the rest, BotSidebarVirtualRows.tsx. */
const UNDER_PINS = 12
type Props = {
  ref: RefObject<BloodBotsHandle | null>
  controls: readonly BloodControl[]
  /** The pictures are painted in these colors. */
  look: BloodLook
  /** Holds the buttons that stand for what Blood draws. */
  mirror: HTMLElement | null
  names: { bots: string; threads: string; findBot: string }
  scrollRows: (y: number, by: number) => void
  onRows: (rows: BloodBotRows) => void
  /** A row is being dragged, or no longer. */
  onDrag: (dragging: boolean) => void
}

/** The Bots section for Blood; nothing runs while that section is off. */
export function BloodBots(props: Props): React.JSX.Element | null {
  const enabled = useBotsEnabled()
  const shown = useAppStoreKey(
    'settings',
    (settings) => sidebarSectionVisibility(settings, enabled).bots
  )
  const { onRows } = props
  useEffect(() => (shown ? () => onRows(NO_BOT_ROWS) : undefined), [shown, onRows])
  return shown ? <BotRows {...props} /> : null
}

/** Folders are made from the + menu, which stands outside their provider. */
function FolderActions({ ref }: { ref: RefObject<BotFolderActions | null> }): null {
  const actions = useBotFolderActions()
  useImperativeHandle(ref, () => actions)
  return null
}

/** Orca's own bot rows, out of sight: Blood draws what they say, and a click there is a click here. */
function BotRows({
  ref,
  controls,
  look,
  mirror,
  names,
  scrollRows,
  onRows,
  onDrag
}: Props): React.JSX.Element {
  const holder = useRef<HTMLDivElement>(null)
  const open = useAppStoreKey('collapsedGroups', (groups) => !groups.has(BOTS_GROUP_KEY))
  const roomId = useAppStore(selectActiveBotGroupRoomId)
  const origin = useAppStoreFields(ORIGIN_FIELDS, selectSidebarCycleOrigin)
  const activeId = roomId === null ? origin : null
  const { allBots, bots, groups, savedEntries, allEntries, order } = useBotWindowScopedLists(false)
  const activeGroupId = roomId ? findBotGroupRoom(groups, roomId)?.group.id : null
  const list = useBotSidebarList(savedEntries, activeId, activeId, false, true)
  const { arranged, facts, rows, grouped, pinned } = list
  const folderOf = useCallback(
    (id: string) => (pinned?.own.has(id) ? undefined : grouped?.byKey.get(id)),
    [grouped, pinned]
  )
  const first = useKnownNoBot(savedEntries.length === 0)
  const [editingGroup, setEditingGroup] = useState<BotGroup | 'new' | null>(null)
  const creation = useSidebarBotCreation({ order, listRef: holder, setNewMenuOpen: nothing })
  const muted = useRef<HTMLSpanElement>(null)

  const search = useBotSidebarSearch({ listRef: holder, savedEntries, onOpenBot: nothing })
  const { focusRequest, buttonRef } = search
  const [renameId, setRenameId] = useState<string | null>(null)
  const wanted = renameId ?? focusRequest?.entryId
  useLayoutEffect(() => {
    let current = true
    if (wanted) {
      unfoldBotFolder(wanted, () => current)
    }
    return () => {
      current = false
    }
  }, [wanted])
  const review = useReviewFolder(nothing)
  const folderMenu = useRef<BotFolderActions | null>(null)
  const t = useTranslate()
  const find = !savedEntries.some(({ kind }) => kind === 'bot')
    ? 'never'
    : !search.open
      ? 'shut'
      : search.showingResults
        ? 'results'
        : 'field'
  /** What Blood gets, in order; folded, also the bots a folder hides, for their faces. */
  const shown = useMemo((): ShownBot[] => {
    const listed = new Set(rows.map(({ id }) => id))
    return [
      ...(pinned ? [{ id: 'pins', kind: 'pins' } as const] : []),
      ...rows,
      ...(open ? [] : arranged.filter(({ id }) => !listed.has(id)))
    ]
  }, [arranged, open, pinned, rows])
  const entryAt = (at: number): Element | undefined =>
    holder.current?.querySelectorAll('[data-blood-entry]')[at]

  const canReorder = open && !search.showingResults
  const { drag, dragging, lifted, settle } = useBotListDrag({
    list,
    holder,
    order,
    allEntries,
    canReorder,
    onDrag
  })

  const { renaming, lineRows, spots } = useBotFeed({
    list: holder,
    muted,
    shown,
    facts,
    folderOf,
    dragging,
    look,
    open,
    first,
    find,
    onRows
  })

  const field =
    renaming &&
    controls.find(({ row }) =>
      renaming.line === null
        ? row?.kind === 'bot' && row.at === renaming.at
        : row?.kind === 'line' && row.at === renaming.line
    )
  const renameProps = (id: string) =>
    id === renameId
      ? { beginRename: true, onBeginRenameConsumed: () => setRenameId(null) }
      : undefined
  const editing = open && field ? renaming : null
  const header = controls.find(({ name, row }) => !row && name === names.bots)
  const under = controls.find(({ name, row }) => !row && name === names.threads)
  const place = header &&
    under && {
      top: header.rect[1] + header.rect[3],
      height: Math.max(0, under.rect[1] - header.rect[1] - header.rect[3] - UNDER_BOTS)
    }
  const above = search.open ? FIND_FIELD : first && shown.length > 0 ? FIRST_BOT : 0
  const listTop = open && place && !search.showingResults ? place.top + above : undefined
  const { followList } = useBotListPlace({
    list: holder,
    controls,
    spots,
    top: listTop,
    held: lifted,
    scrollRows
  })
  useEffect(() => settle(followList), [followList, settle])
  /** Only the row whose name changes, not what stands around it. */
  const editClip = (): string | undefined => {
    const row =
      editing?.line == null ? ownRow(entryAt(editing?.at ?? -1)) : lineRows.current[editing.line]
    const entry = editing && entryAt(editing.at)
    if (!entry || !row) {
      return undefined
    }
    const [home, box] = [entry.getBoundingClientRect(), row.getBoundingClientRect()]
    return `inset(${box.y - home.y}px 0 ${home.bottom - box.bottom}px ${box.x - home.x}px)`
  }
  useLayoutEffect(() => {
    if (renaming !== null && !open) {
      // Unfolding makes the row anew, and its field with it.
      setRenameId(renaming.line === null ? (shown[renaming.at]?.id ?? null) : null)
      appStoreActions.toggleCollapsedGroup(BOTS_GROUP_KEY)
    }
    if (editing) {
      const input = holder.current?.querySelector('input')
      input?.focus()
      input?.select()
    }
  }, [editing, open, renaming, shown])

  const buttonOf = useCallback(
    (control: BloodControl | undefined): HTMLButtonElement | null =>
      (control && mirror?.querySelector(`[data-blood-control="${control.id}"]`)) ?? null,
    [mirror]
  )
  useLayoutEffect(() => {
    buttonRef.current = buttonOf(controls.find(({ name, row }) => !row && name === names.findBot))
  }, [buttonOf, buttonRef, controls, names.findBot])

  const rowTop = useCallback(
    (at: number) => spots.current.get(spotKey('bot', at))?.top ?? 0,
    [spots]
  )
  const showRow = useCallback(
    (at: number) => {
      if (listTop !== undefined) {
        scrollToRow(scrollRows, listTop, rowTop(at))
      }
    },
    [rowTop, listTop, scrollRows]
  )
  const pinKey = usePinKeys({ actions: folderMenu, shown, controls, buttonOf, show: showRow })

  useBotInView({
    pick: focusRequest,
    renaming: field ? null : renaming,
    controls,
    top: search.open ? undefined : listTop,
    arranged: shown,
    above: rowTop,
    scrollRows,
    buttonOf
  })

  const surfaceOf = (at: number): HTMLElement | null => ownRow(entryAt(at))
  const moved = useRef<HTMLElement | null>(null)
  useImperativeHandle(ref, () => ({
    cardTrigger: ({ row: said, rect }) => {
      const row =
        said?.kind === 'bot'
          ? surfaceOf(said.at)
          : said?.kind === 'line'
            ? lineRows.current[said.at]
            : null
      if (!row) {
        return null
      }
      const entry = row.closest<HTMLElement>('[data-blood-entry]')
      if (!entry || lifted || entryAt(editing?.at ?? -1) === entry) {
        return null
      }
      moved.current?.style.removeProperty('translate')
      moved.current = null
      // The faces in the folded header are not where their rows are.
      const off = open ? 0 : rect[1] - row.getBoundingClientRect().y
      if (off !== 0) {
        moved.current = entry
        entry.style.translate = `0 ${off}px`
      }
      const trigger = '[data-slot="hover-card-trigger"]'
      return row.matches(trigger) ? row : (row.querySelector(trigger) ?? row.closest(trigger))
    },
    menuOf: ({ what, at }) => {
      const row =
        what === BLOOD_TOLD.botMenu || what === BLOOD_TOLD.folderMenu
          ? surfaceOf(at)
          : what === BLOOD_TOLD.lineMenu && lineRows.current[at]?.matches(':not(button, p)')
            ? lineRows.current[at]
            : null
      if (row && !row.closest(PINS_HEADER)) {
        return { kind: 'bot', row }
      }
      return what === BLOOD_TOLD.newBotMenu
        ? {
            kind: 'newBot',
            menu: {
              canCreateGroup: bots.length >= 2,
              onNewBot: creation.openNew,
              onImport: creation.openImport,
              onNewGroup: () => setEditingGroup('new'),
              onNewFolder: () => folderMenu.current?.make()
            }
          }
        : null
    },
    grab: ({ row }, { clientX, clientY, pointerId, pointerType }) => {
      if (row?.kind === 'bot' && canReorder) {
        const press = { clientX, clientY, pointerId, pointerType, isPrimary: true, buttons: 1 }
        const all = { ...press, bubbles: true, cancelable: true }
        surfaceOf(row.at)?.dispatchEvent(new PointerEvent('pointerdown', all))
        if (pointerType !== 'mouse') {
          // Ends the row's own wait for a long touch, whose release it never sees.
          surfaceOf(row.at)?.dispatchEvent(new PointerEvent('pointermove', all))
        }
      }
    },
    pinKey,
    answer: ({ what, at }) => {
      if (what === BLOOD_TOLD.toggleBots) {
        if (!search.endForFold()) {
          appStoreActions.toggleCollapsedGroup(BOTS_GROUP_KEY)
        }
      } else if (what === BLOOD_TOLD.findBot) {
        search.toggleOpen()
      } else if (what === BLOOD_TOLD.openBot) {
        surfaceOf(at)?.click()
      } else if (what === BLOOD_TOLD.foldBot) {
        pressFold(surfaceOf(at))
      } else if (what === BLOOD_TOLD.openLine) {
        lineRows.current[at]?.click()
      } else if (what === BLOOD_TOLD.foldLine) {
        pressFold(lineRows.current[at])
      } else if (what === BLOOD_TOLD.review) {
        reviewButton(entryAt(at))?.click()
      } else if (what === BLOOD_TOLD.firstBot) {
        creation.openNew()
      } else {
        return false
      }
      return true
    }
  }))

  const pinsShown = pinned ? 1 : 0
  const section = (
    <BotFolderProvider
      enabled
      listRef={holder}
      list={list}
      order={order}
      savedEntries={savedEntries}
      selectionForEntry={notSelected}
      endForReveal={search.endForReveal}
      onNewBotInFolder={creation.openNewInFolder}
    >
      <FolderActions ref={folderMenu} />
      {dragging && header ? (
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
        className={cn(
          'bot-sidebar-scrollbar absolute inset-x-0 z-10 flex flex-col overflow-y-auto overscroll-y-contain px-1 [overflow-anchor:none]',
          lifted
            ? // Blood's last row reaches into the pixel under a list that ends between two.
              'bg-worktree-sidebar shadow-[0_1px_0_var(--worktree-sidebar)]'
            : 'pointer-events-none invisible **:transition-none! **:data-agent-spinner:animate-none'
        )}
        style={{ top: place ? place.top + above : 0, height: place ? place.height - above : 0 }}
      >
        {pinned ? (
          <div data-blood-entry="" inert={!lifted} aria-hidden={!lifted} className="shrink-0">
            <BotPinnedHeader
              list={list}
              onReview={(asked, isPinned) => void review(asked, isPinned)}
            />
          </div>
        ) : null}
        <div data-bot-rows="" className="shrink-0">
          {shown.map((entry, at) => {
            if (entry.kind === 'pins') {
              return null
            }
            const index = at - pinsShown
            const isEdited = at === editing?.at
            return (
              <div
                key={entry.id}
                data-blood-entry=""
                data-bot-row={entry.id}
                inert={!lifted && !isEdited}
                aria-hidden={!lifted && !isEdited}
                className={cn(isEdited && 'pointer-events-auto visible bg-worktree-sidebar')}
                style={{
                  paddingTop: index > 0 && index === list.topCount ? UNDER_PINS : undefined,
                  clipPath: isEdited ? editClip() : undefined
                }}
              >
                <BloodBotRow
                  entry={entry}
                  index={index}
                  open={open}
                  list={list}
                  folderId={folderOf(entry.id)?.id}
                  allBots={allBots}
                  isActive={
                    entry.kind === 'group'
                      ? activeGroupId === entry.group.id
                      : entry.kind === 'bot' && activeId === folderWorkspaceKey(entry.home.id)
                  }
                  drag={canReorder ? drag : null}
                  onReview={review}
                  onManageMembers={setEditingGroup}
                  rename={renameProps(entry.id)}
                />
              </div>
            )
          })}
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
      <span ref={muted} className="invisible absolute text-muted-foreground" />
      <div
        className={cn(
          'absolute inset-x-0 z-10 flex flex-col',
          !search.open && 'invisible',
          !search.showingResults && 'pointer-events-none *:pointer-events-auto'
        )}
        style={
          place && { top: place.top, height: search.showingResults ? place.height : undefined }
        }
      >
        <BotSidebarSearchHost
          search={search}
          isDragArmed={drag.isDragArmed}
          panel={{
            entries: arranged,
            allEntries: savedEntries,
            bots: allBots,
            onRenameEntry: (id) => {
              // Not `cancel`, which would give the search button the focus the name needs.
              search.toggleOpen()
              setRenameId(id)
            },
            onManageGroupMembers: setEditingGroup
          }}
        >
          {null}
        </BotSidebarSearchHost>
      </div>
      {creation.dialog ? <LazyBotCreationDialog {...creation.dialog} onOpened={nothing} /> : null}
      {editingGroup ? (
        <LazyBotGroupMembersDialog
          group={editingGroup === 'new' ? undefined : editingGroup}
          onClose={() => setEditingGroup(null)}
        />
      ) : null}
    </BotFolderProvider>
  )
  return <BotSidebarDragContext value={canReorder ? drag : null}>{section}</BotSidebarDragContext>
}
