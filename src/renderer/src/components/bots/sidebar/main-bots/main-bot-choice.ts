import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import type { ExecutionHostId } from '#shared/execution-host/execution-host'

/** Lists only this row of a server, or `ALL_BOTS`. Nothing changes on the server itself. */
export function chooseMainBot(hostId: ExecutionHostId, choice: string): void {
  const { mainBots } = useAppStore.getState().botSidebarView
  appStoreActions.setBotSidebarView({ mainBots: { ...mainBots, [hostId]: choice } })
}
