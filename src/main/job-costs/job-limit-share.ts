// A job's share of the 5-hour limit. The meter counts whole percents for the whole sign-in, so a
// job's dollars at list prices are divided by what one percent has been worth on that sign-in.
import {
  hasUsageReadingResetChanged,
  type UsageReadingPoint
} from '#shared/agent-usage/rate-limits/usage-readings-types'

/** Dollars at list prices that this Bloom's turns used, at the time each turn ended. */
export type SpentAt = { at: number; usd: number }

/** Below this many percents, a window's own rounding outweighs what it says. */
const MIN_LEARNED_PERCENT = 5

type MeterSpan = { from: number; to: number; percent: number }

function windowsOf(points: readonly UsageReadingPoint[]): MeterSpan[] {
  const spans: { first: UsageReadingPoint; last: UsageReadingPoint }[] = []
  for (const point of points) {
    const current = spans.at(-1)
    const sameWindow =
      current &&
      point[1] >= current.last[1] &&
      !hasUsageReadingResetChanged(current.last[2], point[2])
    if (sameWindow) {
      current.last = point
    } else {
      spans.push({ first: point, last: point })
    }
  }
  return spans.map(({ first, last }) => ({
    from: first[0] * 1000,
    to: last[0] * 1000,
    percent: last[1] - first[1]
  }))
}

const spentIn = (spent: readonly SpentAt[], from: number, to: number) =>
  spent.reduce((sum, { at, usd }) => (at >= from && at <= to ? sum + usd : sum), 0)

/** Use outside Bloom only lowers a window's dollars per percent, so the highest window is nearest. */
export function learnedUsdPerPercent(
  points: readonly UsageReadingPoint[],
  spent: readonly SpentAt[]
): number | null {
  const rates = windowsOf(points).flatMap(({ from, to, percent }) => {
    const usd = percent >= MIN_LEARNED_PERCENT ? spentIn(spent, from, to) : 0
    return usd > 0 ? [usd / percent] : []
  })
  return rates.length > 0 ? Math.max(...rates) : null
}

/** What the meter alone proves over a job's span; null when it was not read around it. */
export function measuredUsdPerPercent(
  points: readonly UsageReadingPoint[],
  spent: readonly SpentAt[],
  span: { from: number; to: number },
  current: UsageReadingPoint | null
): number | 'unmoved' | null {
  const all = current ? [...points, current] : points
  const before = all.findLast(([sec]) => sec * 1000 <= span.from)
  const after = all.find(([sec]) => sec * 1000 >= span.to)
  if (!before || !after || hasUsageReadingResetChanged(before[2], after[2])) {
    return null
  }
  const percent = after[1] - before[1]
  if (percent < 0) {
    return null
  }
  if (percent === 0) {
    return 'unmoved'
  }
  const usd = spentIn(spent, span.from, span.to)
  return usd > 0 ? usd / percent : null
}
