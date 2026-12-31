import {
  nativeChatLiveLineOnlyWorks,
  type NativeChatLiveLine
} from '#shared/native-chat/transcript/row-content/native-chat-live-line'
import type { NativeChatTranscriptSlot } from '../conversation/slots/native-chat-transcript-slots'
import {
  NativeChatLiveLineSpace,
  NativeChatTurnActivityLine
} from '../messages/reasoning/NativeChatTurnActivityLine'
import { NativeChatSwitchingAccountsLine } from '../messages/reasoning/NativeChatSwitchingAccountsLine'
import type { NativeChatTranscriptRowContext } from '../messages/rows/NativeChatTranscriptRow'
import { NativeChatAwaitingInputRow } from '../prompts/NativeChatAwaitingInputRow'
import { NativeChatTurnLiveTail } from './NativeChatTurnLiveTail'
import { useNativeChatStepsView } from './use-native-chat-turn-cards'

/** What stands under the last row: the live line, a wait, or the end of a running turn's card. */
export function NativeChatTranscriptTail({
  slots,
  liveLine,
  inBar,
  awaitingInput,
  holdsLineSpace,
  agent,
  context
}: {
  slots: readonly NativeChatTranscriptSlot[]
  liveLine: NativeChatLiveLine | null
  /** The turn's bar draws the line, not this. */
  inBar: boolean
  awaitingInput: boolean
  /** The line just went, and its room closes after it. */
  holdsLineSpace: boolean
  /** Null in a subagent's view. */
  agent: React.ComponentProps<typeof NativeChatSwitchingAccountsLine>['agent']
  context: NativeChatTranscriptRowContext
}): React.JSX.Element {
  // Cards space their own rows.
  const turnCards = useNativeChatStepsView() !== null
  const above = turnCards ? undefined : slots.at(-1)
  return (
    <NativeChatTurnLiveTail
      slots={slots}
      busy={liveLine !== null || awaitingInput}
      idle={liveLine !== null && nativeChatLiveLineOnlyWorks(liveLine)}
      keeps={liveLine === null || liveLine.retry != null || liveLine.stopping}
      actionablePromptIds={context.actionablePromptIds}
    >
      {inBar ? null : liveLine ? (
        <NativeChatTurnActivityLine line={liveLine} context={context} above={above} />
      ) : awaitingInput ? (
        <NativeChatAwaitingInputRow subject={null} pending />
      ) : turnCards && agent === null ? null : (
        <NativeChatSwitchingAccountsLine agent={agent}>
          {holdsLineSpace && !turnCards ? <NativeChatLiveLineSpace above={above} /> : null}
        </NativeChatSwitchingAccountsLine>
      )}
    </NativeChatTurnLiveTail>
  )
}
