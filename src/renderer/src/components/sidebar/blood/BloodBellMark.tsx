import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { SidebarActivityBody } from '../sidebar-activity-body'

const nothing = (): void => {}

/** Tells how many things need the owner, and that in words; Blood draws the number beside its bell. */
export function BloodBellMark({
  onBell
}: {
  onBell: (attention: number, summary: string) => void
}): React.JSX.Element {
  const readFilter = useAppStoreKey('agentsReadFilter')
  const groupBy = useAppStoreKey('agentsGroupBy')
  return (
    <SidebarActivityBody
      inbox={false}
      active={false}
      readFilter={readFilter}
      setReadFilter={appStoreActions.setAgentsReadFilter}
      groupBy={groupBy}
      setGroupBy={appStoreActions.setAgentsGroupBy}
      query=""
      setQuery={nothing}
      onBell={onBell}
    />
  )
}
