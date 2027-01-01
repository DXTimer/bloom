import type { WebContents } from 'electron'

// A world of its own: the page does not see these, and they change nothing in it.
const WORLD = 1207
const ANSWER_MS = 3000

export type PlayerVideo = {
  playing: boolean
  at: number
  duration: number | null
  volume: number
  hasNext: boolean
  advertisement: boolean
}

const VIDEO = `(document.querySelector('video.html5-main-video') ?? document.querySelector('video'))`
const NEXT = `(document.querySelector('a.ytp-next-button, button.ytp-next-button') ??
  document.querySelector('#navigation-button-down button'))`

async function run<T>(guest: WebContents, code: string): Promise<T | null> {
  try {
    // True: the person pressed a button for it.
    return await Promise.race([
      guest.executeJavaScriptInIsolatedWorld(WORLD, [{ code }], true),
      // A page that hangs or went away may never answer.
      new Promise<null>((resolve) => setTimeout(resolve, ANSWER_MS, null))
    ])
  } catch {
    // The page went away meanwhile.
    return null
  }
}

export const readPlayerVideo = (guest: WebContents): Promise<PlayerVideo | null> =>
  run(
    guest,
    `(() => {
      const video = ${VIDEO}
      if (!video) return null
      const next = ${NEXT}
      return {
        playing: !video.paused && !video.ended,
        at: video.currentTime,
        duration: Number.isFinite(video.duration) ? video.duration : null,
        volume: video.volume,
        hasNext: Boolean(next && next.getAttribute('aria-disabled') !== 'true'),
        advertisement: Boolean(document.querySelector('.html5-video-player.ad-showing'))
      }
    })()`
  )

/** Next is the page's own button, so YouTube decides what follows. */
export const pressInPlayer = (
  guest: WebContents,
  what: 'play' | 'pause' | 'next'
): Promise<void | null> =>
  run(
    guest,
    what === 'next' ? `void ${NEXT}?.click()` : `void ${VIDEO}?.${what}()?.catch?.(() => {})`
  )

/** Sets the volume only while it is what it was last set to; false once the person or the page changed it. */
export const stepPlayerVolume = (
  guest: WebContents,
  from: number,
  to: number
): Promise<boolean | null> =>
  run(
    guest,
    `(() => {
      const video = ${VIDEO}
      if (!video || Math.abs(video.volume - ${from}) > 0.02) return false
      video.volume = ${to}
      return true
    })()`
  )
