import { describe, expect, it } from 'vitest'
import { parseTokenPassPayload } from './token-pass-fetcher'

const RESET = '2026-12-01T00:00:00.000Z'
const RESET_MS = 1_796_083_200_000

function answer(pass: unknown): unknown {
  return { balance: '95.50', total_used: '4.50', token_pass: pass }
}

// Guards the wire answer: a wrong reading here shows someone money they do not have.
describe('parseTokenPassPayload', () => {
  it('works out the month from the 5-hour limit', () => {
    const reading = parseTokenPassPayload(
      answer({
        remaining: '12.34',
        resets_at: RESET,
        window: { limit: '4.00', used: '1.00', started_at: RESET, resets_at: RESET }
      })
    )
    expect(reading).toEqual({
      session: {
        usedPercent: 25,
        windowMinutes: 300,
        resetsAt: RESET_MS,
        resetDescription: null
      },
      monthly: expect.objectContaining({ usedPercent: expect.closeTo(38.3), resetsAt: RESET_MS }),
      planCredit: { currencyCode: 'USD', remaining: 12.34, total: 20, resetsAt: RESET_MS }
    })
  })

  it.each([
    ['no window', '12.34', null],
    ['a missing limit', '12.34', { used: '1.00' }],
    ['an odd limit', '12.34', { limit: '-4', used: '1.00' }],
    ['more left than the total', '99.00', { limit: '4.00', used: '1.00' }]
  ])('gives dollars left without a month bar for %s', (_name, remaining, window) => {
    const reading = parseTokenPassPayload(answer({ remaining, resets_at: RESET, window }))
    expect(reading).toMatchObject({
      monthly: null,
      planCredit: { remaining: Number(remaining), total: null, resetsAt: RESET_MS }
    })
  })

  it('keeps no pass, an unreadable balance and an unknown answer apart', () => {
    expect(parseTokenPassPayload(answer(null))).toBe('no-pass')
    expect(
      parseTokenPassPayload(answer({ remaining: null, resets_at: RESET, window: null }))
    ).toMatchObject({ planCredit: { remaining: null } })
    expect(parseTokenPassPayload({ error: 'x' })).toBeNull()
  })
})
