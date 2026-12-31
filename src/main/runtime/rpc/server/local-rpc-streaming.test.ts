// A native app reads these streams over the runtime's own socket. Losing the hold, the cleanup or a
// check here strands listeners in the host, starves it, or streams to a caller a single call refuses.
import '../dispatch/testing/unused-default-rpc-methods.test-fixture'
import { mkdtempSync, rmSync } from 'node:fs'
import { createConnection, type Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OrcaRuntimeService } from '../../orca-runtime'
import { defineStreamingMethod } from '../core'
import { readRuntimeMetadata } from './runtime-metadata'
import { OrcaRuntimeRpcServer } from './runtime-rpc'
import { waitFor } from './runtime-rpc-test-harness'

type Line = { id?: string; ok?: boolean; result?: unknown; error?: { code: string } }

const TIDY_UP = '33333333-3333-4333-8333-333333333333'

let userDataPath: string
let runtime: OrcaRuntimeService
let server: OrcaRuntimeRpcServer
let sockets: Socket[]
let emits: ((event: unknown) => void)[]
let stopped: number

beforeEach(async () => {
  userDataPath = mkdtempSync(join(tmpdir(), 'orca-local-stream-'))
  sockets = []
  emits = []
  stopped = 0
  runtime = new OrcaRuntimeService()
  // The two ways handlers end: one returns once subscribed, one waits; only the registry reaches both.
  const stream = (name: string, waits: boolean) =>
    defineStreamingMethod({
      name,
      permission: 'workspace',
      share: 'not-shared',
      callers: { phone: 'execution-host', teammate: { class: 'scoped', hostWindow: 'none' } },
      params: null,
      handler: async (_params, { connectionId }, emit) => {
        emits.push(emit)
        await new Promise<void>((resolve) => {
          runtime.parts.events.subscriptions.register(
            name,
            () => {
              stopped += 1
              resolve()
            },
            connectionId
          )
          if (!waits) {
            resolve()
          }
        })
      }
    })
  server = new OrcaRuntimeRpcServer({
    runtime,
    userDataPath,
    methods: [
      stream('agentSession.subscribeStatus', false),
      stream('terminal.subscribe', true),
      stream('session.tabs.subscribe', true)
    ]
  })
  await server.start()
})

afterEach(async () => {
  for (const socket of sockets) {
    socket.destroy()
  }
  await server.stop()
  rmSync(userDataPath, { recursive: true, force: true })
})

function open(request: Record<string, unknown>): { socket: Socket; lines: Line[] } {
  const metadata = readRuntimeMetadata(userDataPath)!
  const socket = createConnection(metadata.transports[0]!.endpoint)
  sockets.push(socket)
  const lines: Line[] = []
  let buffer = ''
  socket.setEncoding('utf8')
  socket.on('error', () => {})
  socket.on('data', (chunk: string) => {
    const parts = (buffer + chunk).split('\n')
    buffer = parts.pop()!
    lines.push(...parts.map((part) => JSON.parse(part) as Line))
  })
  socket.write(
    `${JSON.stringify({ id: 'stream-1', authToken: metadata.authToken, stream: true, ...request })}\n`
  )
  return { socket, lines }
}

describe('streams over the private local socket', () => {
  it('keeps a stream open after its handler returned, and stops it when the client leaves', async () => {
    const { socket, lines } = open({ method: 'agentSession.subscribeStatus' })
    await waitFor(() => emits.length === 1)
    emits[0]!({ type: 'removed', sessionIds: ['chat-1'] })
    emits[0]!({ type: 'removed', sessionIds: ['chat-2'] })
    await waitFor(() => lines.length === 2)
    expect(lines).toMatchObject([
      { id: 'stream-1', ok: true, result: { type: 'removed', sessionIds: ['chat-1'] } },
      { id: 'stream-1', ok: true, result: { type: 'removed', sessionIds: ['chat-2'] } }
    ])
    expect(stopped).toBe(0)
    socket.destroy()
    await waitFor(() => stopped === 1)
  })

  it('stops a stream whose handler never watches the connection', async () => {
    const { socket } = open({ method: 'terminal.subscribe' })
    await waitFor(() => emits.length === 1)
    socket.destroy()
    await waitFor(() => stopped === 1)
  })

  it('drops a client that stopped reading instead of buffering for it', async () => {
    const { socket } = open({ method: 'agentSession.subscribeStatus' })
    await waitFor(() => emits.length === 1)
    socket.pause()
    const megabyte = 'x'.repeat(1024 * 1024)
    for (let sent = 0; sent < 24; sent += 1) {
      emits[0]!({ type: 'removed', sessionIds: [megabyte] })
    }
    await waitFor(() => stopped === 1)
  })

  it('refuses a wrong token, a tidy-up run and a method that may not stream here', async () => {
    vi.spyOn(runtime.parts.bots.lookAround, 'botOfTidyUp').mockImplementation((id) =>
      id === TIDY_UP ? 'bot-1' : null
    )
    const stranger = open({ method: 'agentSession.subscribeStatus', authToken: 'wrong' })
    const tidyUp = open({
      method: 'agentSession.subscribeStatus',
      orchestrationCompatibilityEvidence: { agentSessionId: TIDY_UP }
    })
    const unlisted = open({ method: 'session.tabs.subscribe' })
    await waitFor(() => [stranger, tidyUp, unlisted].every(({ lines }) => lines.length === 1))
    expect(stranger.lines[0]?.error?.code).toBe('unauthorized')
    expect(tidyUp.lines[0]?.error?.code).toBe('invalid_argument')
    expect(unlisted.lines[0]?.error?.code).toBe('method_not_supported')
    expect(emits).toHaveLength(0)
  })
})
