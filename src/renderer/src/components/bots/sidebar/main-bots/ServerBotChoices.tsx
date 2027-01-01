import { OptionChoiceSubmenu } from '@/components/sidebar/worktree-list/controls/OptionChoiceSubmenu'
import { DropdownMenuSeparator } from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import {
  EXECUTION_HOST_LABEL_FIELDS,
  selectExecutionHostDisplayLabel
} from '@/runtime/hosts/display/execution-host-display-label'
import {
  isSharedBotHost,
  useSharedBotHosts
} from '@/runtime/hosts/shared-bot-hosts/shared-bot-host-catalog'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import type { ExecutionHostId } from '#shared/execution-host/execution-host'
import {
  ALL_BOTS,
  botEntriesByHost,
  mainBotsByHost,
  type MainBotEntry
} from '#shared/bots/sidebar/bot-sidebar-main-bots'
import { chooseMainBot } from './main-bot-choice'

type NamedEntry = MainBotEntry &
  ({ kind: 'bot'; bot: { name: string } } | { kind: 'group'; group: { name: string } })

/** For each computer with several bots: list them all, or only its main one. */
export function ServerBotChoices({
  entries,
  heading = null
}: {
  entries: readonly NamedEntry[]
  heading?: React.ReactNode
}): React.JSX.Element | null {
  const choices = useAppStoreKey('botSidebarView', (view) => view.mainBots)
  const anyShared = useSharedBotHosts().length > 0
  const isShared = (hostId: ExecutionHostId): boolean => anyShared && isSharedBotHost(hostId)
  const mains = mainBotsByHost(entries, choices, isShared)
  const computers = [...botEntriesByHost(entries)].filter(
    ([hostId, rows]) => rows.length > 1 && !isShared(hostId)
  )
  return computers.length > 0 ? (
    <>
      {heading}
      {computers.map(([hostId, rows]) => (
        <HostChoice key={hostId} hostId={hostId} rows={rows} main={mains.get(hostId)} />
      ))}
      <DropdownMenuSeparator />
    </>
  ) : null
}

function HostChoice({
  hostId,
  rows,
  main = ALL_BOTS
}: {
  hostId: ExecutionHostId
  rows: readonly NamedEntry[]
  main: string | undefined
}): React.JSX.Element {
  const t = useTranslate()
  const label = useAppStoreFields(EXECUTION_HOST_LABEL_FIELDS, (state) =>
    selectExecutionHostDisplayLabel(state, hostId, { t })
  )
  const only = (entry: NamedEntry) => ({
    id: entry.id,
    label: t('bots.main.only', 'Only {{name}}', {
      name: entry.kind === 'bot' ? entry.bot.name : entry.group.name
    }),
    description: null
  })
  return (
    <OptionChoiceSubmenu
      label={label}
      choices={[
        { id: ALL_BOTS, label: t('bots.main.separate', 'Separate rows'), description: null },
        // Groups first: one of them is what most servers have as their main one.
        ...rows.filter(({ kind }) => kind === 'group').map(only),
        ...rows.filter(({ kind }) => kind === 'bot').map(only)
      ]}
      value={main}
      onChange={(choice) => chooseMainBot(hostId, choice)}
    />
  )
}
