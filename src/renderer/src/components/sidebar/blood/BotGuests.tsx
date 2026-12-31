import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject
} from 'react'
import { flushSync } from 'react-dom'
import { BotGuest, type GuestPlace } from './BotGuest'

/** A bot, a folder or a line, by its name in the book. */
export type GuestId = { kind: 'bot' | 'line'; id: string }
type Guest = GuestId & {
  /** One for a hover card makes way for the next. */
  stays: boolean
  /** As it was made, for a menu or a card that is open when its row goes, as a finished worker's does. */
  made: ReactNode
}
export type BotGuestsHandle = {
  /** Makes Orca's row for this one, if it is not there, and gives its element. */
  ask: (who: GuestId, why: 'card' | 'menu') => HTMLElement | null
  /** The pointer or the focus left a row. */
  left: () => void
  close: () => void
}

const OWN_ROW = '[data-worktree-card-surface], [data-bot-folder-header], [data-bot-sidebar-chat]'
/** Not a dialog inside a pane of the page itself. */
const OPEN_OVER_IT =
  ':is([role="menu"], [role="dialog"], [role="alertdialog"], [data-slot="hover-card-content"]):not(#root *)'
const AFTER_CARD_MS = 500
/** A dialog that a menu opens may still have to load. */
const AFTER_MENU_MS = 4000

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
  /** Whether the pointer or the focus is on the row. */
  isHeld: (who: GuestId) => boolean
  onEditing: (who: GuestId) => void
  children: (who: GuestId) => ReactNode
}): React.JSX.Element {
  const holder = useRef<HTMLDivElement>(null)
  const [guests, setGuests] = useState<readonly Guest[]>([])
  if (renaming !== null && !guests.some(({ id }) => id === renaming)) {
    setGuests([...guests, { kind: 'bot', id: renaming, stays: true, made: null }])
  }
  const elementOf = (id: string, inside: string): HTMLElement | null =>
    holder.current?.querySelector<HTMLElement>(
      `[data-bot-guest="${CSS.escape(id)}"] :is(${inside})`
    ) ?? null

  const latest = useRef({ isHeld, elementOf })
  useLayoutEffect(() => {
    latest.current = { isHeld, elementOf }
  })
  /** Counts what may have ended a row's use; each time the wait for the sweep starts again. */
  const [ended, setEnded] = useState(0)
  const isThere = guests.length > 0
  const stays = guests.some((one) => one.stays)
  const leave = (): void => {
    if (isThere) {
      setEnded((count) => count + 1)
    }
  }
  useEffect(() => {
    if (!isThere) {
      return undefined
    }
    const sweep = setTimeout(
      () => {
        // What is open over it says so when it goes.
        if (!document.querySelector(OPEN_OVER_IT)) {
          const { isHeld, elementOf } = latest.current
          setGuests((old) => {
            const kept = old.filter((one) => isHeld(one) || elementOf(one.id, 'input'))
            return kept.length < old.length ? kept : old
          })
        }
      },
      stays ? AFTER_MENU_MS : AFTER_CARD_MS
    )
    return () => clearTimeout(sweep)
  }, [isThere, stays, ended])
  useEffect(() => {
    if (!isThere) {
      return undefined
    }
    // Menus, dialogs and cards come and go there.
    const observer = new MutationObserver(() => setEnded((count) => count + 1))
    observer.observe(document.body, { childList: true })
    return () => observer.disconnect()
  }, [isThere])

  useImperativeHandle(ref, () => ({
    ask: ({ kind, id }, why) => {
      const old = guests.find((one) => one.id === id)
      if (!old || (why === 'menu' && !old.stays)) {
        const others = guests.filter((one) => one.stays && one.id !== id)
        flushSync(() =>
          setGuests([...others, { kind, id, stays: why === 'menu', made: children({ kind, id }) }])
        )
      }
      // While its name changes a row has no card.
      return why === 'card' && elementOf(id, 'input') ? null : elementOf(id, OWN_ROW)
    },
    left: leave,
    close: () => setGuests((old) => (old.length > 0 ? [] : old))
  }))
  return (
    <div ref={holder} className="contents">
      {guests.map((guest) => (
        <BotGuest
          key={guest.id}
          id={guest.id}
          placeOf={() => placeOf(guest)}
          onEditing={(editing) => {
            if (editing) {
              onEditing(guest)
            } else {
              leave()
            }
          }}
        >
          {children(guest) ?? guest.made}
        </BotGuest>
      ))}
    </div>
  )
}
