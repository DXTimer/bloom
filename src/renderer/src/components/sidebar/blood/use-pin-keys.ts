import {
  useCallback,
  useContext,
  useEffect,
  useRef,
  type KeyboardEvent,
  type RefObject
} from 'react'
import { FolderMenuContext } from '@/components/bots/folders/BotFolderMenu'
import type { BloodControl } from './blood-paint'

export type BotFolderActions = {
  make: () => void
  /** Moves a pinned row; false at the end of the pins, or when it is not pinned. */
  shiftPin: (id: string, step: number) => boolean
}

/** What needs Orca's folder menu from outside its provider. */
export function useBotFolderActions(): BotFolderActions {
  const menu = useContext(FolderMenuContext)
  return {
    make: () => menu?.edit({ kind: 'new', keys: [] }),
    shiftPin: (id, step) => {
      const pins = menu?.pins
      const at = pins?.listed.indexOf(id) ?? -1
      if (!pins || at === -1) {
        return false
      }
      pins.shift(id, step)
      return pins.listed[at + step] !== undefined
    }
  }
}

/** Alt with an up or down arrow moves a pin as movePinByKey does, and the focus goes with it. */
export function usePinKeys(args: {
  actions: RefObject<BotFolderActions | null>
  shown: readonly { id: string }[]
  controls: readonly BloodControl[]
  buttonOf: (control: BloodControl | undefined) => HTMLElement | null
  /** Brings a row that is out of view into it. */
  show: (at: number) => void
}): (row: BloodControl['row'], event: KeyboardEvent) => void {
  const { actions, shown, controls, buttonOf, show } = args
  const moving = useRef<{ id: string; from: number; button: Element; sought: boolean } | null>(null)
  useEffect(() => {
    const move = moving.current
    const at = move ? shown.findIndex(({ id }) => id === move.id) : -1
    if (!move || at === -1 || at === move.from) {
      return
    }
    const focused = document.activeElement
    if (focused !== move.button && !(move.sought && focused === document.body)) {
      moving.current = null
      return
    }
    const button = buttonOf(controls.find(({ row }) => row?.kind === 'bot' && row.at === at))
    if (button) {
      moving.current = null
      button.focus()
    } else if (!move.sought) {
      move.sought = true
      show(at)
    }
  }, [buttonOf, controls, show, shown])
  return useCallback(
    (row, event) => {
      const step = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0
      const id = row?.kind === 'bot' ? shown[row.at]?.id : undefined
      if (
        !step ||
        !id ||
        !row ||
        !event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey
      ) {
        return
      }
      if (actions.current?.shiftPin(id, step)) {
        event.preventDefault()
        moving.current = { id, from: row.at, button: event.currentTarget, sought: false }
      }
    },
    [actions, shown]
  )
}
