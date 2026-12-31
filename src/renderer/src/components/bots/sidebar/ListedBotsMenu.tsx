import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { FINISHED_WORKER_FILTERS } from '#shared/bots/sidebar/bot-sidebar-view'
import { ServerBotChoices } from './main-bots/ServerBotChoices'
import { FINISHED_FILTER_LABELS, finishedFilterTitle } from './finished-filter-labels'

/** Bot options for the list Blood draws, from its filter button: whose bots and which finished workers list. */
export function ListedBotsMenu({
  entries
}: Pick<React.ComponentProps<typeof ServerBotChoices>, 'entries'>): React.JSX.Element {
  const t = useTranslate()
  const value = useAppStoreKey('botSidebarView', (view) => view.finishedWorkers)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label={t('bots.options.title', 'Bot options')} />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="bottom" align="start" sideOffset={6}>
        <ServerBotChoices
          entries={entries}
          heading={
            <DropdownMenuLabel>{t('bots.main.title', 'Bots in the list')}</DropdownMenuLabel>
          }
        />
        <DropdownMenuLabel>{finishedFilterTitle(t)}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={value}>
          {FINISHED_WORKER_FILTERS.map((filter) => (
            <DropdownMenuRadioItem
              key={filter}
              value={filter}
              onSelect={() => appStoreActions.setBotSidebarView({ finishedWorkers: filter })}
            >
              {FINISHED_FILTER_LABELS[filter](t)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
