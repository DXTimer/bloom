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
import { FINISHED_FILTER_LABELS, finishedFilterTitle } from './finished-filter-labels'

/** Which finished workers the lists of all bots show; it opens from the button Blood draws. */
export function FinishedFilterMenu(): React.JSX.Element {
  const t = useTranslate()
  const value = useAppStoreKey('botSidebarView', (view) => view.finishedWorkers)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label={finishedFilterTitle(t)} />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="bottom" align="start" sideOffset={6}>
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
