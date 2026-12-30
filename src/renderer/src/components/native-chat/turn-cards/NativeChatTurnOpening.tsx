import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { NativeChatWorkingStatus } from '../conversation/turns/NativeChatWorkingStatus'
import type { NativeChatMessageSlot } from '../conversation/slots/native-chat-transcript-slots'
import type { NativeChatTranscriptRowContext } from '../messages/rows/NativeChatTranscriptRow'
import { NativeChatAgentHead } from './NativeChatSpeakerHead'
import { NativeChatTurnCardHead } from './NativeChatTurnCard'
import { nativeChatTurnWasInstant, type NativeChatTurnOpeningPart } from './native-chat-turn-cards'

/** Who answers in a turn and the heads of its cards, in the place of Orca's turn bar. */
export function NativeChatTurnOpening({
  slot,
  context,
  expanded,
  part
}: {
  slot: NativeChatMessageSlot
  context: NativeChatTranscriptRowContext
  expanded: boolean
  part: NativeChatTurnOpeningPart
}): React.JSX.Element {
  const t = useTranslate()
  const { turnKey, status, turnHead, turnCard } = slot
  const instant = nativeChatTurnWasInstant(status)
  const onToggleExpanded =
    slot.turnFolds && turnKey ? () => context.onToggleExpandedTurn(turnKey) : undefined
  return (
    <div className={cn('flex flex-col gap-3', turnCard?.above && !turnCard.closed && '-mb-4')}>
      {turnHead && part !== 'cards' ? (
        <NativeChatAgentHead
          bot={context.turnBot}
          agent={context.agent}
          name={context.agentName ?? ''}
          timestamp={slot.turnHeadAt ?? null}
        >
          {turnCard?.executes || !status || (instant && !onToggleExpanded) ? null : (
            <NativeChatWorkingStatus
              pendingLabel={instant ? t('studio.chat.details', 'Details') : undefined}
              startedAt={status.startedAt}
              workedSeconds={status.workedSeconds}
              verdict={status.verdict}
              expanded={expanded}
              onToggleExpanded={onToggleExpanded}
            />
          )}
        </NativeChatAgentHead>
      ) : null}
      {turnCard && part !== 'agent' ? (
        <NativeChatTurnCardHead
          card={turnCard}
          status={status}
          turnKey={turnKey}
          worktreeId={context.runtimeContext?.worktreeId}
          waiting={turnCard.running && (context.actionablePromptIds?.length ?? 0) > 0}
          onToggleFold={() => turnKey && context.onToggleFoldedCard(turnKey)}
        />
      ) : null}
    </div>
  )
}
