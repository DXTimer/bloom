import { useCallback } from 'react'
import { useNativeChatExpandedTurns } from '../messages/disclosure/use-native-chat-expanded-turns'

/** The turns whose Execution card its reader folded. `onToggled` holds the place, as for a turn. */
export function useNativeChatFoldedCards(
  transcriptKey: string,
  onToggled: () => void
): [folded: ReadonlySet<string>, toggle: (turnKey: string) => void] {
  const [folded, toggle] = useNativeChatExpandedTurns(transcriptKey, 'folded-cards')
  const toggleAndHold = useCallback(
    (turnKey: string): void => {
      toggle(turnKey)
      onToggled()
    },
    [toggle, onToggled]
  )
  return [folded, toggleAndHold]
}
