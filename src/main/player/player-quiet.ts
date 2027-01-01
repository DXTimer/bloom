import type { WebContents } from 'electron'
import { readPlayerVideo, stepPlayerVolume } from './player-page-scripts'

const QUIET_PART = 0.2
const STEPS = 15
const STEP_MS = 60

/** Turns the sound of a page softly down, and back to what it was unless somebody changed it since. */
export class PlayerQuiet {
  private wanted = false
  private before: number | null = null
  private now = 0
  private moving: Promise<void> | null = null

  constructor(private readonly guest: WebContents) {}

  set(quiet: boolean): void {
    this.wanted = quiet
    this.moving ??= this.move().finally(() => {
      this.moving = null
    })
  }

  // One loop that looks at each step what is wanted, so an answer halfway turns it around.
  private async move(): Promise<void> {
    if (this.before === null) {
      const video = this.wanted ? await readPlayerVideo(this.guest) : null
      if (!video?.playing || video.volume === 0) {
        return
      }
      this.before = video.volume
      this.now = video.volume
    }
    const full = this.before
    const step = (full * (1 - QUIET_PART)) / STEPS
    for (;;) {
      const to = this.wanted ? full * QUIET_PART : full
      if (Math.abs(to - this.now) < 0.001) {
        break
      }
      const next = to > this.now ? Math.min(to, this.now + step) : Math.max(to, this.now - step)
      if (!(await stepPlayerVolume(this.guest, this.now, next))) {
        this.before = null
        return
      }
      this.now = next
      await new Promise((resolve) => setTimeout(resolve, STEP_MS))
    }
    if (!this.wanted) {
      this.before = null
    }
  }
}
