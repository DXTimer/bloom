import { useImperativeHandle, useRef, useState, type ReactNode, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { BotGuest, type GuestPlace } from './BotGuest'

/** A bot, a folder or a line, by its name in the book. */
export type GuestId = { kind: 'bot' | 'line'; id: string }
type Guest = GuestId & {
  /** One for a hover card makes way for the next. */
  stays: boolean
}
export type BotGuestsHandle = {
  /** Makes Orca's row for this one, if it is not there, and gives its element. */
  ask: (who: GuestId, why: 'card' | 'menu') => HTMLElement | null
  close: () => void
}

const OWN_ROW = '[data-worktree-card-surface], [data-bot-folder-header], [data-bot-sidebar-chat]'

/** The few rows React makes at a time: normally none, and one for a hover card, a menu or a new name. */
export function BotGuests({
  ref,
  renaming,
  placeOf,
  isHeld,
  onEditing,
  children
}: {
  ref: RefObject<BotGuestsHandle | null>
  /** A bot whose row must be there to take a new name. */
  renaming: string | null
  placeOf: (who: GuestId) => GuestPlace | null
  isHeld: (who: GuestId) => boolean
  onEditing: (who: GuestId) => void
  children: (who: GuestId) => ReactNode
}): React.JSX.Element {
  const [guests, setGuests] = useState<readonly Guest[]>([])
  const boxes = useRef(new Map<string, RefObject<HTMLDivElement | null>>())
  if (renaming !== null && !guests.some(({ id }) => id === renaming)) {
    setGuests([...guests, { kind: 'bot', id: renaming, stays: true }])
  }
  useImperativeHandle(ref, () => ({
    ask: ({ kind, id }, why) => {
      const old = guests.find((one) => one.id === id)
      if (!old || (why === 'menu' && !old.stays)) {
        const others = guests.filter((one) => one.stays && one.id !== id)
        flushSync(() => setGuests([...others, { kind, id, stays: why === 'menu' }]))
      }
      const row = boxes.current.get(id)?.current?.querySelector<HTMLElement>(OWN_ROW)
      // While its name changes a row has no card.
      return row && !(why === 'card' && row.querySelector('input')) ? row : null
    },
    close: () => setGuests((old) => (old.length > 0 ? [] : old))
  }))
  return (
    <>
      {guests.map((guest) => {
        const { id } = guest
        const box = boxes.current.get(id) ?? { current: null }
        boxes.current.set(id, box)
        return (
          <BotGuest
            key={id}
            ref={box}
            placeOf={() => placeOf(guest)}
            isHeld={() => isHeld(guest)}
            onEditing={() => {
              setGuests((old) => old.map((one) => (one.id === id ? { ...one, stays: true } : one)))
              onEditing(guest)
            }}
            onClose={() => {
              boxes.current.delete(id)
              setGuests((old) => old.filter((one) => one.id !== id))
            }}
          >
            {children(guest)}
          </BotGuest>
        )
      })}
    </>
  )
}
