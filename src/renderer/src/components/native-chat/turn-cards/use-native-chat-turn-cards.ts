import { useContext } from 'react'
import { useWindowLook } from '../../looks/use-window-look'
import { NativeChatInSubagentSheet } from '../subagents/native-chat-subagent-sheet-context'

/** Whether turns draw as Studio's cards. The other looks and a helper agent's sheet keep Orca's chat. */
export function useNativeChatTurnCards(): boolean {
  const inSheet = useContext(NativeChatInSubagentSheet)
  return useWindowLook() === 'studio' && !inSheet
}
