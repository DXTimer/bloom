import type { Translate } from '@/i18n/use-translate'
import type { FinishedWorkerFilter } from '#shared/bots/sidebar/bot-sidebar-view'

export const finishedFilterTitle = (t: Translate): string =>
  t('bots.finishedFilter.title', 'Finished workers')

export const FINISHED_FILTER_LABELS: Record<FinishedWorkerFilter, (t: Translate) => string> = {
  hour: (t) => t('bots.finishedFilter.hour', 'Last hour'),
  today: (t) => t('bots.finishedFilter.today', 'Today'),
  week: (t) => t('bots.finishedFilter.week', 'Last 7 days'),
  all: (t) => t('bots.finishedFilter.all', 'All'),
  hidden: (t) => t('bots.finishedFilter.hidden', 'Hide them')
}
