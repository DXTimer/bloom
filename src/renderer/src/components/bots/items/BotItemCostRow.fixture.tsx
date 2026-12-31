import type { BotItemJobCost } from '#shared/job-costs/job-cost'
import { defineFixture } from '../../../component-fixtures/component-fixture'
import { BotItemCost } from './BotItemCostRow'

const cost: BotItemJobCost = {
  jobs: 3,
  agentCount: 4,
  workedMs: 42 * 60_000,
  running: false,
  ownPartShared: false,
  amounts: [
    {
      kind: 'limit',
      provider: 'claude',
      limit: 'weekly',
      place: null,
      percent: 0.8,
      rough: false
    }
  ],
  unknown: false
}

export const totals = defineFixture({
  look: 'studio',
  width: 320,
  render: () => (
    <div className="flex flex-col gap-4 bg-sidebar p-4">
      {[
        cost,
        { ...cost, jobs: 1, agentCount: 1, running: true, amounts: [], unknown: true },
        { ...cost, ownPartShared: true, unknown: true }
      ].map((shown) => (
        <dl
          key={String(shown.jobs) + String(shown.ownPartShared)}
          className="grid grid-cols-[84px_minmax(0,1fr)] gap-x-2 text-xs"
        >
          <BotItemCost cost={shown} />
        </dl>
      ))}
    </div>
  )
})
