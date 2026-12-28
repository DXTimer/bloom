import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { SidebarActivityBody } from '../sidebar-activity-body'

const nothing = (): void => {}

/** Orca's own mark on the bell, blue when something needs you and yellow while something works, put into `target`. */
export function BloodBellMark({ target }: { target: HTMLElement | null }): React.JSX.Element {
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
      badgeTarget={target}
    />
  )
}
