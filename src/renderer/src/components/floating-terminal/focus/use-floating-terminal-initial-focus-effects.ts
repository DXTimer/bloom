import { useEffect } from 'react'
import { focusTerminalTabSurface } from '@/lib/pane-manager/pane-focus/focus-terminal-tab-surface'
import { reportFloatingFocus } from './floating-terminal-focus-reporting'
import type { FloatingTerminalPanelLocalState } from '../state/use-floating-terminal-panel-local-state'

/** Unfolded with a key, Studio's terminal header keeps the keyboard, so a second press never reaches the shell. */
const foldHeaderHasFocus = (): boolean =>
  document.activeElement?.closest('[data-studio-terminal-fold]') != null

type FloatingTerminalInitialFocusInput = {
  activeTerminalId: string | null
  hasVisibleFloatingTabs: boolean
} & Pick<FloatingTerminalPanelLocalState, 'panelRef'> & { open: boolean }

export function useFloatingTerminalInitialFocusEffects({
  activeTerminalId,
  hasVisibleFloatingTabs,
  panelRef,
  open
}: FloatingTerminalInitialFocusInput): void {
  useEffect(() => {
    if (!open || !activeTerminalId) {
      return
    }
    focusTerminalTabSurface(activeTerminalId, null, {
      // A split's "+" or pane menu focuses its group before its portaled content takes keyboard focus.
      shouldFocus: () =>
        !document.body.hasAttribute('data-tab-create-menu-open') &&
        !foldHeaderHasFocus() &&
        !document.activeElement?.closest(
          '[data-pane-actions-menu-trigger][data-state="open"],[data-contextual-tour-target="tab-create-menu"],[data-slot="dropdown-menu-content"]'
        ),
      onImeRefocusSkipped: (active) => reportFloatingFocus(active),
      refreshImeContext: true
    })
  }, [activeTerminalId, open])

  useEffect(() => {
    if (!open || hasVisibleFloatingTabs || foldHeaderHasFocus()) {
      return
    }
    panelRef.current?.focus({ preventScroll: true })
  }, [hasVisibleFloatingTabs, open, panelRef])
}
