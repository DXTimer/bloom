import { appendFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const paths = vi.hoisted(() => new Map<string, string>())
vi.mock('../native-chat/session-file-resolver', () => ({
  resolveSessionFilePath: async (_agent: string, id: string) => paths.get(id) ?? null
}))

import { readAgentRequests } from './agent-request-reader'

let folder = ''
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'job-costs-'))
})
afterEach(async () => {
  paths.clear()
  await rm(folder, { recursive: true, force: true })
})

async function file(id: string, name: string, lines: readonly object[]): Promise<string> {
  const path = join(folder, name)
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, lines.map((line) => `${JSON.stringify(line)}\n`).join(''))
  paths.set(id, path)
  return path
}

const claudeRow = (id: string, second: number, output: number) => ({
  type: 'assistant',
  sessionId: 's',
  timestamp: new Date(second * 1000).toISOString(),
  requestId: `r-${id}`,
  padding: 'x'.repeat(8_000),
  message: { id, model: 'claude-sonnet-4-5', usage: { input_tokens: 0, output_tokens: output } }
})
const claude = { provider: 'claude', helperIds: [] } as const
const total = (requests: readonly { usd: number | null }[]) =>
  Number(requests.reduce((sum, { usd }) => sum + (usd ?? 0), 0).toFixed(6))

it('counts a Claude request once across copies, streamed rows, subagents and a later read', async () => {
  const first = [
    claudeRow('m1', 1, 100_000),
    claudeRow('m2', 2, 1_000),
    claudeRow('m2', 2, 200_000)
  ]
  await file('old', 'old.jsonl', first)
  const path = await file('new', 'new.jsonl', [...first, claudeRow('m3', 3, 100_000)])
  await file('sub', 'new/subagents/agent-1.jsonl', [claudeRow('m4', 3, 100_000)])
  const read = () => readAgentRequests({ ...claude, nativeIds: ['old', 'new'] }, new Set())
  // 500k output tokens at $15 per million.
  expect(total((await read()).requests)).toBe(7.5)
  await appendFile(path, `${JSON.stringify(claudeRow('m3', 3, 200_000))}\n`)
  const again = await read()
  expect(total(again.requests)).toBe(9)
  expect(again).toMatchObject({ complete: true })
})

it('leaves a sum incomplete when a file is missing', async () => {
  await file('here', 'here.jsonl', [claudeRow('m1', 1, 100_000)])
  const { complete } = await readAgentRequests(
    { ...claude, nativeIds: ['here', 'gone'] },
    new Set()
  )
  expect(complete).toBe(false)
})

const codexTurn = (turnId: string, second: number, totalOutput: number, lastOutput: number) => {
  const timestamp = new Date(second * 1000).toISOString()
  const usage = (output: number) => ({
    input_tokens: 0,
    cached_input_tokens: 0,
    output_tokens: output,
    reasoning_output_tokens: 0,
    total_tokens: output
  })
  return [
    { timestamp, type: 'turn_context', payload: { turn_id: turnId, model: 'gpt-5' } },
    {
      timestamp,
      type: 'event_msg',
      payload: {
        type: 'token_count',
        info: { total_token_usage: usage(totalOutput), last_token_usage: usage(lastOutput) }
      }
    }
  ]
}

it("does not count the other chat's turns a forked Codex chat begins with", async () => {
  await file('fork', 'fork.jsonl', [
    { type: 'session_meta', payload: { id: 'fork', forked_from_id: 'parent' } },
    ...codexTurn('theirs', 10, 1_000_000, 1_000_000),
    ...codexTurn('ours', 11, 1_100_000, 100_000)
  ])
  const { requests } = await readAgentRequests(
    { provider: 'codex', nativeIds: ['fork'], helperIds: [] },
    new Set(['ours'])
  )
  expect(requests.map(({ turnId }) => turnId)).toEqual(['ours'])
  // 100k output tokens at $10 per million.
  expect(total(requests)).toBe(1)
})
