// One row per server: the Bots section can show only the main one of a server, with the others behind it.
// It is only how this app shows them. They keep running, and the main one's row says what they need.
import {
  LOCAL_EXECUTION_HOST_ID,
  parseExecutionHostId,
  type ExecutionHostId
} from '../../execution-host/execution-host'
import { parseRelayedWslHostEnvironmentId } from '../../remote-runtime/relay/relayed-wsl-host-id'
import type { WorktreeStatus } from '../../worktree/row-display/worktree-status-rollup'
import { botStatusNeedsAttention } from './bot-collapsed-preview'

/** The choice that lists every bot of a server; any other one is the key of its main row. */
export const ALL_BOTS = 'all'

/** What was chosen for each server, by its host id. A server that is not in it shows its default. */
export type MainBotChoices = Readonly<Record<string, string>>

export type MainBotEntry =
  | { kind: 'bot'; id: string; bot: { hostId: ExecutionHostId } }
  | { kind: 'group'; id: string; group: { hostId: ExecutionHostId; createdAt: number } }

export const mainBotEntryHost = (entry: MainBotEntry): ExecutionHostId =>
  entry.kind === 'bot' ? entry.bot.hostId : entry.group.hostId

/** This computer and its own WSL list every bot until the person chooses otherwise. */
function isThisComputer(hostId: ExecutionHostId): boolean {
  const host = parseExecutionHostId(hostId)
  return (
    hostId === LOCAL_EXECUTION_HOST_ID ||
    (host?.kind === 'runtime' && parseRelayedWslHostEnvironmentId(host.environmentId) !== null)
  )
}

export function normalizeMainBotChoices(value: unknown): MainBotChoices {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? Object.fromEntries(
        Object.entries(value).filter(
          (choice): choice is [string, string] => typeof choice[1] === 'string' && choice[1] !== ''
        )
      )
    : {}
}

/** The rows of each host, in list order. */
export function botEntriesByHost<E extends MainBotEntry>(
  entries: readonly E[]
): Map<ExecutionHostId, E[]> {
  const byHost = new Map<ExecutionHostId, E[]>()
  for (const entry of entries) {
    const hostId = mainBotEntryHost(entry)
    const rows = byHost.get(hostId)
    if (rows) {
      rows.push(entry)
    } else {
      byHost.set(hostId, [entry])
    }
  }
  return byHost
}

/** The main row of each host that shows only one. `isShared`: another person's computer, never folded. */
export function mainBotsByHost(
  entries: readonly MainBotEntry[],
  choices: MainBotChoices,
  isShared: (hostId: ExecutionHostId) => boolean
): Map<ExecutionHostId, string> {
  const mains = new Map<ExecutionHostId, string>()
  for (const [hostId, rows] of botEntriesByHost(entries)) {
    const choice = choices[hostId]
    if (choice === ALL_BOTS || rows.length < 2 || isShared(hostId)) {
      continue
    }
    const main = rows.some(({ id }) => id === choice)
      ? choice
      : isThisComputer(hostId)
        ? undefined
        : oldestGroup(rows)
    if (main !== undefined) {
      mains.set(hostId, main)
    }
  }
  return mains
}

/** The oldest, so a group made later does not take its place. */
function oldestGroup(rows: readonly MainBotEntry[]): string | undefined {
  let oldest: Extract<MainBotEntry, { kind: 'group' }> | undefined
  for (const row of rows) {
    if (row.kind === 'group' && (!oldest || row.group.createdAt < oldest.group.createdAt)) {
      oldest = row
    }
  }
  return oldest?.id
}

/**
 * Puts the listed rows of a server behind its main one. `stays` keeps a row in the list, such as the open
 * one. A main row that is not listed itself hides nothing: what waits there would have no row to say so.
 */
export function putBehindMain<E extends MainBotEntry>(
  listed: readonly E[],
  mains: ReadonlyMap<ExecutionHostId, string>,
  stays: ReadonlySet<string>
): { shown: readonly E[]; behind: ReadonlyMap<string, readonly E[]> } {
  const ids = new Set(listed.map(({ id }) => id))
  const behind = new Map<string, E[]>()
  const shown = listed.filter((entry) => {
    const main = mains.get(mainBotEntryHost(entry))
    if (main === undefined || main === entry.id || stays.has(entry.id) || !ids.has(main)) {
      return true
    }
    const hidden = behind.get(main)
    if (hidden) {
      hidden.push(entry)
    } else {
      behind.set(main, [entry])
    }
    return false
  })
  return behind.size > 0 ? { shown, behind } : { shown: listed, behind }
}

/** These rows with the ones behind them, for what counts or looks through all. */
export function withBehindMain<E extends { id: string }>(
  entries: readonly E[],
  behind: ReadonlyMap<string, readonly E[]>
): readonly E[] {
  return behind.size > 0
    ? entries.flatMap((entry) => [entry, ...(behind.get(entry.id) ?? [])])
    : entries
}

const isWorking = (status: WorktreeStatus): boolean =>
  status === 'working' || status === 'monitoring'

/** The main row's sign: a wait or failure of its own, then one behind it, then work of any, then its own. */
export function mainBotStatus<S extends WorktreeStatus | null>(
  own: S,
  behind: readonly WorktreeStatus[]
): S | WorktreeStatus {
  if (own !== null && botStatusNeedsAttention(own)) {
    return own
  }
  return (
    behind.find((status) => status === 'permission') ??
    behind.find(botStatusNeedsAttention) ??
    (own !== null && isWorking(own) ? own : (behind.find(isWorking) ?? own))
  )
}
