import {
  useCallback,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject
} from 'react'
import { AgentWorkingSpinner } from '@/components/agent/status/AgentWorkingSpinner'
import type { BloodRing } from './blood-paint'

export type BloodRingsHandle = { show: (rings: readonly BloodRing[]) => void }

/** The working rings over the canvas. They move by style, in the frame that paints the canvas. */
export function BloodRings({
  ref
}: {
  ref: RefObject<BloodRingsHandle | null>
}): React.JSX.Element {
  const layer = useRef<HTMLDivElement>(null)
  const rings = useRef<readonly BloodRing[]>([])
  const [sizes, setSizes] = useState<readonly number[]>([])
  const place = useCallback((): void => {
    const boxes = layer.current?.children ?? []
    rings.current.forEach(({ x, y, size, clip }, at) => {
      const box = boxes[at]
      if (!(box instanceof HTMLElement) || !(box.firstElementChild instanceof HTMLElement)) {
        return
      }
      const [left, top, width, height] = clip ?? [x - size, y - size, 2 * size, 2 * size]
      box.style.cssText = `left:${left}px;top:${top}px;width:${width}px;height:${height}px`
      box.firstElementChild.style.cssText = `left:${x - size / 2 - left}px;top:${y - size / 2 - top}px`
    })
  }, [])
  useLayoutEffect(place)
  useImperativeHandle(
    ref,
    () => ({
      show: (next) => {
        rings.current = next
        setSizes((old) =>
          old.length === next.length && next.every(({ size }, at) => size === old[at])
            ? old
            : next.map(({ size }) => size)
        )
        place()
      }
    }),
    [place]
  )
  return (
    <div ref={layer} className="pointer-events-none absolute inset-0 overflow-hidden">
      {sizes.map((size, at) => (
        <div key={at} className="absolute overflow-hidden">
          <div className="absolute">
            <AgentWorkingSpinner size={size} />
          </div>
        </div>
      ))}
    </div>
  )
}
