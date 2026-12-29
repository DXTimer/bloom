import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { botSidebarEntryKey } from '@/components/bots/hosts/bot-sidebar-entry-keys'
import type { useBotSidebarList } from '@/components/bots/sidebar/use-bot-sidebar-list'
import { useTranslate } from '@/i18n/use-translate'
import { botPreviewSignal, rankBotsForPreview } from '#shared/bots/sidebar/bot-collapsed-preview'
import { NO_FEED_BOTS, type FeedBots } from './blood-feed'
import type { BloodLook } from './blood-look'
import { FIRST_LINE_PICTURE, OWN_ROW, readBotLines, type LinePictures } from './bot-lines'
import { botFace, botPicture, type FaceRing } from './bot-picture'
import { ownRow, readFolder, readPins, readRow } from './bot-row-read'
import { spotKey, type BotSpots } from './use-bot-list-place'

export type BloodBotRows = { feed: FeedBots; pictures: ReadonlyMap<number, CanvasImageSource> }
export const NO_BOT_ROWS: BloodBotRows = { feed: NO_FEED_BOTS, pictures: new Map() }

type BotList = ReturnType<typeof useBotSidebarList>
/** What stands in Blood's list; the heading over pinned rows is one of them. */
export type ShownBot = BotList['rows'][number] | { id: 'pins'; kind: 'pins' }

const FIRST_PICTURE = 1000
/** `pl-3` around a row in a folder, SidebarBotsSectionContent.tsx. */
const FOLDER_INDENT = 12
/** Pictures of lines that are gone are let go in one sweep. */
const MOST_KEPT = 500

function nameIn(entry: Exclude<ShownBot, { kind: 'pins' }>): string {
  return entry.kind === 'folder'
    ? entry.folder.name
    : entry.kind === 'bot'
      ? entry.bot.name
      : entry.group.name
}

/** Reads Orca's hidden rows for Blood, again whenever they change. */
export function useBotFeed(args: {
  list: RefObject<HTMLElement | null>
  /** Shows the color of quiet text. */
  muted: RefObject<HTMLElement | null>
  shown: readonly ShownBot[]
  facts: BotList['facts']
  folderOf: BotList['folderOf']
  dragging: boolean
  look: BloodLook
  open: boolean
  first: boolean
  find: FeedBots['find']
  onRows: (rows: BloodBotRows) => void
}): {
  renaming: { at: number; line: number | null } | null
  lineRows: RefObject<readonly HTMLElement[]>
  spots: RefObject<BotSpots>
} {
  const { list, muted, shown, facts, folderOf, dragging, look, open, first, find, onRows } = args
  const t = useTranslate()
  const pinsName = t('auto.components.sidebar.worktree.list.groups.4aeefc5996', 'Pinned')
  /** The bot whose name is being changed, or that of a line under it. */
  const [renaming, setRenaming] = useState<{ at: number; line: number | null } | null>(null)
  const lineRows = useRef<readonly HTMLElement[]>([])
  const spots = useRef<BotSpots>(new Map())

  // `facts` is new on every render; read again only when what the faces say changed.
  const ranked = JSON.stringify(
    rankBotsForPreview(facts).map((fact) => [
      botSidebarEntryKey(fact.bot),
      botPreviewSignal(fact) ?? ''
    ])
  )
  const faces = useMemo(() => {
    const places = new Map(shown.map(({ id }, at) => [id, at]))
    const pairs: [id: string, signal: string][] = JSON.parse(ranked)
    return pairs.flatMap(([id, signal]) => {
      const at = places.get(id)
      return at === undefined ? [] : [{ at, signal }]
    })
  }, [ranked, shown])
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
    const root = list.current
    // Mid-drag the rows say nothing new.
    if (!root || dragging) {
      return undefined
    }
    let waiting: ReturnType<typeof setTimeout> | null = null
    const last = given.current
    let repaint = last.look !== look
    if (repaint) {
      last.look = look
      last.kept.clear()
    }
    let stopped = false
    const loaded = (): void => {
      repaint = true
      last.kept.clear()
      if (stopped) {
        last.text = ''
      } else {
        later()
      }
    }
    const later = (): void => {
      if (waiting === null) {
        waiting = setTimeout(() => {
          waiting = null
          read()
        })
      }
    }
    const read = (): void => {
      const pictures = new Map<number, CanvasImageSource>()
      const rows = [...root.querySelectorAll<HTMLElement>('[data-blood-entry]')]
      const signals = new Map(faces.map(({ at, signal }) => [at, signal]))
      const quiet = muted.current ? getComputedStyle(muted.current).color : ''
      const allLines: HTMLElement[] = []
      const places: BotSpots = new Map()
      let top = 0
      const items = shown.flatMap((entry, at): FeedBots['items'] => {
        const row = rows[at]
        if (!row) {
          return []
        }
        const { kind } = entry
        const { picture, ...said } =
          kind === 'folder' ? readFolder(row) : kind === 'pins' ? readPins(row) : readRow(row)
        const signal = signals.get(at) ?? null
        const ring: FaceRing =
          signal === 'attention' || signal === 'working' ? signal : said.active ? 'current' : null
        const id = FIRST_PICTURE + 2 * at
        const whole = picture && botPicture(picture, loaded, kind === 'folder')
        const face = picture && signals.has(at) && botFace(picture, ring, loaded)
        const under =
          kind === 'pins'
            ? { lines: [], rows: [], pictures: [] }
            : readBotLines(row, allLines.length, quiet, last.kept, loaded)
        const above = Number.parseFloat(row.style.paddingTop) || 0
        const { height } = row.getBoundingClientRect()
        const own = ownRow(row)?.offsetHeight ?? 0
        // Pinned's own button is lower than its row.
        if (kind !== 'pins') {
          places.set(spotKey('bot', at), { top: top + above, height: own })
        }
        under.lines.forEach((line) =>
          places.set(spotKey('line', line.at), { top: top + line.top, height: line.height })
        )
        top += height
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
            kind: kind === 'group' ? 'bot' : kind,
            above,
            indent: folderOf(entry.id) ? FOLDER_INDENT : 0,
            name: kind === 'pins' ? pinsName : nameIn(entry),
            picture: id,
            faceWorking: signal === 'working',
            unread:
              kind === 'folder'
                ? entry.folder.folded && entry.members.some(({ home }) => home.isUnread)
                : kind !== 'pins' && entry.home.isUnread && !said.dimmed,
            height,
            lines: under.lines
          }
        ]
      })
      const input = rows.findIndex((row) => row.querySelector('input') !== null)
      const line = allLines.findIndex((row) => row.querySelector('input') !== null)
      lineRows.current = allLines
      spots.current = places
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
      const looks = rows.map((row) => row.querySelector(`:is(${OWN_ROW}) > span`)?.outerHTML)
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
      stopped = true
      // Read later, the rows would no longer be those of this list.
      if (waiting !== null) {
        clearTimeout(waiting)
      }
      if (repaint) {
        last.text = ''
      }
      observer.disconnect()
      root.removeEventListener('load', loaded, true)
    }
  }, [dragging, faces, find, first, folderOf, list, look, muted, onRows, open, pinsName, shown])

  return { renaming, lineRows, spots }
}
