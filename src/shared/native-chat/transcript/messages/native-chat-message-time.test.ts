import { describe, expect, it } from 'vitest'
import { getNativeChatMessageTimeFormatter, nativeChatTimeShapes } from './native-chat-message-time'

/** As the clock of a step under a message that shows its day. */
function underMessage(step: Date, message: Date, now: Date, locale = 'en'): string {
  return (
    getNativeChatMessageTimeFormatter(locale)
      .formatUnder(
        step,
        message,
        now,
        (time) => `Today ${time}`,
        (time) => `Yesterday ${time}`
      )
      .replaceAll('\u202f', ' ')
      // As some versions of the language data join a day and a time.
      .replace(' at ', ', ')
  )
}

const newYear = new Date(2027, 0, 1, 9, 0)

describe('the time of a step under its message', () => {
  it('is only the time on the day of the message, however long ago', () => {
    const step = new Date(2026, 11, 31, 16, 23)
    const message = new Date(2026, 11, 31, 16, 22)
    for (const now of [step, newYear, new Date(2027, 0, 4), new Date(2028, 5, 1)]) {
      expect(underMessage(step, message, now)).toBe('4:23 PM')
      expect(underMessage(step, message, now, 'de')).toBe('16:23')
    }
  })

  it('names the day after the message, also when that is today', () => {
    const message = new Date(2026, 11, 31, 23, 50)
    const step = new Date(2027, 0, 1, 0, 5)
    expect(underMessage(step, message, newYear)).toBe('Today 12:05 AM')
    expect(underMessage(step, message, new Date(2027, 0, 2))).toBe('Yesterday 12:05 AM')
    expect(underMessage(step, message, new Date(2027, 0, 3))).toBe('Jan 1, 12:05 AM')
    expect(underMessage(step, message, new Date(2028, 0, 3))).toBe('Jan 1, 2027, 12:05 AM')
  })

  it('leaves out a year its message names', () => {
    const message = new Date(2026, 11, 30, 23, 50)
    expect(underMessage(new Date(2026, 11, 31, 0, 5), message, new Date(2027, 0, 9))).toBe(
      'Dec 31, 12:05 AM'
    )
  })
})

it('counts digits as equally wide, and keeps every other difference', () => {
  expect(nativeChatTimeShapes(['4:23 PM', '5:10 PM', '11:02 PM', '4:23 AM'])).toEqual([
    '0:00 PM',
    '00:00 PM',
    '0:00 AM'
  ])
})
