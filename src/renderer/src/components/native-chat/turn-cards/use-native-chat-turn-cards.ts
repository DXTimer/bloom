import { useContext } from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { NativeChatStepsView } from '../../../../../shared/native-chat/settings/native-chat-appearance-settings'
import { useWindowLook } from '../../looks/use-window-look'
import { NativeChatInSubagentSheet } from '../subagents/native-chat-subagent-sheet-context'

/** Whether turns draw as Studio's cards. The other looks and a helper agent's sheet keep Orca's chat. */
export function useNativeChatTurnCards(): boolean {
  const inSheet = useContext(NativeChatInSubagentSheet)
  return useWindowLook() === 'studio' && !inSheet
}

/** How much the cards list; null where turns draw as Orca's chat. */
export function useNativeChatStepsView(): NativeChatStepsView | null {
  const turnCards = useNativeChatTurnCards()
  const detailed = useAppStoreKey(
    'settings',
    (settings) => settings?.nativeChatAppearance?.steps === 'detailed'
  )
  return turnCards ? (detailed ? 'detailed' : 'simple') : null
}
