// The times of a card's steps the day after, past midnight and a year later.
import type { NativeChatMessage } from '#shared/native-chat/native-chat-types'
import { defineFixture } from '../../../component-fixtures/component-fixture'
import { NativeChatMessageList } from '../NativeChatMessageList'

const at = (daysAgo: number, hour: number, minute: number): number => {
  const date = new Date()
  date.setDate(date.getDate() - daysAgo)
  return date.setHours(hour, minute, 0, 0)
}

const says = (
  id: string,
  role: 'user' | 'assistant',
  text: string,
  timestamp: number
): NativeChatMessage => ({
  id,
  role,
  timestamp,
  source: 'transcript',
  blocks: [{ type: 'text', text }]
})

const ran = (
  id: string,
  description: string,
  timestamp: number,
  failed = false
): NativeChatMessage => ({
  id,
  role: 'assistant',
  timestamp,
  source: 'transcript',
  blocks: [
    {
      type: 'tool-call',
      name: 'Bash',
      input: { command: `check ${id}`, description },
      callId: id,
      state: failed ? 'failed' : 'completed'
    },
    { type: 'tool-result', output: id, callId: id, isError: failed }
  ]
})

/** Work from `days` ago; `past` midnight its last steps stand on the next day. */
function Chat({ days, past = false }: { days: number; past?: boolean }): React.JSX.Element {
  const start = (minute: number): number => at(days, past ? 23 : 16, minute)
  const late = (hour: number, minute: number): number =>
    past ? at(days - 1, hour, minute) : start(minute)
  return (
    <div className="native-chat-appearance flex h-[420px] flex-col bg-chat-pane pb-3">
      <NativeChatMessageList
        session={{
          agent: 'claude',
          sessionId: 'step-times',
          messages: [
            says('ask', 'user', 'Stop the workers and keep their work.', start(22)),
            ran(
              'stop',
              'Stop all workers, check their work is kept and mark them',
              start(23),
              true
            ),
            ran('see', 'See whose test app is still open', start(23)),
            says('said', 'assistant', 'It is the test app that was still open.', late(0, 5)),
            ran(
              'close',
              'Close the leftover test app and see if anything still runs',
              late(10, 23)
            ),
            says('end', 'assistant', '**Everything is paused.** All work is kept.', late(10, 24))
          ],
          status: 'ready',
          readPhase: 'ready',
          hasMore: false,
          loadingEarlier: false,
          olderHistoryGeneration: 0,
          loadEarlier: async () => 'applied'
        }}
        isWorking={false}
        expandSignal
      />
    </div>
  )
}

const chat = (props: Parameters<typeof Chat>[0], width = 760): ReturnType<typeof defineFixture> =>
  defineFixture({ look: 'studio', width, render: () => <Chat {...props} /> })

export const today = chat({ days: 0 })
export const yesterday = chat({ days: 1 })
export const yesterdayNarrow = chat({ days: 1 }, 420)
export const pastMidnight = chat({ days: 1, past: true })
export const pastMidnightNarrow = chat({ days: 1, past: true }, 420)
export const earlier = chat({ days: 5, past: true })
export const longAgo = chat({ days: 400, past: true })
