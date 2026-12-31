import type {
  BotItemJobCost,
  JobCost,
  JobCostAgent,
  JobCostAmount,
  JobCostSum
} from '#shared/job-costs/job-cost'
import { formatApiSpendUsd } from '#shared/agent-usage/display/api-spend-format'
import type { Translate } from '@/i18n/use-translate'

const PROVIDER_NAMES = { claude: 'Claude', codex: 'Codex' } as const

type LimitAmount = Extract<JobCostAmount, { kind: 'limit' }>

function shareWords({ percent }: LimitAmount, t: Translate): string {
  return percent < 1
    ? t('jobCosts.share.underOne', 'less than 1%')
    : t('jobCosts.share.about', 'about {{percent}}%', { percent: Math.round(percent) })
}

const limitsOf = ({ amounts }: JobCostSum): LimitAmount[] =>
  amounts.filter((amount) => amount.kind === 'limit')

function namedShareWords(amount: LimitAmount, t: Translate): string {
  const provider = PROVIDER_NAMES[amount.provider]
  const share = shareWords(amount, t)
  return amount.place === null
    ? t('jobCosts.limit.provider', '{{provider}} {{share}}', { provider, share })
    : t('jobCosts.limit.providerOnComputer', '{{provider}} on {{computer}} {{share}}', {
        provider,
        computer: amount.place,
        share
      })
}

function limitWords(limits: readonly LimitAmount[], t: Translate): string {
  const [only, ...others] = limits
  if (!only) {
    return ''
  }
  if (others.length > 0) {
    return t('jobCosts.limit.several', '5-hour limits: {{shares}}', {
      shares: limits.map((amount) => namedShareWords(amount, t)).join(', ')
    })
  }
  const share = shareWords(only, t)
  return only.place === null
    ? t('jobCosts.limit.plain', '{{share}} of the 5-hour limit', { share })
    : t('jobCosts.limit.onComputer', '{{share}} of the 5-hour limit on {{computer}}', {
        share,
        computer: only.place
      })
}

function sumWords(sum: JobCostSum, limits: string, t: Translate): string {
  if (sum.amounts.length === 0) {
    return t('jobCosts.unknown', 'cost not known')
  }
  const money = sum.amounts.flatMap((amount) =>
    amount.kind === 'money' ? [formatApiSpendUsd(amount.usd)] : []
  )
  const part = sum.unknown ? t('jobCosts.partUnknown', 'part not known') : ''
  return [...money, limits, part].filter(Boolean).join(', ')
}

/** Limits of different sign-ins are never added up, so each is named once there are more. */
export const jobCostWords = (sum: JobCostSum, t: Translate): string =>
  sumWords(sum, limitWords(limitsOf(sum), t), t)

/** An agent's own figure; the line above it already says what the shares are of. */
export function jobCostAgentWords(agent: JobCostSum, job: JobCostSum, t: Translate): string {
  const words = limitsOf(job).length > 1 ? namedShareWords : shareWords
  const shares = limitsOf(agent).map((amount) => words(amount, t))
  return sumWords(agent, shares.join(', '), t)
}

export function workedTimeWords(workedMs: number, t: Translate): string {
  const minutes = Math.round(workedMs / 60_000)
  if (minutes < 1) {
    return t('jobCosts.time.underMinute', 'less than a minute')
  }
  const hours = Math.floor(minutes / 60)
  const parts: string[] = []
  if (hours > 0) {
    parts.push(
      t('jobCosts.time.hours', '{{count}} hours', {
        count: hours,
        defaultValue_one: '{{count}} hour'
      })
    )
  }
  if (minutes % 60 > 0) {
    parts.push(
      t('jobCosts.time.minutes', '{{count}} minutes', {
        count: minutes % 60,
        defaultValue_one: '{{count}} minute'
      })
    )
  }
  return parts.join(' ')
}

export function agentCountWords(count: number, t: Translate): string {
  return t('jobCosts.agents', '{{count}} agents', { count, defaultValue_one: '{{count}} agent' })
}

export function jobCostAgentName({ name, role }: JobCostAgent, t: Translate): string {
  return (
    name ?? (role === 'lead' ? t('jobCosts.thisChat', 'This chat') : t('jobCosts.worker', 'Worker'))
  )
}

export function jobCostAgentDetail(agent: JobCostAgent, t: Translate): string {
  return [
    agent.task,
    agent.tries > 1 ? t('jobCosts.tries', '{{count}} tries', { count: agent.tries }) : null,
    agent.agents > 1
      ? t('jobCosts.withOwnWorkers', 'with its own workers: {{agents}}', {
          agents: agentCountWords(agent.agents, t)
        })
      : null,
    agent.place && t('jobCosts.onComputer', 'on {{computer}}', { computer: agent.place })
  ]
    .filter(Boolean)
    .join(', ')
}

/** Why the figures read as they do. */
export function jobCostNotes(
  job: Pick<JobCost, 'amounts' | 'unknown' | 'agentCount'>,
  t: Translate
) {
  return [
    job.amounts.some((amount) => amount.kind === 'limit')
      ? t('jobCosts.note.about', '“About”, because other chats used the same limit.')
      : null,
    job.amounts.some((amount) => amount.kind === 'money')
      ? t('jobCosts.note.listPrices', 'List prices; your bill can differ.')
      : null,
    !job.unknown
      ? null
      : job.agentCount === 1
        ? t('jobCosts.note.agentSilent', 'Bloom could not read what this agent used.')
        : t('jobCosts.note.someSilent', 'Bloom could not read what every agent used.')
  ]
    .filter(Boolean)
    .join(' ')
}

export function botItemCostWords(cost: BotItemJobCost, t: Translate): string {
  return [
    jobCostWords(cost, t),
    t('jobCosts.item.jobs', '{{count}} jobs', {
      count: cost.jobs,
      defaultValue_one: '{{count}} job'
    }),
    agentCountWords(cost.agentCount, t),
    workedTimeWords(cost.workedMs, t)
  ].join(', ')
}
