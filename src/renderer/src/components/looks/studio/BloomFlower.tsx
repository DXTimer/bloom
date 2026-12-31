import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { readPrefersReducedMotion } from '@/hooks/theme/usePrefersReducedMotion'
import { cn } from '@/lib/class-names'
import flowerDark from '../../../../../../blood/mac/icon-source/flower-dark.svg'
import darkDrawing from '../../../../../../blood/mac/icon-source/flower-dark.svg?raw'
import flowerLight from '../../../../../../blood/mac/icon-source/flower-light.svg'
import lightDrawing from '../../../../../../blood/mac/icon-source/flower-light.svg?raw'
import { closeFlower } from './flower-opening'

/** The app icon's own drawing, without the empty room around it. */
const STILL = 'size-full [object-view-box:inset(24.9%_17.8%_24.9%_17.8%)]'
const VIEW_BOX = 'viewBox="182.272 254.976 659.456 514.048" preserveAspectRatio="none"'

/** The same drawing in the page, where its petals can move; `name` keeps the ids of two of them apart. */
const markup = (name: string, drawing: string): { __html: string } => ({
  __html: drawing
    .replace(/<title>.*?<\/title>/, '')
    .replace(/ width="1024" height="1024" viewBox="[^"]*"/, ` ${VIEW_BOX}`)
    .replaceAll(/(id="|url\(#)/g, `$1${name}-`)
})
const MOVING = 'absolute inset-0 [&>svg]:block [&>svg]:size-full [&>svg]:overflow-visible'

/** Longest wait for the rest of the window, before the flower opens anyway. */
const SETTLE_MS = 1000

/** Once in each window. */
let opened = false

/** Calls back as soon as the person can see the window; `now` tells whether that is already so. */
function whenShown(onKnown: (now: boolean) => void, onShown: () => void): () => void {
  const { ui } = window.api
  let live = true
  const stop = ui.onWindowShownChanged?.((shown) => shown && live && onShown())
  const known = (shown: boolean): void => {
    if (live) {
      onKnown(shown && document.visibilityState === 'visible')
    }
  }
  // Only the desktop app has this call.
  void (ui.isWindowShown?.() ?? Promise.resolve(true)).then(known, () => known(false))
  return () => {
    live = false
    stop?.()
  }
}

/** Bloom's flower, as high as the letters beside it. It opens once, when its window does. */
export function BloomFlower(): React.JSX.Element {
  const [drawn, setDrawn] = useState(() => !opened && !readPrefersReducedMotion())
  const [shown, setShown] = useState(false)
  const flower = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (opened || readPrefersReducedMotion()) {
      return undefined
    }
    const open = (): void => {
      if (!opened && !readPrefersReducedMotion()) {
        setDrawn(true)
        setShown(true)
      }
    }
    return whenShown((now) => (now ? open() : setDrawn(false)), open)
  }, [])

  // Before the first paint, so an open flower never closes.
  useLayoutEffect(() => {
    if (!drawn || !flower.current) {
      return undefined
    }
    const petals = closeFlower(flower.current)
    const still = (): void => setDrawn(false)
    const reset = (): void => petals.forEach((petal) => petal.cancel())
    if (!shown) {
      // Without an answer, never a closed flower.
      const timer = setTimeout(still, 2 * SETTLE_MS)
      return () => {
        clearTimeout(timer)
        reset()
      }
    }
    const ended = new AbortController()
    const { signal } = ended
    const idle = requestIdleCallback(
      () => {
        opened = true
        petals.forEach((petal) => petal.play())
        // The drawing stays: the still picture has slightly other edges.
        void Promise.all(petals.map(({ finished }) => finished)).then(
          () => {
            ended.abort()
            reset()
          },
          () => {}
        )
      },
      { timeout: SETTLE_MS }
    )
    matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', still, { signal })
    document.addEventListener('visibilitychange', () => document.hidden && still(), { signal })
    return () => {
      cancelIdleCallback(idle)
      ended.abort()
      reset()
    }
  }, [drawn, shown])

  return (
    <span className="relative h-[17px] w-[22px]" aria-hidden>
      <img src={flowerLight} alt="" className={cn(STILL, 'dark:hidden', drawn && 'invisible')} />
      <img
        src={flowerDark}
        alt=""
        className={cn(STILL, 'hidden dark:block', drawn && 'invisible')}
      />
      {drawn ? (
        <span ref={flower}>
          <span
            className={cn(MOVING, 'dark:hidden')}
            dangerouslySetInnerHTML={markup('light', lightDrawing)}
          />
          <span
            className={cn(MOVING, 'hidden dark:block')}
            dangerouslySetInnerHTML={markup('dark', darkDrawing)}
          />
        </span>
      ) : null}
    </span>
  )
}
