import { describe, expect, it } from 'vitest'
import { BrowserPersonHold } from './browser-person-hold'

const codeOf = async (work: () => unknown): Promise<unknown> => {
  try {
    return await work()
  } catch (error) {
    return error instanceof Error && 'code' in error ? error.code : error
  }
}

// A command that slips through types or clicks in a page a person is using, perhaps in a password.
describe('BrowserPersonHold', () => {
  it('ends what the agent has under way at the moment the person takes the page', () => {
    const hold = new BrowserPersonHold()
    const running = hold.begin('page', true)
    const elsewhere = hold.begin('other', true)
    hold.take('page')
    expect(running.aborted).toBe(true)
    expect(running.reason.code).toBe('browser_held_by_person')
    expect(elsewhere.aborted).toBe(false)
  })

  it('admits nothing between a wait that ended and a new takeover', async () => {
    const hold = new BrowserPersonHold()
    hold.take('page')
    const waited = hold.waitUntilFree('page')
    hold.giveBack('page')
    hold.take('page')
    await waited
    expect(await codeOf(() => hold.begin('page', false))).toBe('browser_held_by_person')
  })

  it('refuses every action after giving back until the agent looks at the page', async () => {
    const hold = new BrowserPersonHold()
    hold.take('page')
    hold.giveBack('page')
    expect(await codeOf(() => hold.begin('page', true))).toBe('browser_used_by_person')
    expect(await codeOf(() => hold.begin('page', true))).toBe('browser_used_by_person')
    hold.begin('page', false)
    expect(hold.begin('page', true).aborted).toBe(false)
  })

  it('answers a command that waited too long, and one whose caller left', async () => {
    const hold = new BrowserPersonHold(5)
    hold.take('page')
    expect(await codeOf(() => hold.waitUntilFree('page'))).toBe('browser_held_by_person')
    const caller = new AbortController()
    const waited = codeOf(() => new BrowserPersonHold().waitUntilFree('page', caller.signal))
    expect(await waited).toBe(true)
    const left = codeOf(() => hold.waitUntilFree('page', caller.signal))
    caller.abort('gone')
    expect(await left).toBe('gone')
  })
})
