import { getProviderDisplayName } from '#shared/agent-usage/display/usage-provider-windows'
import { clampUsedPercent } from '#shared/agent-usage/display/usage-percentage-display'
import { getBlockedUsageWindows } from '#shared/agent-usage/rate-limits/rate-limit-spent-windows'
import { validResetAt } from '#shared/agent-usage/rate-limits/rate-limit-reset-format'
import type {
  ProviderRateLimits,
  RateLimitWindow
} from '#shared/agent-usage/rate-limits/rate-limit-types'
import type { SystemHourCycle } from '#shared/i18n/system-hour-cycle'
import { dayOf } from '@/components/bots/work/finished-worker-time'
import { formatBlockedUsageReason } from '../usage-blocked-reason'
import { isScopedUsageWindow, usedSections } from '../usage-headline-sections'
import { getUsageRosterRowState } from '../usage-roster-row-state'
import type { Translate } from '@/i18n/use-translate'

/** Used % from which a limit counts as nearly used up. */
const HIGH_PERCENT = 85
/** Readings come every 15 minutes; two missed ones make the last one old. */
const OLD_READING_MS = 30 * 60_000

export type UsageLimit = {
  id: string
  label: string
  /** The folded header's words for it, such as "this week". */
  period: string
  /** Null once its reset passed without a new reading: what was used since is not known. */
  usedPercent: number | null
  high: boolean
  /** "resets 17:30". */
  reset: string | null
  /** How much of its period has passed, 0 to 100. */
  passedPercent: number | null
  /** Set while another limit that is used up stands in its way. */
  blocked: string | null
}

export type ReadingLimits = {
  /** Why the numbers may be out of date, or are not there. */
  note: string | null
  limits: UsageLimit[]
}

export type AgentLimits = ReadingLimits & {
  provider: ProviderRateLimits['provider']
  name: string
}

export type UsageClock = {
  now: number
  locale: string
  hourCycle: SystemHourCycle | undefined
}

/** Today the time, in the days around it the weekday too, else the day and month. */
export function formatUsageTime(at: number, { now, locale, hourCycle }: UsageClock): string {
  const days = Math.abs(dayOf(at) - dayOf(now))
  const time = { hour: 'numeric', minute: '2-digit', hourCycle } as const
  return new Intl.DateTimeFormat(
    locale,
    days === 0
      ? time
      : days < 7
        ? { weekday: 'short', ...time }
        : { day: 'numeric', month: 'short' }
  ).format(at)
}

function passedPercent(window: RateLimitWindow, now: number): number | null {
  const resetsAt = validResetAt(window.resetsAt)
  const length = window.windowMinutes * 60_000
  if (resetsAt === null || !(length > 0) || resetsAt - now > length) {
    return null
  }
  return (1 - (resetsAt - now) / length) * 100
}

function usageLimit(
  p: ProviderRateLimits,
  section: { label: string; window: RateLimitWindow },
  blocker: RateLimitWindow | undefined,
  clock: UsageClock,
  t: Translate
): UsageLimit {
  const { window } = section
  const resetsAt = validResetAt(window.resetsAt)
  const over = resetsAt !== null && resetsAt <= clock.now
  const time = resetsAt === null ? '' : formatUsageTime(resetsAt, clock)
  const usedPercent = over ? null : clampUsedPercent(window.usedPercent)
  const [label, period] =
    window === p.session
      ? [t('studio.usage.session', 'Session'), t('studio.usage.thisSession', 'this session')]
      : window === p.weekly
        ? [t('studio.usage.week', 'Week'), t('studio.usage.thisWeek', 'this week')]
        : [section.label, section.label]
  return {
    id: `${label}:${window.windowMinutes}`,
    label,
    period,
    usedPercent,
    high: usedPercent !== null && usedPercent >= HIGH_PERCENT,
    reset:
      resetsAt === null
        ? null
        : over
          ? t('studio.usage.resetPassed', 'reset {{time}}, no reading since', { time })
          : t('studio.usage.resets', 'resets {{time}}', { time }),
    passedPercent: over ? null : passedPercent(window, clock.now),
    blocked: formatBlockedUsageReason(p, blocker, clock.now, t)
  }
}

function readingNote(p: ProviderRateLimits, clock: UsageClock, t: Translate): string | null {
  const old = p.status === 'error' || p.error !== null || clock.now - p.updatedAt >= OLD_READING_MS
  return old
    ? t('studio.usage.oldReading', 'reading from {{time}}', {
        time: formatUsageTime(p.updatedAt, clock)
      })
    : null
}

/** One reading's limits. Those of a single model only count once they get in the way, unless `every` is asked for. */
export function readingLimits(
  p: ProviderRateLimits,
  clock: UsageClock,
  t: Translate,
  every = false
): ReadingLimits {
  const blocked = getBlockedUsageWindows(p)
  const limits = usedSections(p, t)
    .map((section) => ({
      section,
      limit: usageLimit(p, section, blocked.get(section.window), clock, t)
    }))
    .filter(({ section, limit }) => every || limit.high || !isScopedUsageWindow(p, section.window))
    .map(({ limit }) => limit)
  return { limits, note: limits.length > 0 ? readingNote(p, clock, t) : null }
}

/** The agents with a plan that has limits; one whose reading failed says so, one without limits is left out. */
export function agentLimits(
  readings: readonly ProviderRateLimits[],
  clock: UsageClock,
  t: Translate
): AgentLimits[] {
  return readings.flatMap((p): AgentLimits[] => {
    const agent = { provider: p.provider, name: getProviderDisplayName(p.provider) }
    const reading = readingLimits(p, clock, t)
    if (reading.limits.length > 0) {
      return [{ ...agent, ...reading }]
    }
    const { kind, statusLabel } = getUsageRosterRowState(p, false, t)
    // One still loading may turn out to have no plan.
    return kind === 'error' ? [{ ...agent, limits: [], note: statusLabel }] : []
  })
}

/** The limit that is used up the most, which the folded header names. */
export function closestLimit(
  agents: readonly AgentLimits[]
): { agent: AgentLimits; limit: UsageLimit & { usedPercent: number } } | null {
  let closest: ReturnType<typeof closestLimit> = null
  for (const agent of agents) {
    for (const limit of agent.limits) {
      const { usedPercent } = limit
      if (usedPercent !== null && usedPercent > (closest?.limit.usedPercent ?? -1)) {
        closest = { agent, limit: { ...limit, usedPercent } }
      }
    }
  }
  return closest
}
