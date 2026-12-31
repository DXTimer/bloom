/** What a job cost: the agent that did it and every worker it started, as figures only. */

export type JobCostProvider = 'claude' | 'codex'

/** The limit a share is of: the 5-hour one where the account has it, else the weekly, else the monthly. */
export type JobCostLimit = 'session' | 'weekly' | 'monthly'

export type JobCostAmount =
  | {
      kind: 'limit'
      provider: JobCostProvider
      limit: JobCostLimit
      place: string | null
      percent: number
      /** Read off a meter of whole percents, so below 1 it only says "less than 1%". */
      rough: boolean
    }
  | { kind: 'money'; usd: number }
  /** Where nothing tells the share of a limit or a price. */
  | { kind: 'tokens'; tokens: number }

export type JobCostSum = {
  amounts: JobCostAmount[]
  /** Part of the work, or all of it when `amounts` is empty, has no known cost. */
  unknown: boolean
}

export type JobCostAgent = JobCostSum & {
  key: string
  role: 'lead' | 'worker'
  name: string | null
  /** The worker's task title, read live and never saved with the figures. */
  task: string | null
  tries: number
  /** The paired computer it ran on; null for this one. */
  place: string | null
  /** Agents behind this row: more than one when a paired computer's worker started its own. */
  agents: number
}

export type JobCost = JobCostSum & {
  jobId: string
  running: boolean
  agentCount: number
  workedMs: number
  agents: JobCostAgent[]
  /** The job's last turn in the chat it began in; the line stands there. */
  endedAt: number
  lastTurnItemId: string
  lastUserItemId: string | null
}

export type ChatJobCosts = { jobs: JobCost[] }

export type BotItemJobCost = JobCostSum & {
  jobs: number
  agentCount: number
  workedMs: number
  running: boolean
  /** A job served more than this item, so the agent's own part is left out here. */
  ownPartShared: boolean
}

/** What a paired computer answers for one worker it ran. */
export type RemoteWorkerCost = JobCostSum & { agents: number; workedMs: number }

export const JOB_COST_LINE_MIN_WORKED_MS = 2 * 60_000

/** A short answer without workers gets no line. */
export function showsJobCostLine(job: Pick<JobCost, 'running' | 'agentCount' | 'workedMs'>) {
  return !job.running && (job.agentCount > 1 || job.workedMs >= JOB_COST_LINE_MIN_WORKED_MS)
}
