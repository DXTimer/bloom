import { occurrenceKeyed } from '#shared/native-chat/input/task-lists/native-chat-task-list'
import { useMemo } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type {
  NativeChatBlock,
  NativeChatToolCallBlock,
  NativeChatToolResultBlock
} from '#shared/native-chat/native-chat-types'
import { diffForToolCallRow } from '#shared/native-chat/tools/native-chat-diff'
import { nativeChatToolLineView } from '#shared/native-chat/tools/native-chat-tool-line-view'
import { pairToolBlocks } from '#shared/native-chat/tools/native-chat-tool-pairs'
import { NativeChatDiffView } from '../tools/diffs/NativeChatDiffView'
import {
  NativeChatCommandMetadata,
  NativeChatToolName
} from '../tools/lines/NativeChatToolAnnotations'
import { NativeChatToolOutput } from '../tools/lines/NativeChatToolOutput'

function CallFrame({
  call,
  result
}: {
  call: NativeChatToolCallBlock
  result: NativeChatToolResultBlock | undefined
}): React.JSX.Element | null {
  const t = useTranslate()
  const view = useMemo(() => nativeChatToolLineView(call, result, false), [call, result])
  const diff = useMemo(() => diffForToolCallRow(call, false), [call])
  const target = view.label?.fullCommand ?? view.label?.target ?? null
  return (
    <div
      data-native-chat-live-call=""
      className="mt-1.5 overflow-hidden rounded-lg border border-chat-code-border bg-chat-code-surface"
    >
      <div className="flex min-w-0 items-baseline gap-2 px-2.5 py-1.5 text-xs text-chat-foreground-faint">
        <span className="shrink-0">{t('studio.chat.tool', 'Tool:')}</span>
        <span className="shrink-0 font-semibold text-chat-foreground-strong">
          <NativeChatToolName name={call.name} mcpIdentity={call.mcpIdentity} />
        </span>
        {target ? (
          <span dir="auto" title={target} className="min-w-0 truncate font-mono">
            {target}
          </span>
        ) : null}
        <NativeChatCommandMetadata block={call} />
      </div>
      {diff || view.body ? (
        // The frame is the border, and the newest lines show first.
        <div className="flex max-h-44 flex-col-reverse overflow-y-auto border-t border-chat-code-border scrollbar-sleek [&_[data-native-chat-code-content]]:max-h-none [&_[data-native-chat-code-content]]:rounded-none [&_[data-native-chat-code-content]]:border-0">
          {diff ? (
            <NativeChatDiffView lines={diff} />
          ) : view.body ? (
            <NativeChatToolOutput body={view.body} />
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

/** The call a running step is at; until that returns something, the last output stays above it. */
export function NativeChatLiveCallFrame({
  blocks
}: {
  blocks: readonly NativeChatBlock[]
}): React.JSX.Element {
  const shown = useMemo(() => {
    const pairs = pairToolBlocks(blocks).filter(({ call }) => call)
    const latest = pairs.at(-1)
    const answered = latest?.result ? undefined : pairs.findLast(({ result }) => result)
    return [answered, latest].flatMap((pair) =>
      pair?.call ? [{ call: pair.call, result: pair.result }] : []
    )
  }, [blocks])
  return (
    <>
      {occurrenceKeyed(shown, ({ call }) => call.callId ?? call.name).map(
        ([{ call, result }, key]) => (
          <CallFrame key={key} call={call} result={result} />
        )
      )}
    </>
  )
}
