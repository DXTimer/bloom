import { USAGE_READINGS_RETENTION_SEC } from '#shared/agent-usage/rate-limits/usage-readings-types'
import {
  buildUsageReadingSeriesKey,
  LOCAL_USAGE_READINGS_HOST_ID,
  resolveUsageReadingAccountKey,
  type UsageReadingPoint
} from '#shared/agent-usage/rate-limits/usage-readings-types'
import { clampUsedPercent } from '#shared/agent-usage/display/usage-percentage-display'
import type { JobCostProvider } from '#shared/job-costs/job-cost'
import type { RateLimitService } from '../rate-limits/service/rate-limit-service'
import type { JobCostLedger } from './job-cost-ledger'
import { learnedUsdPerPercent, measuredUsdPerPercent } from './job-limit-share'
import {
  isRunning,
  MONEY,
  providerOfBilling,
  type JobRows,
  type LimitRate
} from './job-cost-totals'

type Limits = Pick<RateLimitService, 'usageReading' | 'getUsageReadings'>

/** How this computer's sign-in for an agent pays now; null when nothing says. */
export function billingNow(limits: Limits | null, provider: JobCostProvider): string | null {
  const reading = limits?.usageReading(provider)
  if (!reading) {
    return null
  }
  if (reading.usageMetadata?.apiKeyBilling) {
    return MONEY
  }
  return reading.session ? `${provider}|${resolveUsageReadingAccountKey(reading)}` : null
}

function currentPoint(
  limits: Limits,
  provider: JobCostProvider,
  billing: string
): UsageReadingPoint | null {
  const reading = limits.usageReading(provider)
  return reading?.session && reading.status === 'ok' && billingNow(limits, provider) === billing
    ? [
        Math.floor(reading.updatedAt / 1000),
        clampUsedPercent(reading.session.usedPercent),
        reading.session.resetsAt === null ? null : Math.floor(reading.session.resetsAt / 1000)
      ]
    : null
}

/** What a percent is worth for each sign-in these jobs used; kept once the job is over. */
export async function readLimitRates(
  limits: Limits | null,
  ledger: JobCostLedger,
  jobs: ReadonlyMap<string, JobRows>,
  now: number
): Promise<LimitRate> {
  const rates = new Map<string, number>()
  const key = (jobId: string, billing: string) => `${jobId}\0${billing}`
  const snapshot = await limits?.getUsageReadings(LOCAL_USAGE_READINGS_HOST_ID)
  const since = now - USAGE_READINGS_RETENTION_SEC * 1000
  for (const [jobId, rows] of jobs) {
    const parts = [...rows.turns, ...rows.dispatches]
    const billings = new Set(parts.flatMap(({ billing }) => (billing ? [billing] : [])))
    for (const billing of billings) {
      const provider = providerOfBilling(billing)
      const kept = provider ? ledger.rate(jobId, billing) : null
      if (kept !== null) {
        rates.set(key(jobId, billing), kept)
        continue
      }
      if (!provider || !limits || !snapshot) {
        continue
      }
      const [, account = ''] = billing.split('|')
      const points =
        snapshot.series[
          buildUsageReadingSeriesKey(LOCAL_USAGE_READINGS_HOST_ID, provider, account, 'session')
        ]?.points ?? []
      const spent = ledger.spentOn(billing, since)
      const span = {
        from: Math.min(...parts.map((part) => part.startedAt)),
        to: Math.max(...parts.map((part) => part.endedAt ?? now))
      }
      const rate =
        learnedUsdPerPercent(points, spent) ??
        measuredUsdPerPercent(points, spent, span, currentPoint(limits, provider, billing))
      if (rate === null) {
        continue
      }
      const usdPerPercent = rate === 'unmoved' ? 0 : rate
      rates.set(key(jobId, billing), usdPerPercent)
      if (!isRunning(rows)) {
        ledger.keepRate(jobId, billing, usdPerPercent)
      }
    }
  }
  return (jobId, billing) => rates.get(key(jobId, billing)) ?? null
}
