import { describe, expect, it } from 'vitest'
import { describeBrowserStep } from './agent-browser-step'

const SECRET = 'hunter2-Secret'
const labels = (element: string): string | undefined => (element === '@e3' ? 'Password' : undefined)

// The line shows in the chat; a value typed into a password field must never reach it.
describe('describeBrowserStep', () => {
  it.each([
    ['browserFill', { element: '@e3', value: SECRET }, { kind: 'type', target: 'Password' }],
    ['browserFill', { element: `input[value="${SECRET}"]`, value: SECRET }, { kind: 'type' }],
    ['browserType', { input: SECRET }, { kind: 'type' }],
    ['browserKeyboardInsertText', { text: SECRET }, { kind: 'type' }],
    ['browserKeypress', { key: 's' }, { kind: 'type' }],
    ['browserKeypress', { key: 'S' }, { kind: 'type' }],
    ['browserSelect', { element: '@e3', value: SECRET }, { kind: 'choose', target: 'Password' }],
    [
      'browserFind',
      { locator: 'label', value: 'Password', action: 'fill', text: SECRET },
      { kind: 'type', target: 'Password' }
    ],
    ['browserExec', { command: `fill @e3 ${SECRET}` }, { kind: 'type', target: 'Password' }],
    ['browserExec', { command: `type ${SECRET}` }, { kind: 'type' }],
    ['browserEval', { expression: `login("${SECRET}")` }, { kind: 'work' }],
    ['browserSetCredentials', { user: 'me', pass: SECRET }, { kind: 'work' }],
    [
      'browserGoto',
      { url: `https://me:${SECRET}@shop.example/login?token=${SECRET}` },
      { kind: 'open', target: 'shop.example' }
    ]
  ])('%s %o', (name, params, expected) => {
    expect(describeBrowserStep({ name, params }, labels)).toEqual(expected)
  })
})
