import type { BloodControl } from './blood-paint'

/** Where a row stands in its list, by its kind and number. */
export type BotSpots = Map<string, { top: number; height: number }>
export const spotKey = (kind: string, at: number): string => `${kind}:${at}`

/** How far Blood's bot list is scrolled, worked out from a row it shows. */
export function botListOffset(
  controls: readonly BloodControl[],
  spots: BotSpots,
  listTop: number
): number | null {
  for (const { row, rect } of controls) {
    const spot = row && spots.get(spotKey(row.kind, row.at))
    if (spot) {
      const [, y, , height] = rect
      // A row cut off by the list's top edge is only right at its lower end.
      const cut = y <= listTop + 0.5 ? Math.max(0, spot.height - height) : 0
      return Math.max(0, spot.top + cut - (y - listTop))
    }
  }
  return null
}
