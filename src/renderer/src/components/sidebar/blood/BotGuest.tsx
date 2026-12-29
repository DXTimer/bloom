import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/class-names'

/** Where Blood drew the row, and how much of it the list's edges hide. */
export type GuestPlace = {
  left: number
  top: number
  width: number
  hidden: readonly [above: number, below: number]
}

/** Orca's own row for one bot or line, there only for its menu, a new name or its hover card. */
export function BotGuest({
  id,
  placeOf,
  onEditing,
  children
}: {
  /** What BotGuests.tsx finds it by. */
  id: string
  /** Null while Blood does not show the row. */
  placeOf: () => GuestPlace | null
  /** Its name is about to change, or did. */
  onEditing: (editing: boolean) => void
  children: ReactNode
}): React.JSX.Element {
  const holder = useRef<HTMLDivElement>(null)
  const [editing, setEditing] = useState(false)
  const latest = useRef(onEditing)
  useLayoutEffect(() => {
    latest.current = onEditing
    const place = placeOf()
    const { current: box } = holder
    box?.toggleAttribute('data-away', !place)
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
    const { current: box } = holder
    if (!box) {
      return undefined
    }
    let named = false
    const read = (): void => {
      const now = box.querySelector('input') !== null
      if (now !== named) {
        named = now
        setEditing(now)
        latest.current(now)
      }
    }
    read()
    const observer = new MutationObserver(read)
    observer.observe(box, { subtree: true, childList: true })
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => {
    if (editing) {
      // Unseen, it could not take the focus.
      const input = holder.current?.querySelector('input')
      input?.focus()
      input?.select()
    }
  }, [editing])
  return (
    <div
      ref={holder}
      data-bot-guest={id}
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
