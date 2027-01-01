import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import type { ExecutionHostId } from '#shared/execution-host/execution-host'

/** Opens or folds the bots behind the main row of a server, under it. */
export function toggleMainBot(hostId: ExecutionHostId): void {
  const { openMainBots } = useAppStore.getState().botSidebarView
  appStoreActions.setBotSidebarView({
    openMainBots: openMainBots.includes(hostId)
      ? openMainBots.filter((each) => each !== hostId)
      : [...openMainBots, hostId]
  })
}

/** Lists only this row of a server, or `ALL_BOTS`. Nothing changes on the server itself. */
export function chooseMainBot(hostId: ExecutionHostId, choice: string): void {
  const { mainBots } = useAppStore.getState().botSidebarView
  appStoreActions.setBotSidebarView({ mainBots: { ...mainBots, [hostId]: choice } })
}
