import { expect, it } from 'vitest'
import type { BloodControl } from './blood-paint'
import { botListOffset } from './use-bot-list-place'

const row = (at: number, y: number, height: number): BloodControl => ({
  id: '',
  name: '',
  row: { kind: 'bot', at },
  rect: [4, y, 250, height],
  selected: false,
  press: [0, 0]
})
const spots = new Map([
  ['bot:0', { top: 0, height: 48 }],
  ['bot:1', { top: 48, height: 48 }],
  ['bot:2', { top: 96, height: 48 }]
])

// A wrong offset makes a press drag another bot than the one under the pointer.
it('finds the scroll offset from whole rows and from one cut off at the top', () => {
  expect(botListOffset([row(0, 90, 48)], spots, 90)).toBe(0)
  expect(botListOffset([row(2, 100, 48)], spots, 90)).toBe(86)
  expect(botListOffset([row(1, 90, 30)], spots, 90)).toBe(66)
  expect(botListOffset([row(9, 100, 48)], spots, 90)).toBeNull()
})
