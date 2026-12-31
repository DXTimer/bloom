import { useCallback, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { botSidebarEntryKey } from '@/components/bots/hosts/bot-sidebar-entry-keys'
import type { useBotSidebarList } from '@/components/bots/sidebar/use-bot-sidebar-list'
import { useTranslate } from '@/i18n/use-translate'
import { botPreviewSignal, rankBotsForPreview } from '#shared/bots/sidebar/bot-collapsed-preview'
import type { FeedBots } from './blood-feed'
import type { BloodLook } from './blood-look'
import { createBotFactsBook, type BotFactsBook } from './bot-facts'
import { feedOfFacts, type BloodBotRows, type BotRowsView, type ShownBot } from './bot-facts-feed'
import type { BotSpots } from './bot-list-offset'
import { createBotPainter, type BotPainter } from './bot-painter'

type BotList = ReturnType<typeof useBotSidebarList>

/** Gives Blood its bots whenever the data components, or the list itself, say something new. */
export function useBotRows(args: {
  /** Shows the page's colors and font to the painter. */
  probe: RefObject<HTMLElement | null>
  list: BotList
  look: BloodLook
  open: boolean
  first: boolean
  find: FeedBots['find']
  filtered: boolean
  onRows: (rows: BloodBotRows) => void
}): {
  book: BotFactsBook
  shown: readonly ShownBot[]
  spots: RefObject<BotSpots>
  /** The name in the book of each line Blood has. */
  lineKeys: RefObject<readonly string[]>
} {
  const { probe, list, look, open, first, find, filtered, onRows } = args
  const { arranged, waitingBehind, facts, rows, pinned, grouped, topCount } = list
  const t = useTranslate()
  const pinsName = t('auto.components.sidebar.worktree.list.groups.4aeefc5996', 'Pinned')
  const [book] = useState(createBotFactsBook)
  const spots = useRef<BotSpots>(new Map())
  const lineKeys = useRef<readonly string[]>([])
  const hasPins = pinned !== null
  /** In order; folded, also the bots a folder hides and those who wait behind a main row, for their faces. */
  const shown = useMemo((): ShownBot[] => {
    const listed = new Set(rows.map(({ id }) => id))
    return [
      ...(hasPins ? [{ id: 'pins', kind: 'pins' } as const] : []),
      ...rows,
      ...(open ? [] : [...arranged, ...waitingBehind].filter(({ id }) => !listed.has(id)))
    ]
  }, [arranged, waitingBehind, hasPins, open, rows])

  // `facts` is new on every render; only what the faces say counts.
  const own = pinned?.own
  const pinnedFacts = facts.filter((fact) => own?.has(botSidebarEntryKey(fact.bot)))
  const ranked = JSON.stringify(
    rankBotsForPreview(facts, pinnedFacts).map((fact) => [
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
  const inFolder = useCallback(
    (id: string) => !own?.has(id) && grouped?.byKey.get(id) !== undefined,
    [grouped, own]
  )
  const view = useMemo(
    (): BotRowsView => ({
      shown,
      pinsName,
      inFolder,
      pinned: topCount,
      faces,
      open,
      first,
      find,
      filtered
    }),
    [shown, pinsName, inFolder, topCount, faces, open, first, find, filtered]
  )

  const latest = useRef({ view, onRows })
  const painter = useRef<BotPainter | null>(null)
  useLayoutEffect(() => {
    latest.current = { view, onRows }
    book.changed()
  }, [book, onRows, view])
  useLayoutEffect(() => {
    if (probe.current) {
      if (painter.current === null) {
        painter.current = createBotPainter(probe.current, book.changed)
      } else {
        painter.current.renew()
      }
      book.changed()
    }
  }, [book, look, probe])
  useLayoutEffect(() => {
    let text = ''
    let last: BloodBotRows['pictures'] = new Map()
    return book.listen(() => {
      if (!painter.current) {
        return
      }
      const { view, onRows } = latest.current
      const { feed, pictures, ...places } = feedOfFacts(book, painter.current, view)
      spots.current = places.spots
      lineKeys.current = places.lineKeys
      painter.current.sweep()
      const next = JSON.stringify(feed)
      const redrawn =
        pictures.size !== last.size || [...pictures].some(([id, one]) => last.get(id) !== one)
      if (redrawn || next !== text) {
        text = next
        last = pictures
        onRows({ feed, pictures })
      }
    })
  }, [book])
  return { book, shown, spots, lineKeys }
}
