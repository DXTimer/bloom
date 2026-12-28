// Runs the app without a window against a throwaway server and takes pictures around changes made from outside.
//   node blood/tools/live/prove.mjs APP WORK_DIR PICTURES
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { call, fill, startServer, THREADS } from './server.mjs'

const [app, dir, pictures] = process.argv.slice(2).map((each) => resolve(each))
const shot = (name) => `shot ${join(pictures, name)}`
const say = (key, text) =>
  call(server.data, 'terminal.send', { terminal: world.terminals[key], text: `${text}\r` })

const script = [
  `thread ${THREADS.totals} = working`,
  `thread ${THREADS.runner} = needs-you`,
  `thread ${THREADS.lockfile} = failed`,
  `open ${THREADS.guide}`,
  'note Live',
  'wait test$',
  shot('live-before.png'),
  'cue threads change',
  `thread ${THREADS.totals} = unread`,
  `thread ${THREADS.cards} = needs-you`,
  'thread Added while you watch = working',
  'cue output arrives',
  'wait printed by someone else',
  shot('live-after.png'),
  "type printf 'typed in Blood: %s\\n' $((40+2)); stty size",
  'enter',
  'wait typed in Blood: 42',
  shot('live-typed.png'),
  'size 700x420',
  'rest 700',
  'type clear; stty size',
  'enter',
  'rest 700',
  shot('live-resized.png'),
  'cue thread closes',
  'gone Added while you watch',
  shot('live-closed.png'),
  'cue server restarts',
  'note not answering',
  'note Live',
  "type printf 'still here: %s\\n' $((40+3))",
  'enter',
  'wait still here: 43'
]

mkdirSync(pictures, { recursive: true })
const server = await startServer(dir, 6871)
let world
let code = 1
try {
  world = await fill(dir, server.data)
  const file = join(dir, 'script.txt')
  writeFileSync(file, script.join('\n'))
  const child = spawn(
    app,
    [
      '--live',
      server.data,
      '--script',
      file,
      '--size',
      '1000x560',
      '--assets',
      resolve(import.meta.dirname, '../../assets')
    ],
    { stdio: ['ignore', 'inherit', 'pipe'] }
  )
  const cues = {
    'cue threads change': async () => {
      await say('totals', 'done')
      await say('cards', 'ask')
      world.terminals.extra = undefined
      await world.open('extra', world.docs, 'codex', 'working', '', 'Added while you watch')
    },
    'cue output arrives': () => say('guide', "echo 'printed by someone else'"),
    'cue thread closes': () =>
      call(server.data, 'terminal.close', { terminal: world.terminals.extra }),
    'cue server restarts': () => server.restart()
  }
  child.stderr.setEncoding('utf8').on('data', (text) => {
    process.stdout.write(text)
    for (const [cue, act] of Object.entries(cues)) {
      if (text.includes(cue)) {
        act().catch((error) => console.error(cue, error.message))
      }
    }
  })
  code = await new Promise((done) => child.on('exit', (exit, signal) => done(exit ?? signal)))
} finally {
  await server.stop()
}
console.log(code === 0 ? 'every step passed' : `failed: ${code}`)
process.exit(code === 0 ? 0 : 1)
