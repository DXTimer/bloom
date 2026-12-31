import { useCallback, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

// By group, as a pane and the tab row over it are drawn in different trees.
const slots = new Map<string, HTMLElement>()
const listeners = new Set<() => void>()

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The place in a group's tab row for the buttons of the pane that shows, in the order the pane gives them. */
export function PaneActionsSlot({ groupId }: { groupId: string }): React.JSX.Element {
  const register = useCallback(
    (element: HTMLDivElement | null) => {
      if (!element) {
        return undefined
      }
      slots.set(groupId, element)
      listeners.forEach((listener) => listener())
      return () => {
        if (slots.get(groupId) === element) {
          slots.delete(groupId)
          listeners.forEach((listener) => listener())
        }
      }
    },
    [groupId]
  )
  return (
    <div
      ref={register}
      data-pane-actions-slot=""
      className="flex shrink-0 items-center gap-1 empty:hidden"
    />
  )
}

/** Marks a chat's two split buttons, which the row's menu offers while the row is too narrow for them. */
export const CHAT_SPLIT_BUTTONS_ATTRIBUTE = 'data-chat-split-buttons'

export function usePaneActionsSlot(groupId: string): HTMLElement | null {
  return useSyncExternalStore(subscribe, () => slots.get(groupId) ?? null)
}

/** Draws a pane's buttons in its tab row, or right here where the row has no place for them. */
export function PaneActions({
  groupId,
  children
}: {
  groupId: string
  children: ReactNode
}): React.JSX.Element {
  const slot = usePaneActionsSlot(groupId)
  return slot ? createPortal(children, slot) : <>{children}</>
}
