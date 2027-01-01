import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { useAttentionByRow, type BotAskPanes } from '@/components/bots/folders/bot-folder-attention'
import { useBotWindowScopedLists } from '@/components/bots/hosts/bot-window-scope'
import {
  useBotHomeWorkers,
  type BotHomeWorkerInput
} from '@/components/bots/sidebar/ordering/use-bot-sidebar-arrangement'
import { readLiveBotHostIds, subscribeToBotChanges } from '@/lib/bot-catalog-snapshot'
import { botRefKey } from '@/lib/bot-hosts'
import type { BotGroup } from '#shared/bots/groups/bot-group'

/** Long enough to hear that something asks; then the sound comes back by itself. */
const QUIET_MS = 20_000
const NO_GROUPS: readonly BotGroup[] = []

/** How many questions wait in each bot and group, also while no list of bots is on the screen. Those of a server
 *  that is away are left out, so its coming back is no new question. */
function useWaitingByRow(): ReadonlyMap<string, number> {
  const { savedEntries } = useBotWindowScopedLists(false)
  const homes = useMemo<BotHomeWorkerInput[]>(
    () =>
      savedEntries.map((each) => ({ home: each.home, bot: each.kind === 'bot' ? each.bot : null })),
    [savedEntries]
  )
  const workers = useBotHomeWorkers(homes)
  const asks: BotAskPanes = new Map(
    savedEntries.flatMap((each, index) => {
      const panes = workers[index]?.asks
      return each.kind === 'bot' && panes?.length ? [[botRefKey(each.bot), panes] as const] : []
    })
  )
  const waiting = useAttentionByRow(savedEntries, asks, NO_GROUPS)
  const hosts = useSyncExternalStore(subscribeToBotChanges, readLiveBotHostIds)
  return useMemo(
    () =>
      new Map(
        savedEntries
          .filter((each) => hosts.includes((each.kind === 'bot' ? each.bot : each.group).hostId))
          .map((each) => [each.id, waiting.get(each.id) ?? 0])
      ),
    [hosts, savedEntries, waiting]
  )
}

/** Turns the page down when a bot starts to wait, and back up when it is answered. */
export function PlayerQuiet(): null {
  const waiting = useWaitingByRow()
  const before = useRef(waiting)
  const quietFor = useRef<{ rows: Map<string, number>; timer: number } | null>(null)
  useEffect(() => {
    const end = (): void => {
      if (quietFor.current) {
        window.clearTimeout(quietFor.current.timer)
        quietFor.current = null
        void window.api.player.quiet(false)
      }
    }
    const asked = [...waiting].filter(([row, count]) => count > (before.current.get(row) ?? count))
    before.current = waiting
    if (asked.length > 0) {
      window.clearTimeout(quietFor.current?.timer)
      const rows = new Map([...(quietFor.current?.rows ?? []), ...asked])
      quietFor.current = { rows, timer: window.setTimeout(end, QUIET_MS) }
      void window.api.player.quiet(true)
    } else if (quietFor.current) {
      const still = [...quietFor.current.rows].some(
        ([row, count]) => (waiting.get(row) ?? 0) >= count
      )
      if (!still) {
        end()
      }
    }
  }, [waiting])
  useEffect(
    () => () => {
      if (quietFor.current) {
        window.clearTimeout(quietFor.current.timer)
        quietFor.current = null
        void window.api.player.quiet(false)
      }
    },
    []
  )
  return null
}
