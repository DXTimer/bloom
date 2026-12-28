import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject
} from 'react'
import {
  LazyBotCreationDialog,
  LazyBotGroupMembersDialog
} from '@/components/bots/create/lazy-bot-dialogs'
import { useBotGroupDelete } from '@/components/bots/groups/use-bot-group-delete'
import { botSidebarEntryKey } from '@/components/bots/hosts/bot-sidebar-entry-keys'
import { useBotWindowScopedLists } from '@/components/bots/hosts/bot-window-scope'
import { BotSidebarSearchHost } from '@/components/bots/sidebar/BotSidebarSearch'
import { useBotSidebarSearch } from '@/components/bots/sidebar/use-bot-sidebar-search'
import { useBotSidebarList } from '@/components/bots/sidebar/use-bot-sidebar-list'
import { useSidebarBotCreation } from '@/components/bots/sidebar/use-sidebar-bot-creation'
import { BotGroupRow } from '@/components/bots/sidebar/rows/BotGroupRow'
import { BotRow } from '@/components/bots/sidebar/rows/BotRow'
import { BotSidebarEntry } from '@/components/bots/sidebar/rows/BotSidebarEntry'
import { selectActiveBotGroupRoomId } from '@/lib/bot-group-catalog'
import { useBotsEnabled } from '@/lib/bot-catalog'
import { botRefKey } from '@/lib/bot-hosts'
import { useKnownNoBot } from '@/lib/bot-known-no-bot'
import { cn } from '@/lib/class-names'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { findBotGroupRoom, type BotGroup } from '#shared/bots/groups/bot-group'
import { botGroupMemberBots } from '#shared/bots/groups/bot-group-roster'
import { botPreviewSignal, rankBotsForPreview } from '#shared/bots/sidebar/bot-collapsed-preview'
import { BOTS_GROUP_KEY } from '#shared/sidebar-list/sections/group-keys'
import { folderWorkspaceKey } from '#shared/workspace/identity/workspace-scope'
import { sidebarSectionVisibility } from '../sidebar-section-visibility'
import { selectSidebarCycleOrigin } from '../worktree-list/navigation/sidebar-keyboard-cycle-state'
import type { BloodMenuSubject } from './BloodMenu'
import { NO_FEED_BOTS, type FeedBots } from './blood-feed'
import type { BloodLook } from './blood-look'
import type { BloodControl } from './blood-paint'
import { BLOOD_TOLD, type BloodTold } from './blood-surface'
import {
  FIRST_LINE_PICTURE,
  pressFold,
  readBotLines,
  readFold,
  type LinePictures
} from './bot-lines'
import { useBotInView } from './use-bot-in-view'
import { botFace, botPicture, type FaceRing } from './bot-picture'

export type BloodBotRows = { feed: FeedBots; pictures: ReadonlyMap<number, CanvasImageSource> }
export const NO_BOT_ROWS: BloodBotRows = { feed: NO_FEED_BOTS, pictures: new Map() }

export type BloodBotsHandle = {
  menuOf: (told: BloodTold) => BloodMenuSubject | null
  /** Puts Orca's own row where Blood drew it, and gives what opens its card. */
  cardTrigger: (control: BloodControl) => Element | null
  /** Whether the click was for a bot. */
  answer: (told: BloodTold) => boolean
}

const FIRST_PICTURE = 1000
const ORIGIN_FIELDS = ['activeView', 'activeWorkspaceKey', 'activeWorktreeId'] as const
const nothing = (): void => {}
const never = (): boolean => false
/** From the bots to the Threads header, blood/sidebar/sidebar.blood. */
const UNDER_BOTS = 21
/** Pictures of lines that are gone are let go in one sweep. */
const MOST_KEPT = 500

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

/** The bot's own row; its chats and their workspaces stand under it. */
const ownRow = (entry: Element | undefined): HTMLElement | null =>
  entry?.querySelector<HTMLElement>('[data-worktree-card-surface]') ?? null

/** What a hidden row says about itself. */
function readRow(entry: Element) {
  const surface = ownRow(entry)
  const said = (what: string): string => {
    const part = surface?.querySelector(`[data-bot-row-${what}]`)
    return (part?.querySelector('[aria-hidden]:not(svg)') ?? part)?.textContent?.trim() ?? ''
  }
  return {
    line: said('line'),
    age: said('value'),
    needs: said('badge'),
    working:
      (surface?.querySelector('[data-worktree-card-status-slot] [data-agent-spinner]') ?? null) !==
      null,
    active: surface?.getAttribute('data-worktree-card-active') === 'primary',
    dimmed: surface !== null && Number(getComputedStyle(surface).opacity) < 1,
    picture: surface?.firstElementChild ?? null,
    ...readFold(surface)
  }
}

/** Orca's own bot rows, out of sight: Blood draws what they say, and a click there is a click here. */
function BotRows({
  ref,
  controls,
  look,
  mirror,
  names,
  scrollRows,
  onRows
}: Props): React.JSX.Element {
  const holder = useRef<HTMLDivElement>(null)
  const open = useAppStoreKey('collapsedGroups', (groups) => !groups.has(BOTS_GROUP_KEY))
  const roomId = useAppStore(selectActiveBotGroupRoomId)
  const origin = useAppStoreFields(ORIGIN_FIELDS, selectSidebarCycleOrigin)
  const activeId = roomId === null ? origin : null
  const { allBots, bots, groups, savedEntries, order } = useBotWindowScopedLists(false)
  const activeGroupId = roomId ? findBotGroupRoom(groups, roomId)?.group.id : null
  // Folders need rows of their own; until then their bots stand in one list.
  const { arranged, facts, permissions } = useBotSidebarList(
    savedEntries,
    activeId,
    activeId,
    false,
    false
  )
  const first = useKnownNoBot(savedEntries.length === 0)
  const deleteGroup = useBotGroupDelete()
  const [editingGroup, setEditingGroup] = useState<BotGroup | 'new' | null>(null)
  const creation = useSidebarBotCreation({ order, listRef: holder, setNewMenuOpen: nothing })
  /** The bot whose name is being changed, or that of a line under it. */
  const [renaming, setRenaming] = useState<{ at: number; line: number | null } | null>(null)
  const lineRows = useRef<readonly HTMLElement[]>([])
  const muted = useRef<HTMLSpanElement>(null)

  const search = useBotSidebarSearch({ listRef: holder, savedEntries, onOpenBot: nothing })
  const { focusRequest, buttonRef } = search
  const [renameId, setRenameId] = useState<string | null>(null)
  const find = !savedEntries.some(({ kind }) => kind === 'bot')
    ? 'never'
    : !search.open
      ? 'shut'
      : search.showingResults
        ? 'results'
        : 'field'
  const Bot = open ? BotSidebarEntry : BotRow
  const entryAt = (at: number): Element | undefined => holder.current?.children[at]

  // `facts` is new on every render; read again only when what the faces say changed.
  const ranked = JSON.stringify(
    rankBotsForPreview(facts).map((fact) => [
      botSidebarEntryKey(fact.bot),
      botPreviewSignal(fact) ?? ''
    ])
  )
  const faces = useMemo(() => {
    const places = new Map(arranged.map(({ id }, at) => [id, at]))
    const pairs: [id: string, signal: string][] = JSON.parse(ranked)
    return pairs.flatMap(([id, signal]) => {
      const at = places.get(id)
      return at === undefined ? [] : [{ at, signal }]
    })
  }, [arranged, ranked])
  /** What Blood has now; saying it again would start another round. */
  const given = useRef<{
    text: string
    look: BloodLook | null
    lines: Map<number, CanvasImageSource>
    kept: LinePictures
  }>({
    text: '',
    look: null,
    lines: new Map(),
    kept: new Map()
  })

  useEffect(() => {
    const root = holder.current
    if (!root) {
      return undefined
    }
    let waiting = false
    const last = given.current
    let repaint = last.look !== look
    if (repaint) {
      last.look = look
      last.kept.clear()
    }
    const loaded = (): void => {
      repaint = true
      last.kept.clear()
      later()
    }
    const later = (): void => {
      if (!waiting) {
        waiting = true
        setTimeout(() => {
          waiting = false
          read()
        })
      }
    }
    const read = (): void => {
      const pictures = new Map<number, CanvasImageSource>()
      const rows = [...root.children]
      const signals = new Map(faces.map(({ at, signal }) => [at, signal]))
      const quiet = muted.current ? getComputedStyle(muted.current).color : ''
      const allLines: HTMLElement[] = []
      const items = arranged.flatMap((entry, at): FeedBots['items'] => {
        const row = rows[at]
        if (!row) {
          return []
        }
        const { picture, ...said } = readRow(row)
        const signal = signals.get(at) ?? null
        const ring: FaceRing =
          signal === 'attention' || signal === 'working' ? signal : said.active ? 'current' : null
        const id = FIRST_PICTURE + 2 * at
        const whole = picture && botPicture(picture, loaded)
        const face = picture && signals.has(at) && botFace(picture, ring, loaded)
        const under = readBotLines(row, allLines.length, quiet, last.kept, loaded)
        allLines.push(...under.rows)
        under.pictures.forEach(([number, drawn]) => pictures.set(number, drawn))
        if (whole) {
          pictures.set(id, whole)
        }
        if (face) {
          pictures.set(id + 1, face)
        }
        return [
          {
            ...said,
            name: entry.kind === 'bot' ? entry.bot.name : entry.group.name,
            picture: id,
            faceWorking: signal === 'working',
            unread: entry.home.isUnread && !said.dimmed,
            height: row.getBoundingClientRect().height,
            lines: under.lines
          }
        ]
      })
      const input = rows.findIndex((row) => row.querySelector('input') !== null)
      const line = allLines.findIndex((row) => row.querySelector('input') !== null)
      lineRows.current = allLines
      setRenaming((old) => {
        const next = input === -1 ? null : { at: input, line: line === -1 ? null : line }
        return old?.at === next?.at && old?.line === next?.line ? old : next
      })
      const feed: FeedBots = {
        shown: true,
        open,
        first,
        find,
        items,
        faces: faces.map(({ at }) => ({ at }))
      }
      const looks = rows.map(
        (row) => row.querySelector('[data-worktree-card-surface] > span')?.outerHTML
      )
      // Lines' pictures are new objects only when they changed.
      const drawn = [...pictures].filter(([number]) => number >= FIRST_LINE_PICTURE)
      const redrawn =
        drawn.length !== last.lines.size || drawn.some(([id, one]) => last.lines.get(id) !== one)
      last.lines = new Map(drawn)
      if (last.kept.size > MOST_KEPT) {
        last.kept.clear()
      }
      const text = JSON.stringify([feed, looks])
      if (repaint || redrawn || text !== last.text) {
        repaint = false
        last.text = text
        onRows({ feed, pictures })
      }
    }
    read()
    const observer = new MutationObserver(later)
    observer.observe(root, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true
    })
    root.addEventListener('load', loaded, true)
    return () => {
      observer.disconnect()
      root.removeEventListener('load', loaded, true)
    }
  }, [arranged, faces, find, first, look, onRows, open])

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
      height: under.rect[1] - header.rect[1] - header.rect[3] - UNDER_BOTS
    }
  const editPlace = (): React.CSSProperties | undefined => {
    const row =
      editing?.line == null ? ownRow(entryAt(editing?.at ?? -1)) : lineRows.current[editing.line]
    const entry = editing && entryAt(editing.at)
    if (!field || !entry || !row) {
      return undefined
    }
    const [home, box] = [entry.getBoundingClientRect(), row.getBoundingClientRect()]
    const [x, y] = [box.x - home.x, box.y - home.y]
    // What the list's top edge hides of the row stays hidden.
    const cut = place && field.rect[1] <= place.top ? Math.max(0, box.height - field.rect[3]) : 0
    return {
      left: field.rect[0] - x,
      top: field.rect[1] - y - cut,
      width: field.rect[2] + x,
      // Only the row whose name changes, not what stands around it.
      clipPath: `inset(${y + cut}px 0 ${home.height - y - box.height}px ${x}px)`
    }
  }
  useLayoutEffect(() => {
    if (renaming !== null && !open) {
      appStoreActions.toggleCollapsedGroup(BOTS_GROUP_KEY)
    }
    if (editing) {
      const input = holder.current?.querySelector('input')
      input?.focus()
      input?.select()
    }
  }, [editing, open, renaming])

  const buttonOf = useCallback(
    (control: BloodControl | undefined): HTMLButtonElement | null =>
      (control && mirror?.querySelector(`[data-blood-control="${control.id}"]`)) ?? null,
    [mirror]
  )
  useLayoutEffect(() => {
    buttonRef.current = buttonOf(controls.find(({ name, row }) => !row && name === names.findBot))
  }, [buttonOf, buttonRef, controls, names.findBot])

  useBotInView({
    pick: focusRequest,
    renaming: field ? null : renaming,
    controls,
    top: search.open ? undefined : place?.top,
    arranged,
    holder,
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
      const entry = [...(holder.current?.children ?? [])].find((each) => each.contains(row))
      if (!(entry instanceof HTMLElement) || entryAt(editing?.at ?? -1) === entry) {
        return null
      }
      moved.current?.style.removeProperty('top')
      moved.current = entry
      const down = row.getBoundingClientRect().y - entry.getBoundingClientRect().y
      entry.style.top = `${rect[1] - down}px`
      const trigger = '[data-slot="hover-card-trigger"]'
      return row.matches(trigger) ? row : (row.querySelector(trigger) ?? row.closest(trigger))
    },
    menuOf: ({ what, at }) => {
      const row =
        what === BLOOD_TOLD.botMenu
          ? surfaceOf(at)
          : what === BLOOD_TOLD.lineMenu && lineRows.current[at]?.matches('button') === false
            ? lineRows.current[at]
            : null
      if (row) {
        return { kind: 'bot', row }
      }
      return what === BLOOD_TOLD.newBotMenu
        ? {
            kind: 'newBot',
            menu: {
              canCreateGroup: bots.length >= 2,
              onNewBot: creation.openNew,
              onImport: creation.openImport,
              onNewGroup: () => setEditingGroup('new')
            }
          }
        : null
    },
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
      } else if (what === BLOOD_TOLD.firstBot) {
        creation.openNew()
      } else {
        return false
      }
      return true
    }
  }))

  return (
    <>
      <div
        ref={holder}
        className="pointer-events-none absolute inset-0 overflow-hidden **:transition-none! **:data-agent-spinner:animate-none"
      >
        {arranged.map((entry, at) => (
          <div
            key={entry.id}
            inert={at !== editing?.at}
            aria-hidden={at !== editing?.at}
            className={cn(
              'absolute',
              at === editing?.at
                ? 'pointer-events-auto z-10 bg-worktree-sidebar'
                : 'invisible inset-x-1 top-0'
            )}
            style={at === editing?.at ? editPlace() : undefined}
          >
            {entry.kind === 'bot' ? (
              // Out of sight, a bot's chats are not read.
              <Bot
                bot={entry.bot}
                home={entry.home}
                asks={permissions.get(botRefKey(entry.bot))?.length ?? 0}
                isActive={activeId === folderWorkspaceKey(entry.home.id)}
                onOpen={nothing}
                {...renameProps(entry.id)}
              />
            ) : (
              <BotGroupRow
                group={entry.group}
                home={entry.home}
                members={botGroupMemberBots(entry.group, allBots)}
                isActive={activeGroupId === entry.group.id}
                onOpen={nothing}
                onManageMembers={() => setEditingGroup(entry.group)}
                onDelete={() => void deleteGroup(entry.group)}
                {...renameProps(entry.id)}
              />
            )}
          </div>
        ))}
        <span ref={muted} className="invisible text-muted-foreground" />
      </div>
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
          isDragArmed={never}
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
    </>
  )
}
