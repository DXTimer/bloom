import { getBrowserPageViewportWidth } from '../guest/browser-page-viewport'

const FALLBACK_WIDTH = 1024
const MAX_PAGES = 100
const widths = new Map<string, number>()

/** Remembers how wide the page stands in its tab, so the window scales it instead of laying it out again. */
export function keepLiveBrowserPageWidth(pageId: string): void {
  const width = getBrowserPageViewportWidth(pageId)
  if (width > 0) {
    widths.delete(pageId)
    widths.set(pageId, width)
    const oldest = widths.keys().next().value
    if (widths.size > MAX_PAGES && oldest !== undefined) {
      widths.delete(oldest)
    }
  }
}

export function liveBrowserPageWidth(pageId: string): number {
  return widths.get(pageId) ?? FALLBACK_WIDTH
}
