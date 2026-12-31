import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { BloodFeed } from './blood-feed'
import type { BloodRingsHandle } from './BloodRings'
import {
  forgetBloodText,
  paintBloodFrame,
  readBloodControls,
  readBloodRings,
  type BloodControl,
  type BloodPainter
} from './blood-paint'
import {
  BLOOD_ACCESS_PRESS,
  BLOOD_EVENT,
  openBloodSurface,
  type BloodSurface,
  type BloodTold
} from './blood-surface'
import geminiUrl from '../../../../../shared/agent-icons/gemini.png?url'

const ICON_SLOTS = 30
// The one agent icon that is a picture, not a drawing; its slot is in blood/sidebar/icons.blood.
const GEMINI_SLOT = 22
const POINTS = 16
/** How often the page's buttons follow a scroll; React needs longer for them than Blood for a frame. */
const FOLLOW_MS = 100

async function loadIcons(surface: BloodSurface): Promise<Map<number, CanvasImageSource>> {
  const icons = new Map<number, CanvasImageSource>()
  await Promise.all(
    Array.from({ length: ICON_SLOTS }, async (_, slot) => {
      const svg = surface.iconSvg(slot)
      const source = svg
        ? `data:image/svg+xml,${encodeURIComponent(svg)}`
        : slot === GEMINI_SLOT && geminiUrl
      if (source) {
        const image = new Image(24, 24)
        image.src = source
        await image.decode()
        icons.set(slot, image)
      }
    })
  )
  return icons
}

/** One wait at a time. */
function createWait() {
  let timer: ReturnType<typeof setTimeout> | undefined
  const clear = (): void => {
    clearTimeout(timer)
    timer = undefined
  }
  return {
    clear,
    isOn: (): boolean => timer !== undefined,
    start: (work: () => void, ms: number): void => {
      clear()
      timer = setTimeout(() => {
        timer = undefined
        work()
      }, ms)
    }
  }
}

export type BloodHandle = {
  send: (kind: number, clientX: number, clientY: number) => void
  leave: () => void
  scroll: (event: WheelEvent) => void
  /** Scrolls the list at that height, and gives the buttons as they are then. */
  scrollRows: (y: number, by: number) => readonly BloodControl[]
  controls: () => readonly BloodControl[]
  press: (control: BloodControl) => void
  /** The row a point is on. */
  hit: (clientX: number, clientY: number) => BloodControl | undefined
  /** The same, but nothing on a button in that row. */
  bare: (clientX: number, clientY: number) => BloodControl | null
}

/** Runs Blood on a canvas: feeds it, paints when it asks, and hands back what was clicked. */
export function useBloodSurface(args: {
  canvasRef: RefObject<HTMLCanvasElement | null>
  rings: RefObject<BloodRingsHandle | null>
  feed: BloodFeed
  pictures: ReadonlyMap<number, CanvasImageSource>
  onTold: (told: BloodTold) => void
}): { controls: readonly BloodControl[]; handle: RefObject<BloodHandle | null> } {
  const { canvasRef, feed, pictures } = args
  const latest = useRef(args)
  useLayoutEffect(() => {
    latest.current = args
  })
  const handle = useRef<BloodHandle | null>(null)
  const refeed = useRef<(() => void) | null>(null)
  const repaint = useRef<(() => void) | null>(null)
  const [controls, setControls] = useState<readonly BloodControl[]>([])
  const [failure, setFailure] = useState<unknown>(null)
  if (failure) {
    // The error boundary puts the React sidebar back.
    throw failure
  }

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) {
      return undefined
    }
    let surface: BloodSurface | null = null
    let closed = false
    let stop = (): void => {}
    let observer: ResizeObserver | null = null
    /** The next frame of the page; whatever happens before it is painted once. */
    let nextFrame = 0
    const wakes = createWait()
    const follows = createWait()

    const start = async (): Promise<void> => {
      const box = canvas.getBoundingClientRect()
      const opened = await openBloodSurface(box.width, box.height)
      let colors = latest.current.feed.look
      opened.feed(latest.current.feed)
      let icons = await loadIcons(opened)
      if (closed) {
        opened.close()
        return
      }
      surface = opened
      const painter: BloodPainter = {
        context,
        fontFamily: getComputedStyle(canvas).fontFamily,
        get icons() {
          return icons
        },
        get pictures() {
          return latest.current.pictures
        }
      }
      forgetBloodText()
      let size = { width: box.width, height: box.height }
      let moves = false
      let wheel: { x: number; y: number; dx: number; dy: number } | null = null
      /** Where Blood last saw the pointer. */
      let pointer = ''
      let latestControls: readonly BloodControl[] | null = null
      let published = ''
      /** Only a scroll happened since the buttons were last right. */
      let onlyScrolled = false
      /** The headers' buttons stand where the step before the last one put them. */
      let slid = false

      stop = () => {
        cancelAnimationFrame(nextFrame)
        wakes.clear()
        follows.clear()
      }
      const attempt = (work: () => void): void => {
        if (!surface) {
          return
        }
        try {
          work()
        } catch (error) {
          surface = null
          stop()
          setFailure(error)
        }
      }
      const followSoon = (): void => {
        if (!follows.isOn()) {
          follows.start(() => attempt(publish), FOLLOW_MS)
        }
      }
      const ask = (): void => {
        if (document.hidden) {
          // An unseen window may get no frames, but its buttons are still used.
          followSoon()
        }
        nextFrame ||= requestAnimationFrame(() => {
          nextFrame = 0
          attempt(() => {
            if (wheel) {
              flushWheel()
            } else if (moves) {
              step()
            }
            paint()
          })
        })
      }
      const step = (kind?: number, a?: number, b?: number, mods?: number): void => {
        wakes.clear()
        const wake = opened.step(kind, a, b, mods)
        latestControls = null
        moves = wake === 'now'
        if (typeof wake === 'number') {
          wakes.start(() => attempt(() => step()), Math.max(0, wake - performance.now()))
        }
        ask()
        for (let told = opened.told(); told; told = opened.told()) {
          latest.current.onTold(told)
        }
      }
      const move = (x: number, y: number): void => {
        const at = [Math.round(x * POINTS), Math.round(y * POINTS)] as const
        if (pointer !== at.join()) {
          pointer = at.join()
          step(BLOOD_EVENT.move, ...at)
        }
      }
      const flushWheel = (): void => {
        if (wheel) {
          const { x, y, dx, dy } = wheel
          wheel = null
          move(x, y)
          step(BLOOD_EVENT.scroll, Math.round(-dx * POINTS), Math.round(-dy * POINTS))
          // Another row is under the pointer now, which Blood only sees by a move.
          pointer = ''
          move(x, y)
        }
      }
      const run = (work: () => void): void =>
        attempt(() => {
          flushWheel()
          onlyScrolled = false
          work()
        })
      const controlsNow = (): readonly BloodControl[] => {
        attempt(() => {
          latestControls ??= readBloodControls(opened.frame())
        })
        return latestControls ?? []
      }
      const publish = (): void => {
        follows.clear()
        onlyScrolled = true
        const now = controlsNow()
        const next = JSON.stringify(now)
        if (next !== published) {
          published = next
          setControls(now)
        }
      }
      /** The headers' buttons carry marks, which would trail behind a header that slides; React is too slow for each frame. */
      const slideHeaders = (): void => {
        for (const { id, row, rect } of controlsNow()) {
          const button = row
            ? null
            : canvas.parentElement?.querySelector<HTMLElement>(`[data-blood-control="${id}"]`)
          if (button) {
            button.style.top = `${rect[1]}px`
          }
        }
      }
      const paint = (): void => {
        cancelAnimationFrame(nextFrame)
        nextFrame = 0
        const { width, height } = size
        const scale = window.devicePixelRatio
        const pixels = [Math.round(width * scale), Math.round(height * scale)] as const
        if (canvas.width !== pixels[0] || canvas.height !== pixels[1]) {
          ;[canvas.width, canvas.height] = pixels
        }
        const frame = opened.frame()
        paintBloodFrame(painter, frame, width, height, scale)
        latest.current.rings.current?.show(readBloodRings(frame))
        // A focus ring or a name being changed has to stay on its row.
        if (!onlyScrolled || canvas.parentElement?.contains(document.activeElement)) {
          publish()
        } else {
          followSoon()
        }
        if (moves || slid) {
          // Also after the last step, for React sees no change when a slide ends where it began.
          slideHeaders()
          slid = moves
        }
        if (moves) {
          ask()
        }
      }
      repaint.current = ask
      const resize = (): void => {
        const { width, height } = canvas.getBoundingClientRect()
        if (!width || !height) {
          return
        }
        size = { width, height }
        attempt(() => {
          flushWheel()
          // Recent sessions changes the size on every frame while it folds, too often for React.
          slid = true
          step(BLOOD_EVENT.resize, Math.round(width * POINTS), Math.round(height * POINTS))
          // The list learns its height from this one.
          step(BLOOD_EVENT.scroll, 0, 0)
          // A new size empties the canvas, so this cannot wait for the next frame.
          paint()
        })
      }
      const at = (clientX: number, clientY: number): [number, number] => {
        const { left, top } = canvas.getBoundingClientRect()
        return [clientX - left, clientY - top]
      }
      const under = (clientX: number, clientY: number): readonly BloodControl[] => {
        const [x, y] = at(clientX, clientY)
        attempt(flushWheel)
        return controlsNow().filter(
          ({ rect: [left, top, width, height] }) =>
            x >= left && x < left + width && y >= top && y < top + height
        )
      }
      handle.current = {
        send: (kind, clientX, clientY) => {
          const [x, y] = at(clientX, clientY)
          run(() => {
            move(x, y)
            if (kind !== BLOOD_EVENT.move) {
              step(kind, Math.round(x * POINTS), Math.round(y * POINTS))
            }
          })
        },
        leave: () => run(() => move(-1, -1)),
        scroll: ({ clientX, clientY, deltaX, deltaY, deltaMode }) => {
          const lines = deltaMode === 1 ? 24 : 1
          const [x, y] = at(clientX, clientY)
          wheel = {
            x,
            y,
            dx: (wheel?.dx ?? 0) + deltaX * lines,
            dy: (wheel?.dy ?? 0) + deltaY * lines
          }
          ask()
        },
        scrollRows: (y, by) => {
          run(() => {
            move(size.width / 2, y)
            step(BLOOD_EVENT.scroll, 0, Math.round(-by * POINTS))
            move(-1, -1)
          })
          return controlsNow()
        },
        controls: controlsNow,
        press: ({ press: [low, high] }) =>
          run(() => step(BLOOD_EVENT.access, low, high, BLOOD_ACCESS_PRESS)),
        hit: (clientX, clientY) => under(clientX, clientY).findLast(({ row }) => row !== null),
        bare: (clientX, clientY) => {
          const all = under(clientX, clientY)
          const row = all.findLast((control) => control.row !== null)
          return row && all.every((control) => control.row || control.rect[2] >= row.rect[2])
            ? row
            : null
        }
      }
      let drawn = latest.current.pictures
      refeed.current = () =>
        run(() => {
          const { feed: next, pictures: nextPictures } = latest.current
          if (opened.feed(next)) {
            step()
          } else if (nextPictures !== drawn) {
            ask()
          }
          drawn = nextPictures
          if (next.look !== colors) {
            colors = next.look
            void loadIcons(opened).then((loaded) => {
              if (surface && colors === next.look) {
                icons = loaded
                ask()
              }
            }, setFailure)
          }
        })
      step()
      refeed.current()
      observer = new ResizeObserver(resize)
      observer.observe(canvas)
    }
    void start().catch(setFailure)
    return () => {
      closed = true
      stop()
      cancelAnimationFrame(nextFrame)
      wakes.clear()
      follows.clear()
      observer?.disconnect()
      handle.current = null
      refeed.current = null
      repaint.current = null
      surface?.close()
    }
  }, [canvasRef])

  useEffect(() => {
    const onFonts = (): void => {
      forgetBloodText()
      repaint.current?.()
    }
    document.fonts.addEventListener('loadingdone', onFonts)
    return () => document.fonts.removeEventListener('loadingdone', onFonts)
  }, [])

  useEffect(() => refeed.current?.(), [feed, pictures])
  return { controls, handle }
}
