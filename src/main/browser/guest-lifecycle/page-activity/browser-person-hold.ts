import { BrowserError } from '../../browser-error'

// Ends before the CLI's own 60 s request limit, so the agent reads why instead of a timeout.
const PERSON_HOLD_WAIT_MS = 25_000

type Hold = { released: Promise<void>; release: () => void }

const stillHeld = (): BrowserError =>
  new BrowserError(
    'browser_held_by_person',
    'The person took over this page and is using it now. The command did not run. Do not work around this in another tab or browser. Run a snapshot of this page to wait until they give it back, or end your turn and say what you are waiting for.'
  )

const givenBack = (): BrowserError =>
  new BrowserError(
    'browser_used_by_person',
    'The person used this page and gave it back, so it may look different. The command did not run. Take a new snapshot first, then go on from what the page shows now.'
  )

const takenOver = (): BrowserError =>
  new BrowserError(
    'browser_held_by_person',
    "The person took over this page during the command. It may have been done in part, so don't repeat it. Run a snapshot of this page to wait until they give it back, then go on from what the page shows."
  )

/** Pages a person took from their agent. Its commands wait here, and a running one is cut off. */
export class BrowserPersonHold {
  private readonly holds = new Map<string, Hold>()
  /** Aborts what the agent has under way on a page at the moment the person takes it. */
  private readonly takeovers = new Map<string, AbortController>()
  /** Given back, and the agent has not looked at the page since. */
  private readonly unseen = new Set<string>()

  constructor(private readonly waitMs = PERSON_HOLD_WAIT_MS) {}

  isHeld(browserTabId: string): boolean {
    return this.holds.has(browserTabId)
  }

  take(browserTabId: string): boolean {
    if (this.holds.has(browserTabId)) {
      return false
    }
    const { promise, resolve } = Promise.withResolvers<void>()
    this.holds.set(browserTabId, { released: promise, release: resolve })
    this.unseen.delete(browserTabId)
    const running = this.takeovers.get(browserTabId)
    this.takeovers.delete(browserTabId)
    running?.abort(takenOver())
    return true
  }

  giveBack(browserTabId: string): boolean {
    const hold = this.holds.get(browserTabId)
    if (!hold) {
      return false
    }
    this.holds.delete(browserTabId)
    this.unseen.add(browserTabId)
    hold.release()
    return true
  }

  /** The page closed: what waits on it goes on, and finds it gone. */
  forget(browserTabId: string): void {
    this.holds.get(browserTabId)?.release()
    this.holds.delete(browserTabId)
    this.unseen.delete(browserTabId)
    this.takeovers.delete(browserTabId)
  }

  /** For an agent's command that cannot wait its turn. */
  assertFree(browserTabId: string): void {
    if (this.holds.has(browserTabId)) {
      throw stillHeld()
    }
  }

  /** Waits while the person has the page; true when it was free all along. */
  async waitUntilFree(browserTabId: string, lifetime?: AbortSignal): Promise<boolean> {
    const hold = this.holds.get(browserTabId)
    if (!hold) {
      return true
    }
    let stop = (): void => {}
    try {
      await Promise.race([
        hold.released,
        new Promise<never>((_resolve, reject) => {
          const timer = setTimeout(() => reject(stillHeld()), this.waitMs)
          const cancel = (): void => reject(lifetime?.reason)
          lifetime?.addEventListener('abort', cancel, { once: true })
          stop = () => {
            clearTimeout(timer)
            lifetime?.removeEventListener('abort', cancel)
          }
        })
      ])
    } finally {
      stop()
    }
    return false
  }

  /** Admits an agent's command on a free page. The signal aborts when the person takes the page. */
  begin(browserTabId: string, actsOnPage: boolean): AbortSignal {
    this.assertFree(browserTabId)
    if (this.unseen.has(browserTabId)) {
      // Until it looks: element refs from before can name other elements now.
      if (actsOnPage) {
        throw givenBack()
      }
      this.unseen.delete(browserTabId)
    }
    let takeover = this.takeovers.get(browserTabId)
    if (!takeover) {
      takeover = new AbortController()
      this.takeovers.set(browserTabId, takeover)
    }
    return takeover.signal
  }
}
