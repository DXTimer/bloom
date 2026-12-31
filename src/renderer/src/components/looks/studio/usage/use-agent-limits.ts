import { useMemo } from 'react'
import { LOCAL_EXECUTION_HOST_ID } from '#shared/execution-host/execution-host'
import { hasUsageData } from '#shared/agent-usage/display/usage-provider-windows'
import type { ProviderRateLimits } from '#shared/agent-usage/rate-limits/rate-limit-types'
import { USAGE_PROVIDER_KEYS } from '@/components/status-bar/usage/owner-usage-rate-limits'
import { useStatusBarUsageView } from '@/components/status-bar/usage/status-bar-usage-view'
import { useUsageMachine } from '@/components/status-bar/usage/use-usage-host-options'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { useSystemHourCycle } from '@/i18n/use-system-hour-cycle'
import { useNow } from '@/lib/window-activity/use-now'
import { useAppStoreKeyWhen } from '@/store/use-app-store-keys'
import { agentLimits, type AgentLimits } from '@/components/status-bar/usage/limits/usage-limits'

/** What the status bar shows, which knows whose computer the session runs on; hidden, what this one has read. */
function useReadings(): readonly ProviderRateLimits[] {
  const view = useStatusBarUsageView()
  const { shownHostId } = useUsageMachine(false)
  const own = useAppStoreKeyWhen(
    view === null && shownHostId === LOCAL_EXECUTION_HOST_ID,
    'rateLimits',
    (limits) => limits,
    null
  )
  return useMemo(() => {
    if (view || !own) {
      return view?.rosterProviders ?? []
    }
    return USAGE_PROVIDER_KEYS.flatMap((key) => {
      const reading = own[key]
      return reading && hasUsageData(reading) ? [reading] : []
    })
  }, [view, own])
}

/** The limits of the agents' plans, from the readings Bloom has; it asks for none itself. */
export function useAgentLimits(): AgentLimits[] {
  const t = useTranslate()
  const locale = useIntlLocale()
  const hourCycle = useSystemHourCycle()
  const readings = useReadings()
  const now = useNow(60_000, readings.length > 0)
  return useMemo(
    () => agentLimits(readings, { now, locale, hourCycle }, t),
    [readings, now, locale, hourCycle, t]
  )
}
