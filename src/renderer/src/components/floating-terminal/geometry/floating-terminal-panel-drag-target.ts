const FLOATING_TERMINAL_DRAG_SURFACE =
  '[data-tab-group-strip-id],[data-floating-terminal-drag-handle]'
// The Studio look docks the panel, so a drag would only change its saved floating place.
const DOCKED = '[data-studio-terminal=""]'
const FLOATING_TERMINAL_NO_DRAG_SELECTOR =
  'button,input,textarea,select,[role="menu"],[role="menuitem"],[data-tab-id],[data-client-hosted-browser-row-id],[data-floating-terminal-no-drag]'

export function getFloatingTerminalDragSurface(target: EventTarget): Element | null {
  return target instanceof Element &&
    !target.closest(`${FLOATING_TERMINAL_NO_DRAG_SELECTOR},${DOCKED}`)
    ? target.closest(FLOATING_TERMINAL_DRAG_SURFACE)
    : null
}
