import {
  createContext,
  useContext,
  useLayoutEffect,
  useState,
  type ReactNode,
  type RefCallback
} from 'react'
import { createPortal } from 'react-dom'

const RegisterSlotContext = createContext<RefCallback<HTMLElement> | null>(null)
const SlotContext = createContext<HTMLElement | null>(null)

// Kept free when the dock takes the transcript's floor, as the worker chip's own floor is.
const DETAILS_FLOOR = '--native-chat-composer-details-floor'

/** Lets the composer draw its machine, folder and branch over the transcript's end. */
export function NativeChatComposerDetailsProvider({
  children
}: {
  children: ReactNode
}): React.JSX.Element {
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  return (
    <RegisterSlotContext.Provider value={setSlot}>
      <SlotContext.Provider value={slot}>{children}</SlotContext.Provider>
    </RegisterSlotContext.Provider>
  )
}

/** The transcript's last line, on the worker chip's row: goes inside the transcript's relative view. */
export function NativeChatComposerDetailsSlot(): React.JSX.Element {
  return (
    <div
      ref={useContext(RegisterSlotContext)}
      data-native-chat-composer-details-slot=""
      className="pointer-events-none absolute inset-x-0 bottom-0 z-10"
    />
  )
}

/** Draws `children` from the message box's left edge up to the button in the middle of the row. */
export function NativeChatComposerDetailsPortal({
  children
}: {
  children: ReactNode
}): React.JSX.Element | null {
  const slot = useContext(SlotContext)
  useLayoutEffect(() => {
    const pane = slot?.closest<HTMLElement>('[data-native-chat-root]')
    pane?.style.setProperty(DETAILS_FLOOR, 'calc(var(--spacing) * 6.5)')
    return () => {
      pane?.style.removeProperty(DETAILS_FLOOR)
    }
  }, [slot])
  return slot
    ? createPortal(
        <div className="native-chat-composer-gutter">
          <div className="mx-auto w-full max-w-(--chat-content-max-width)">
            <div className="native-chat-composer-details @container">{children}</div>
          </div>
        </div>,
        slot
      )
    : null
}
