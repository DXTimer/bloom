// Stands in for Claude in a chat, for pictures: no model is called. It speaks the same stream-json as the real CLI.
// What it shows is real work in the practice project: it writes the files and runs the test it reports.
const { spawnSync } = require('node:child_process')
const { randomUUID } = require('node:crypto')
const { existsSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs')
const { dirname, join } = require('node:path')

const args = process.argv.slice(2)
if (args.includes('--version') || args.includes('-v')) {
  process.stdout.write('2.1.280 (Claude Code)\n')
  process.exit(0)
}
const valueOf = (name) => {
  const joined = args.find((arg) => arg.startsWith(`${name}=`))
  return joined ? joined.slice(name.length + 1) : args[args.indexOf(name) + 1 || args.length]
}
const session_id = valueOf('--session-id') ?? valueOf('--resume') ?? randomUUID()
const write = (frame) =>
  process.stdout.write(
    `${JSON.stringify({ session_id, uuid: randomUUID(), parent_tool_use_id: null, ...frame })}\n`
  )
const pause = (ms) => new Promise((done) => setTimeout(done, ms))
const say = (...content) =>
  write({
    type: 'assistant',
    message: { id: randomUUID(), role: 'assistant', model: 'stand-in', content }
  })
async function use(name, input, run, extra) {
  const id = `toolu_${randomUUID().slice(0, 8)}`
  say({ type: 'tool_use', id, name, input })
  await pause(300)
  const { text, result } = run()
  write({
    type: 'user',
    message: {
      role: 'user',
      content: [{ type: 'tool_result', tool_use_id: id, content: text, is_error: false }]
    },
    ...(result ? { tool_use_result: result } : {}),
    ...extra
  })
}

const TOTALS = `export function total(lines) {
  return lines.reduce((sum, line) => sum + line.price * line.count, 0)
}

export function withDiscount(amount, percent) {
  return Math.round(amount * (100 - percent)) / 100
}
`
const TEST = `import test from 'node:test'
import assert from 'node:assert/strict'
import { total, withDiscount } from '../src/totals.js'

test('adds every line', () => assert.equal(total([{ price: 4, count: 3 }, { price: 5, count: 1 }]), 17))
test('takes the discount off once', () => assert.equal(withDiscount(80, 25), 60))
`
const patchOf = (path, before, after) => ({
  type: before === null ? 'create' : 'update',
  filePath: path,
  content: after,
  originalFile: before,
  structuredPatch:
    before === null
      ? []
      : [
          {
            oldStart: 1,
            oldLines: before.split('\n').length - 1,
            newStart: 1,
            newLines: after.split('\n').length - 1,
            lines: [
              ...before
                .trimEnd()
                .split('\n')
                .map((line) => `-${line}`),
              ...after
                .trimEnd()
                .split('\n')
                .map((line) => `+${line}`)
            ]
          }
        ]
})
const file = (name, text) => {
  const path = join(process.cwd(), name)
  const before = existsSync(path) ? readFileSync(path, 'utf8') : null
  return use('Write', { file_path: path, content: text }, () => {
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, text)
    return { text: `File written: ${path}`, result: patchOf(path, before, text) }
  })
}
const STEPS = [
  'Read the totals code',
  'Fix the discount',
  'Add a test',
  'Run the tests',
  'Ask for a review'
]
const steps = (done) =>
  use(
    'TodoWrite',
    {
      todos: STEPS.map((content, at) => ({
        content,
        activeForm: content,
        status: at < done ? 'completed' : at === done ? 'in_progress' : 'pending'
      }))
    },
    () => ({ text: 'Todos have been modified successfully.' })
  )

function finish(text) {
  say({ type: 'text', text })
  write({
    type: 'result',
    subtype: 'success',
    is_error: false,
    terminal_reason: 'completed',
    result: text
  })
}

async function turn(frame) {
  write({ ...frame, isReplay: true })
  await pause(300)
  // A bot called "Test bot" fails its turns.
  if (/test.?bot/i.test(`${process.cwd()} ${args.join(' ')}`)) {
    return write({
      type: 'result',
      subtype: 'error_during_execution',
      is_error: true,
      errors: ['The stand-in fails on purpose']
    })
  }
  if (!JSON.stringify(frame.message ?? '').includes('discount')) {
    return finish('Ready.')
  }
  say({ type: 'text', text: 'I will fix the discount first, then prove it with a test.' })
  await steps(1)
  await file('src/totals.js', TOTALS)
  await steps(2)
  await file('test/totals.test.js', TEST)
  await steps(3)
  await use('Bash', { command: 'node --test', description: 'Run the tests' }, () => {
    const { stdout, stderr } = spawnSync(process.execPath, ['--test'], {
      cwd: process.cwd(),
      encoding: 'utf8',
      env: { PATH: process.env.PATH, HOME: process.env.HOME }
    })
    return { text: stdout || stderr, result: { stdout, stderr, interrupted: false } }
  })
  await steps(4)
  finish(
    'The discount was taken off twice. `withDiscount` now takes it off once, and two tests cover it.\n\nThe change is in `src/totals.js`; nothing is committed yet.'
  )
}

const initialize = {
  commands: [],
  models: [{ value: 'default', displayName: 'Stand-in', description: 'No model is called' }],
  account: {},
  output_style: 'default',
  available_output_styles: ['default']
}
let rest = ''
let started = false
process.stdin.setEncoding('utf8').on('data', (chunk) => {
  const lines = (rest + chunk).split('\n')
  rest = lines.pop()
  for (const line of lines.filter((each) => each.trim())) {
    const frame = JSON.parse(line)
    if (frame.type === 'user') {
      void turn(frame)
    } else if (frame.type === 'control_request') {
      const first = frame.request?.subtype === 'initialize'
      write({
        type: 'control_response',
        response: {
          subtype: 'success',
          request_id: frame.request_id,
          response: first ? initialize : {}
        }
      })
      if (first && !started) {
        started = true
        write({
          type: 'system',
          subtype: 'init',
          model: 'stand-in',
          cwd: process.cwd(),
          tools: [],
          mcp_servers: [],
          permissionMode: 'default',
          slash_commands: [],
          apiKeySource: 'none',
          output_style: 'default'
        })
      }
    }
  }
})
process.stdin.on('end', () => process.exit(0))
