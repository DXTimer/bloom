import type { RowsBehind } from './use-main-bots'

/** Who waits, then who failed, works or has something new, then the rest. */
export function behindRank(
  row: RowsBehind['entries'][number],
  behind: Pick<RowsBehind, 'counts' | 'states'>
): number {
  const state = behind.states.get(row.id)
  return behind.counts.has(row.id) || state === 'permission'
    ? 0
    : state === 'working' || state === 'monitoring'
      ? 2
      : state
        ? 1
        : row.home.isUnread
          ? 3
          : 4
}
