// Which pages an agent uses in the built-in browser, what it does there, and whether the person took one over.
import { useSyncExternalStore } from 'react'
import { createListenerSet } from '#shared/collections/listener-set'
import type {
  BrowserAgentActivityEvent,
  BrowserAgentStep
} from '#shared/browser/automation/browser-agent-activity-contract'

export type LiveBrowserPage = {
  pageId: string
  /** The chat whose agent uses the page. */
  sessionId: string
  /** The agent used it within the last seconds. */
  live: boolean
  /** The person has it, and the agent waits. */
  held: boolean
  /** The latest command; it stays between two commands. */
  step: BrowserAgentStep | null
  /** That command still runs. */
  running: boolean
}

const MAX_PAGES = 100
const listeners = createListenerSet()
let pages: ReadonlyMap<string, LiveBrowserPage> = new Map()

function write(page: LiveBrowserPage): void {
  const next = new Map(pages)
  // Newest use last, unless it only goes on.
  if (!pages.get(page.pageId)?.live && page.live) {
    next.delete(page.pageId)
  }
  next.set(page.pageId, page)
  for (const [id, each] of next) {
    if (next.size <= MAX_PAGES) {
      break
    }
    if (!each.live && !each.held) {
      next.delete(id)
    }
  }
  pages = next
  listeners.notify()
}

export function recordLiveBrowserActivity(event: BrowserAgentActivityEvent): void {
  const previous = pages.get(event.browserPageId)
  // Another program's agent names no chat, so no chat can show it.
  const sessionId = event.agentSessionId ?? (event.active ? undefined : previous?.sessionId)
  if (!sessionId) {
    forgetLiveBrowserPage(event.browserPageId)
    return
  }
  write({
    pageId: event.browserPageId,
    sessionId,
    live: event.active,
    held: event.held === true,
    step: event.step ?? (event.active ? (previous?.step ?? null) : null),
    running: event.step !== undefined
  })
}

export function forgetLiveBrowserPage(pageId: string): void {
  if (pages.has(pageId)) {
    const next = new Map(pages)
    next.delete(pageId)
    pages = next
    listeners.notify()
  }
}

const readPages = (): ReadonlyMap<string, LiveBrowserPage> => pages

export function useLiveBrowserPages(): ReadonlyMap<string, LiveBrowserPage> {
  return useSyncExternalStore(listeners.subscribe, readPages, readPages)
}

export function useLiveBrowserPage(pageId: string | null): LiveBrowserPage | null {
  const read = (): LiveBrowserPage | null => (pageId ? (pages.get(pageId) ?? null) : null)
  return useSyncExternalStore(listeners.subscribe, read, read)
}
