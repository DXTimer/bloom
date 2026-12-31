// Every priced request of one conversation, from the agent's own files, with the parsers and price
// tables the usage view and automation runs use. Files only grow, so a later read takes the new end.
import { createReadStream } from 'node:fs'
import { readdir } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { isDefinitiveAbsence } from '#shared/errors/definitive-filesystem-absence'
import { totalClaudeTokens } from '../claude-usage/claude-billable-tokens'
import {
  estimateCostUsd as claudeCostUsd,
  longContextTurnTokens
} from '../claude-usage/claude-model-pricing'
import {
  readClaudeUsageScanFile,
  type ClaudeUsageParsedSourceTurn
} from '../claude-usage/transcript-record-parser'
import { estimateCostUsd as codexCostUsd } from '../codex-usage/codex-usage-cost-estimate'
import {
  parseCodexUsageRecord,
  type CodexUsageParseContext
} from '../codex-usage/codex-usage-record-parser'
import { resolveSessionFilePath } from '../native-chat/session-file-resolver'
import { splitTranscriptStreamLines } from '../native-chat/transcript-streaming/transcript-stream-lines'
import {
  isZstdTranscriptPath,
  zstdTranscriptStream
} from '../native-chat/transcript-streaming/transcript-zstd-decompression'
import {
  buildJsonlFileCheckpoint,
  openJsonlFileReader,
  resolveJsonlFileCheckpoint,
  validateJsonlFileReader,
  type JsonlFileCheckpoint
} from '../usage/source-input/jsonl/jsonl-file-checkpoint'
import { visitJsonlLinesFromOffset } from '../usage/source-input/jsonl/jsonl-line-offsets'
import { releaseJsonlReadStream } from '../usage/source-input/jsonl/jsonl-file-snapshot'
import type { PricedRequest } from './usage-by-turn'
import type { JobCostProvider } from '#shared/job-costs/job-cost'

/** `complete` is false when a file that should be there was not: the sum may be too low. */
export type AgentRequests = { requests: PricedRequest[]; complete: boolean }

export type AgentConversation = {
  provider: JobCostProvider
  /** Every id the provider gave this chat, oldest first. */
  nativeIds: readonly string[]
  /** Codex helper threads, which write files of their own. */
  helperIds: readonly string[]
  cwd?: string
}

const MAX_CACHED_FILES = 48

type ClaudeFile = {
  checkpoint: JsonlFileCheckpoint | null
  turns: Map<string, ClaudeUsageParsedSourceTurn>
}
type CodexRequest = PricedRequest & { key: string }
type CodexFile = {
  checkpoint: JsonlFileCheckpoint | null
  context: CodexUsageParseContext
  forked: boolean
  requests: CodexRequest[]
}

class RecentFiles<T> {
  private readonly files = new Map<string, T>()

  get(path: string): T | undefined {
    return this.files.get(path)
  }

  set(path: string, file: T): void {
    this.files.delete(path)
    this.files.set(path, file)
    const [oldest] = this.files.keys()
    if (this.files.size > MAX_CACHED_FILES && oldest !== undefined) {
      this.files.delete(oldest)
    }
  }
}

const claudeFiles = new RecentFiles<ClaudeFile>()
const codexFiles = new RecentFiles<CodexFile>()

function largerTokens(
  a: ClaudeUsageParsedSourceTurn,
  b: ClaudeUsageParsedSourceTurn
): ClaudeUsageParsedSourceTurn {
  return {
    ...a,
    inputTokens: Math.max(a.inputTokens, b.inputTokens),
    outputTokens: Math.max(a.outputTokens, b.outputTokens),
    cacheReadTokens: Math.max(a.cacheReadTokens, b.cacheReadTokens),
    cacheWriteTokens: Math.max(a.cacheWriteTokens, b.cacheWriteTokens),
    cacheWrite1hTokens: Math.max(a.cacheWrite1hTokens, b.cacheWrite1hTokens)
  }
}

/** The same request can stand in several files or rows; it counts once, at its fullest. */
function mergeClaudeTurns(
  into: Map<string, ClaudeUsageParsedSourceTurn>,
  turns: Iterable<ClaudeUsageParsedSourceTurn>
): void {
  for (const turn of turns) {
    const key = turn.dedupeKey ?? `${turn.sessionId}:${turn.timestamp}:${turn.outputTokens}`
    const known = into.get(key)
    into.set(key, known ? largerTokens(known, turn) : turn)
  }
}

async function readClaudeFile(path: string): Promise<ClaudeFile> {
  const known = claudeFiles.get(path)
  const scan = await readClaudeUsageScanFile(
    path,
    known?.checkpoint && {
      ...known.checkpoint,
      lineCount: 0,
      ownedTokenMaxima: [],
      projections: [],
      encounterOrder: []
    }
  )
  const turns = scan.resumed && known ? new Map(known.turns) : new Map()
  mergeClaudeTurns(turns, scan.turns)
  const file = { checkpoint: scan.checkpoint, turns }
  claudeFiles.set(path, file)
  return file
}

/** Subagents of a Claude chat write beside it, in a folder named after the session. */
async function claudeSubagentFiles(path: string): Promise<string[]> {
  const folder = join(dirname(path), basename(path, '.jsonl'))
  const entries = await readdir(folder, { recursive: true, withFileTypes: true }).catch(
    (error: unknown) => {
      if (isDefinitiveAbsence(error)) {
        return []
      }
      throw error
    }
  )
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.jsonl'))
    .map((entry) => join(entry.parentPath, entry.name))
}

function pricedClaudeTurn(turn: ClaudeUsageParsedSourceTurn): PricedRequest {
  const longContext = longContextTurnTokens(turn.model, turn)
  return {
    at: Date.parse(turn.timestamp),
    usd: claudeCostUsd(turn.model, longContext ? { ...turn, longContext } : turn),
    tokens: totalClaudeTokens(turn),
    turnId: null
  }
}

async function readClaudeRequests({ nativeIds, cwd }: AgentConversation): Promise<AgentRequests> {
  const turns = new Map<string, ClaudeUsageParsedSourceTurn>()
  let complete = nativeIds.length > 0
  for (const id of nativeIds) {
    const path = await resolveSessionFilePath('claude', id, { hostOnly: true, cwd })
    if (!path) {
      complete = false
      continue
    }
    for (const file of [path, ...(await claudeSubagentFiles(path))]) {
      mergeClaudeTurns(turns, (await readClaudeFile(file)).turns.values())
    }
  }
  return { requests: [...turns.values()].map(pricedClaudeTurn), complete }
}

const newCodexFile = (path: string): CodexFile => ({
  checkpoint: null,
  forked: false,
  requests: [],
  context: {
    sessionId: basename(path, '.jsonl'),
    rootSessionId: null,
    sessionCwd: null,
    currentCwd: null,
    currentModel: null,
    previousTotals: null
  }
})

function addCodexLine(file: CodexFile, line: string): boolean {
  if (line.includes('"session_meta"') && /"forked_from_id"\s*:\s*"/.test(line)) {
    file.forked = true
  }
  const event = parseCodexUsageRecord(line, file.context)
  if (!event) {
    return false
  }
  file.requests.push({
    key: event.eventKey,
    at: Date.parse(event.timestamp),
    usd: codexCostUsd(event.model, event),
    tokens: event.totalTokens,
    turnId: file.context.currentTurnId ?? null
  })
  return true
}

async function readCodexFile(path: string): Promise<CodexFile> {
  if (isZstdTranscriptPath(path)) {
    const file = newCodexFile(path)
    const raw = createReadStream(path)
    const decoded = zstdTranscriptStream(raw)
    try {
      for await (const { line } of splitTranscriptStreamLines(decoded)) {
        addCodexLine(file, line)
      }
    } finally {
      decoded.destroy()
      await releaseJsonlReadStream(raw)
    }
    return file
  }
  let known = codexFiles.get(path)
  for (;;) {
    const reader = await openJsonlFileReader(path)
    try {
      const resume =
        known?.checkpoint && (await resolveJsonlFileCheckpoint(path, known.checkpoint, reader))
      const file: CodexFile =
        resume && known
          ? { ...known, context: { ...known.context }, requests: [...known.requests] }
          : newCodexFile(path)
      const start = resume?.parsedBytes ?? 0
      let parsedBytes = start
      let countedOpenLine = false
      await visitJsonlLinesFromOffset(
        path,
        start,
        (line, endOffset, terminated) => {
          const counted = addCodexLine(file, line)
          if (terminated) {
            parsedBytes = endOffset
          } else {
            countedOpenLine ||= counted
          }
        },
        reader
      )
      // An unfinished last line already counted would count again from here.
      file.checkpoint = countedOpenLine
        ? null
        : await buildJsonlFileCheckpoint(path, parsedBytes, null, reader)
      if (!(await validateJsonlFileReader(reader, resume))) {
        known = undefined
        continue
      }
      codexFiles.set(path, file)
      return file
    } finally {
      await reader.handle.close()
    }
  }
}

async function readCodexRequests(
  { nativeIds, helperIds }: AgentConversation,
  ownTurnIds: ReadonlySet<string>
): Promise<AgentRequests> {
  const requests = new Map<string, PricedRequest>()
  const leadTurnIds = new Set<string>()
  let complete = nativeIds.length > 0
  const read = async (id: string, helper: boolean): Promise<void> => {
    const path = await resolveSessionFilePath('codex', id, {
      hostOnly: true,
      includeCompressedCodex: true
    })
    if (!path) {
      complete = false
      return
    }
    const file = await readCodexFile(path)
    for (const { key, ...request } of file.requests) {
      const { turnId } = request
      // A fork's file begins with a copy of the other chat, under that chat's turn ids.
      const copied =
        turnId !== null &&
        (helper ? leadTurnIds.has(turnId) : file.forked && !ownTurnIds.has(turnId))
      if (!copied) {
        requests.set(key, helper ? { ...request, turnId: null } : request)
      }
      if (!helper && turnId !== null) {
        leadTurnIds.add(turnId)
      }
    }
  }
  for (const id of nativeIds) {
    await read(id, false)
  }
  for (const id of helperIds) {
    await read(id, true)
  }
  return { requests: [...requests.values()], complete }
}

export function readAgentRequests(
  conversation: AgentConversation,
  ownTurnIds: ReadonlySet<string>
): Promise<AgentRequests> {
  return conversation.provider === 'claude'
    ? readClaudeRequests(conversation)
    : readCodexRequests(conversation, ownTurnIds)
}
