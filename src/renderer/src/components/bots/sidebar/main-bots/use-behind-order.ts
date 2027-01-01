import { useLayoutEffect, useState } from 'react'
import { mergeHeldOrder } from '#shared/collections/held-order'
import { behindRank } from './behind-rank'
import type { RowsBehind } from './use-main-bots'

/** The last order shown under each main row, for the list that takes over while a row is dragged. */
const shown = new Map<string, readonly string[]>()

/** Who waits first, then who failed or works, then what is new. While `held`, nothing moves under the pointer. */
export function useBehindOrder(
  mainId: string,
  behind: RowsBehind,
  held: boolean,
  /** Starts with the order that is on the screen. */
  takesOver = false
): RowsBehind['entries'] {
  const order = behind.entries
    .toSorted((a, b) => behindRank(a, behind) - behindRank(b, behind))
    .map(({ id }) => id)
  const [kept, setKept] = useState<readonly string[]>(
    () => (takesOver && shown.get(mainId)) || order
  )
  const now = held ? mergeHeldOrder([...kept], order) : order
  const key = JSON.stringify(now)
  useLayoutEffect(() => {
    const ids: string[] = JSON.parse(key)
    shown.set(mainId, ids)
    setKept(ids)
  }, [mainId, key])
  const byId = new Map(behind.entries.map((entry) => [entry.id, entry]))
  return now.flatMap((id) => byId.get(id) ?? [])
}
