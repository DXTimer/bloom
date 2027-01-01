/** What the times in a card go by, shared by all its rows. */
export type NativeChatCardClock = {
  /** When the message above the card was sent, which already names the day. */
  messageAt: number | null
  /** A step's time for every hour that has one: enough to know how wide the column has to be. */
  hours: readonly number[]
}

/** One of `times` for each hour of the clock. */
export function oncePerHour(times: readonly (number | null)[]): number[] {
  const hours = new Map<number, number>()
  for (const at of times) {
    const hour = at === null ? Number.NaN : new Date(at).setMinutes(0, 0, 0)
    if (at !== null && !Number.isNaN(hour)) {
      hours.set(hour, at)
    }
  }
  return [...hours.values()]
}
