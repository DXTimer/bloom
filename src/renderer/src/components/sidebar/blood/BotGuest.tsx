import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { cn } from '@/lib/class-names'

/** Where Blood drew the row, and how much of it the list's edges hide. */
export type GuestPlace = {
  left: number
  top: number
  width: number
  hidden: readonly [above: number, below: number]
}

const LOOKS_EVERY_MS = 500
/** A dialog that a menu opens may still have to load. */
const AFTER_MENU_MS = 4000
const OPEN_OVER_IT =
  '[role="menu"], [role="dialog"], [role="alertdialog"], [data-slot="hover-card-content"]'

/** Orca's own row for one bot or line, there only for its menu, a new name or its hover card. */
export function BotGuest({
  ref,
  placeOf,
  isHeld,
  onEditing,
  onClose,
  children
}: {
  ref: RefObject<HTMLDivElement | null>
  /** Null while Blood does not show the row. */
  placeOf: () => GuestPlace | null
  /** Whether the pointer or the focus is on the row. */
  isHeld: () => boolean
  /** Its name is about to change. */
  onEditing: () => void
  onClose: () => void
  children: ReactNode
}): React.JSX.Element {
  const [editing, setEditing] = useState(false)
  const latest = useRef({ isHeld, onEditing, onClose })
  useLayoutEffect(() => {
    latest.current = { isHeld, onEditing, onClose }
    const place = placeOf()
    const { current: box } = ref
    if (box) {
      box.toggleAttribute('data-away', !place)
    }
    if (box && place) {
      const { left, top, width, hidden } = place
      Object.assign(box.style, {
        left: `${left}px`,
        top: `${top}px`,
        width: `${width}px`,
        clipPath: `inset(${hidden[0]}px 0 ${hidden[1]}px 0)`
      })
    }
  })
  useEffect(() => {
    const { current: box } = ref
    if (!box) {
      return undefined
    }
    let named = false
    let until = performance.now() + LOOKS_EVERY_MS
    const read = (): void => {
      const now = box.querySelector('input') !== null
      if (now !== named) {
        named = now
        setEditing(now)
        if (now) {
          latest.current.onEditing()
        }
      }
    }
    read()
    const observer = new MutationObserver(read)
    observer.observe(box, { subtree: true, childList: true })
    const timer = setInterval(() => {
      if (document.querySelector(OPEN_OVER_IT)) {
        until = performance.now() + AFTER_MENU_MS
      } else if (!named && performance.now() > until && !latest.current.isHeld()) {
        latest.current.onClose()
      }
    }, LOOKS_EVERY_MS)
    return () => {
      observer.disconnect()
      clearInterval(timer)
    }
  }, [ref])
  useLayoutEffect(() => {
    if (editing) {
      // Unseen, it could not take the focus.
      const input = ref.current?.querySelector('input')
      input?.focus()
      input?.select()
    }
  }, [editing, ref])
  return (
    <div
      ref={ref}
      inert={!editing}
      aria-hidden={!editing}
      className={cn(
        'absolute z-10 data-away:invisible **:transition-none! **:data-agent-spinner:animate-none',
        editing ? 'bg-worktree-sidebar' : 'pointer-events-none invisible'
      )}
    >
      {children}
    </div>
  )
}
