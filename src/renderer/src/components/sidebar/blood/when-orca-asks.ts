import { useAppStore } from '@/store'

const WITHIN_MS = 3000
const QUESTIONS = '[role="dialog"],[role="alertdialog"]'

/** Calls back once if what was just picked opens a question or moves Orca to another place. */
export function whenOrcaAsks(then: () => void): void {
  const questions = document.querySelectorAll(QUESTIONS).length
  const place = (): string => {
    const { activeView, activeModal, activeWorktreeId, activeTabId } = useAppStore.getState()
    return [activeView, activeModal, activeWorktreeId, activeTabId].join(' ')
  }
  const before = place()
  const look = (): void => {
    if (document.querySelectorAll(QUESTIONS).length > questions || place() !== before) {
      stop()
      then()
    }
  }
  const observer = new MutationObserver(look)
  observer.observe(document.body, { subtree: true, childList: true })
  const unsubscribe = useAppStore.subscribe(look)
  const timer = setTimeout(() => stop(), WITHIN_MS)
  const stop = (): void => {
    observer.disconnect()
    unsubscribe()
    clearTimeout(timer)
  }
}
