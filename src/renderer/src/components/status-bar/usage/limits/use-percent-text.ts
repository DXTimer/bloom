import {
  getDisplayedUsagePercentage,
  normalizeUsagePercentageDisplay
} from '#shared/agent-usage/display/usage-percentage-display'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'

/** "38%", or "62% left" for who chose to see what remains; the bar always fills with what is used. */
export function usePercentText(): (usedPercent: number) => string {
  const t = useTranslate()
  const display = normalizeUsagePercentageDisplay(useAppStoreKey('usagePercentageDisplay'))
  return (usedPercent) => {
    const percent = getDisplayedUsagePercentage(usedPercent, display)
    return display === 'used'
      ? `${percent}%`
      : t('statusBar.usage.left', '{{percent}}% left', { percent })
  }
}
