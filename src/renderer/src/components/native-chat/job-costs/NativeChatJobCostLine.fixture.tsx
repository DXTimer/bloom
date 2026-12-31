import type { JobCost, JobCostAgent, JobCostAmount } from '#shared/job-costs/job-cost'
import type { NativeChatMessage } from '#shared/native-chat/native-chat-types'
import { defineFixture } from '../../../component-fixtures/component-fixture'
import { NativeChatMessageList } from '../NativeChatMessageList'
import { NativeChatJobCostLine } from './NativeChatJobCostLine'

const limit = (
  percent: number,
  over: Partial<Extract<JobCostAmount, { kind: 'limit' }>> = {}
): JobCostAmount => ({
  kind: 'limit',
  provider: 'claude',
  limit: 'session',
  place: null,
  percent,
  rough: false,
  ...over
})
const weekly = (percent: number) => limit(percent, { limit: 'weekly' })
const codex = (percent: number) => limit(percent, { provider: 'codex' })
const tokens = (count: number): JobCostAmount => ({ kind: 'tokens', tokens: count })
const money = (usd: number): JobCostAmount => ({ kind: 'money', usd })

const agent = (key: string, amounts: JobCostAmount[], over: Partial<JobCostAgent> = {}) => ({
  key,
  role: 'worker' as const,
  name: 'Codex',
  task: 'Check the repair',
  tries: 1,
  place: null,
  agents: 1,
  amounts,
  unknown: amounts.length === 0,
  ...over
})

const lead = (amounts: JobCostAmount[]) =>
  agent('lead', amounts, { role: 'lead', name: 'Poppy', task: null })

const job = (jobId: string, agents: JobCostAgent[], over: Partial<JobCost> = {}): JobCost => ({
  jobId,
  running: false,
  agentCount: agents.length,
  workedMs: 6 * 60_000,
  agents,
  endedAt: 1_700_000_360_000,
  lastTurnItemId: 'turn-1',
  lastUserItemId: 'user-1',
  amounts: [limit(3)],
  unknown: false,
  ...over
})

const share = job('share', [lead([limit(2.1)]), agent('w1', [limit(0.9)], { name: 'Claude' })])
const jobs: [JobCost, boolean?][] = [
  [share],
  [
    job('money', [lead([money(0.52)]), agent('w1', [money(0.19)], { tries: 2 })], {
      amounts: [money(0.71)]
    })
  ],
  [
    job('weekly', [lead([weekly(0.21)]), agent('w1', [weekly(0.09)], { name: 'Claude' })], {
      amounts: [weekly(0.3)]
    })
  ],
  [
    job('tokens', [lead([tokens(812_000)]), agent('w1', [tokens(1_430_000)], { name: 'Claude' })], {
      amounts: [tokens(2_242_000)]
    })
  ],
  [job('silent', [lead([])], { amounts: [], unknown: true, workedMs: 2 * 60_000 })],
  [
    job(
      'mixed',
      [
        lead([limit(0.4)]),
        agent('w1', [codex(4.2)], {
          task: 'Go through every place where a refund is written and say what else can go wrong'
        }),
        agent('w2', [], { name: null, task: 'Try it on the server', place: 'Workshop' })
      ],
      { amounts: [limit(0.4), codex(4.2)], unknown: true, workedMs: 65 * 60_000 }
    )
  ],
  [
    job('stopped', [lead([limit(0, { rough: true })])], {
      amounts: [limit(0, { rough: true })]
    }),
    true
  ]
]

const openAll = (frame: HTMLElement): Promise<void> => {
  frame.querySelectorAll<HTMLElement>('[data-native-chat-job-cost] > button').forEach((button) => {
    button.click()
  })
  return new Promise((resolve) => setTimeout(resolve, 400))
}

const lines = (
  <div className="native-chat-appearance flex flex-col gap-4 bg-chat-pane p-4">
    {jobs.map(([cost, stopped]) => (
      <NativeChatJobCostLine key={cost.jobId} job={cost} stopped={stopped} />
    ))}
  </div>
)

export const folded = defineFixture({ look: 'studio', width: 640, render: () => lines })
export const open = defineFixture({
  look: 'studio',
  width: 640,
  render: () => lines,
  interact: openAll
})
export const narrow = defineFixture({
  look: 'studio',
  width: 300,
  render: () => lines,
  interact: openAll
})

const START = 1_700_000_000_000
const message = (
  id: string,
  role: 'user' | 'assistant',
  text: string,
  at: number
): NativeChatMessage => ({
  id,
  role,
  timestamp: START + at * 60_000,
  source: 'transcript',
  blocks: [{ type: 'text', text }]
})

// The second message was typed while the first job ran, so it is dated before that job's end.
export const inChat = defineFixture({
  look: 'studio',
  width: 720,
  render: () => (
    <div className="native-chat-appearance flex h-[460px] flex-col bg-chat-pane pb-3">
      <NativeChatMessageList
        session={{
          agent: 'claude',
          sessionId: 'job-cost',
          messages: [
            message('user-1', 'user', 'Customers are charged twice after a refund. Repair it.', 0),
            message(
              'answer-1',
              'assistant',
              'A refund left the old renewal in place. Repaired.',
              5
            ),
            message('user-2', 'user', 'And tell me which customers it hit.', 5.5),
            message('answer-2', 'assistant', 'Three, all with a yearly plan.', 7)
          ],
          status: 'ready',
          readPhase: 'ready',
          hasMore: false,
          loadingEarlier: false,
          olderHistoryGeneration: 0,
          loadEarlier: async () => 'applied'
        }}
        isWorking={false}
        expandSignal={false}
        timedRows={[
          {
            key: 'job-cost',
            at: share.endedAt,
            closesTurn: ['turn-1', 'user-1'],
            node: <NativeChatJobCostLine job={share} />
          }
        ]}
      />
    </div>
  )
})
