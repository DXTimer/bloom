// One row per server: the Bots section can show only the main one of a server, with the others behind it.
// It is only how this app shows them. They keep running, and the main one's row says what they need.
import {
  LOCAL_EXECUTION_HOST_ID,
  parseExecutionHostId,
  type ExecutionHostId
} from '../../execution-host/execution-host'
import { parseRelayedWslHostEnvironmentId } from '../../remote-runtime/relay/relayed-wsl-host-id'
import type { WorktreeStatus } from '../../worktree/row-display/worktree-status-rollup'

/** The choice that gives every bot of a server a row of its own; any other one is the key of its main row. */
const SEPARATE = 'all'

/** Separate rows, remembering the main one for the way back. */
export const separateChoice = (main: string): string => `${SEPARATE} ${main}`
const isSeparate = (choice: string | undefined): boolean =>
  choice === SEPARATE || choice?.startsWith(`${SEPARATE} `) === true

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
    if (isSeparate(choice) || rows.length < 2 || isShared(hostId)) {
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

/** The rows of a server with more than one: under its main one, or each on its own. */
export type ServerRows<E extends MainBotEntry = MainBotEntry> = {
  hostId: ExecutionHostId
  rows: readonly E[]
  /** The main one, now or before they were separated; a server without a group has none until one is chosen. */
  main: string | undefined
  separate: boolean
}

/** Every server whose rows can stand under one; this computer only after a choice for it. */
export function serversByHost<E extends MainBotEntry>(
  entries: readonly E[],
  choices: MainBotChoices,
  isShared: (hostId: ExecutionHostId) => boolean
): Map<ExecutionHostId, ServerRows<E>> {
  const mains = mainBotsByHost(entries, choices, isShared)
  const servers = new Map<ExecutionHostId, ServerRows<E>>()
  for (const [hostId, rows] of botEntriesByHost(entries)) {
    const choice = choices[hostId]
    const here = isThisComputer(hostId)
    if (rows.length < 2 || isShared(hostId) || (here && choice === undefined)) {
      continue
    }
    const now = mains.get(hostId)
    const before = rows.find(({ id }) => choice === separateChoice(id))?.id
    servers.set(hostId, {
      hostId,
      rows,
      main: now ?? before ?? (here ? undefined : oldestGroup(rows)),
      separate: now === undefined
    })
  }
  return servers
}

/**
 * Separate rows of one server stand together, right below its main one. Only rows in the same folder, or all
 * loose ones, can; `placeOf` says where one is.
 */
export function keepServersTogether<R extends { id: string }>(
  rows: readonly R[],
  servers: Iterable<ServerRows>,
  placeOf: PlaceOf
): readonly R[] {
  let result = rows
  for (const { rows: own, main, separate } of servers) {
    if (!separate || main === undefined) {
      continue
    }
    const ids = new Set(own.map(({ id }) => id))
    const byPlace = new Map<string | undefined, R[]>()
    for (const row of result) {
      if (ids.has(row.id)) {
        const place = placeOf(row.id)
        byPlace.set(place, [...(byPlace.get(place) ?? []), row])
      }
    }
    for (const block of byPlace.values()) {
      const first = block.find(({ id }) => id === main) ?? block[0]
      const rest = new Set(block.filter((row) => row !== first))
      result = result.flatMap((row) =>
        row === first ? [row, ...rest] : rest.has(row) ? [] : [row]
      )
    }
  }
  return result
}

type PlaceOf = (id: string) => string | undefined

/** The main row whose place counts for this one, which only follows it; undefined for any other row. */
function followedBy(
  id: string,
  servers: Iterable<ServerRows>,
  moving: readonly string[],
  placeOf: PlaceOf
): string | undefined {
  for (const { rows, main, separate } of servers) {
    if (
      separate &&
      main !== undefined &&
      rows.some((row) => row.id === id) &&
      // Among themselves their own places count.
      !rows.some((row) => moving.includes(row.id))
    ) {
      return placeOf(main) === placeOf(id) ? main : undefined
    }
  }
  return undefined
}

/** This order as far as saved places go: without the rows that only follow their main one. */
export function withoutFollowers(
  ids: readonly string[],
  servers: ReadonlyMap<ExecutionHostId, ServerRows>,
  moving: readonly string[],
  placeOf: PlaceOf
): string[] {
  const here = new Set(ids)
  return ids.filter((id) => {
    const main = followedBy(id, servers.values(), moving, placeOf)
    return main === undefined || main === id || !here.has(main)
  })
}

/** Where a drop beside a row is saved: anywhere among the rows of a server is right after its main one. */
export function besideMain<T extends { relativeTo?: string; after?: boolean }>(
  target: T,
  servers: ReadonlyMap<ExecutionHostId, ServerRows>,
  moving: readonly string[],
  placeOf: PlaceOf
): T {
  const { relativeTo } = target
  const main = relativeTo && followedBy(relativeTo, servers.values(), moving, placeOf)
  return main && main !== relativeTo ? { ...target, relativeTo: main, after: true } : target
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

/** What a main row says first: a question, a failure, work of any, then what may not have ended well. */
const PRESSING: readonly WorktreeStatus[] = [
  'permission',
  'failed',
  'working',
  'monitoring',
  'unconfirmed'
]

/** The main row's sign: the most pressing of its own and those behind it, else its own. */
export function mainBotStatus<S extends WorktreeStatus | null>(
  own: S,
  behind: readonly WorktreeStatus[]
): S | WorktreeStatus {
  return PRESSING.find((status) => status === own || behind.includes(status)) ?? own
}
