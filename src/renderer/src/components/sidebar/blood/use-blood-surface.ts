import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { BloodFeed } from './blood-feed'
import type { BloodRingsHandle } from './BloodRings'
import {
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

const ICON_SLOTS = 27
// The one agent icon that is a picture, not a drawing; its slot is in blood/sidebar/icons.blood.
const GEMINI_SLOT = 22
const POINTS = 16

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
    let cancelWake = (): void => {}
    let observer: ResizeObserver | null = null
    let shown = ''
    let latestControls: readonly BloodControl[] = []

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
      const run = (kind?: number, a?: number, b?: number, mods?: number): void => {
        try {
          cancelWake()
          const { width, height } = canvas.getBoundingClientRect()
          const scale = window.devicePixelRatio
          const frame = opened.step(kind, a, b, mods)
          paintBloodFrame(painter, frame, width, height, scale)
          latest.current.rings.current?.show(readBloodRings(frame))
          latestControls = readBloodControls(frame)
          const next = JSON.stringify(latestControls)
          if (next !== shown) {
            shown = next
            setControls(latestControls)
          }
          schedule(frame.wake)
          for (let told = opened.told(); told; told = opened.told()) {
            latest.current.onTold(told)
          }
        } catch (error) {
          surface = null
          setFailure(error)
        }
      }
      const schedule = (wake: 'now' | number | null): void => {
        if (wake === null) {
          return
        }
        if (wake === 'now') {
          const frame = requestAnimationFrame(() => run())
          cancelWake = () => cancelAnimationFrame(frame)
          return
        }
        const timer = setTimeout(() => run(), Math.max(0, wake - performance.now()))
        cancelWake = () => clearTimeout(timer)
      }
      const resize = (): void => {
        const { width, height } = canvas.getBoundingClientRect()
        if (!width || !height) {
          return
        }
        canvas.width = Math.round(width * window.devicePixelRatio)
        canvas.height = Math.round(height * window.devicePixelRatio)
        run(BLOOD_EVENT.resize, Math.round(width * POINTS), Math.round(height * POINTS))
        // The list learns its height from this one.
        run(BLOOD_EVENT.scroll, 0, 0)
      }
      const at = (clientX: number, clientY: number): [number, number] => {
        const { left, top } = canvas.getBoundingClientRect()
        return [clientX - left, clientY - top]
      }
      const send = (kind: number, clientX: number, clientY: number): void => {
        const [x, y] = at(clientX, clientY)
        run(kind, Math.round(x * POINTS), Math.round(y * POINTS))
      }
      const under = (clientX: number, clientY: number): readonly BloodControl[] => {
        const [x, y] = at(clientX, clientY)
        return latestControls.filter(
          ({ rect: [left, top, width, height] }) =>
            x >= left && x < left + width && y >= top && y < top + height
        )
      }
      handle.current = {
        send,
        leave: () => run(BLOOD_EVENT.move, -POINTS, -POINTS),
        scroll: ({ clientX, clientY, deltaX, deltaY, deltaMode }) => {
          const step = deltaMode === 1 ? 24 : 1
          send(BLOOD_EVENT.move, clientX, clientY)
          run(
            BLOOD_EVENT.scroll,
            Math.round(-deltaX * step * POINTS),
            Math.round(-deltaY * step * POINTS)
          )
        },
        scrollRows: (y, by) => {
          const { width } = canvas.getBoundingClientRect()
          run(BLOOD_EVENT.move, Math.round((width / 2) * POINTS), Math.round(y * POINTS))
          run(BLOOD_EVENT.scroll, 0, Math.round(-by * POINTS))
          run(BLOOD_EVENT.move, -POINTS, -POINTS)
          return latestControls
        },
        controls: () => latestControls,
        press: ({ press: [low, high] }) => run(BLOOD_EVENT.access, low, high, BLOOD_ACCESS_PRESS),
        hit: (clientX, clientY) => under(clientX, clientY).findLast(({ row }) => row !== null),
        bare: (clientX, clientY) => {
          const all = under(clientX, clientY)
          const row = all.findLast((control) => control.row !== null)
          return row && all.every((control) => control.row || control.rect[2] >= row.rect[2])
            ? row
            : null
        }
      }
      refeed.current = () => {
        try {
          const { feed: next } = latest.current
          opened.feed(next)
          run()
          if (next.look !== colors) {
            colors = next.look
            void loadIcons(opened).then((drawn) => {
              if (surface && colors === next.look) {
                icons = drawn
                run()
              }
            }, setFailure)
          }
        } catch (error) {
          setFailure(error)
        }
      }
      refeed.current()
      observer = new ResizeObserver(resize)
      observer.observe(canvas)
    }
    void start().catch(setFailure)
    return () => {
      closed = true
      cancelWake()
      observer?.disconnect()
      handle.current = null
      refeed.current = null
      surface?.close()
    }
  }, [canvasRef])

  useEffect(() => refeed.current?.(), [feed, pictures])
  return { controls, handle }
}
