import { expect, it } from 'vitest'
import { finishedWorkerTime } from './finished-worker-time'

it('names the moment shortly, and never a date of a year ago as one that comes', () => {
  const now = new Date(2027, 0, 1, 9, 0).getTime()
  const words = (...at: [number, number, number, number, number]): string =>
    finishedWorkerTime(new Date(...at).getTime(), now, 'en', 'h23')
  expect(words(2027, 0, 1, 8, 5)).toBe('08:05')
  expect(words(2026, 11, 31, 16, 23)).toBe('Thu')
  expect(words(2026, 11, 20, 16, 23)).toBe('Dec 20')
  expect(words(2026, 0, 5, 16, 23)).toBe('Jan 5, 2026')
})
