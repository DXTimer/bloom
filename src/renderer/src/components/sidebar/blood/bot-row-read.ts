import { OWN_ROW, readFold } from './bot-lines'

export const PINS_HEADER = '[data-bot-pins-header]'
/** The row itself; a bot's chats and their workspaces stand under it. */
export const ownRow = (entry: Element | undefined): HTMLElement | null =>
  entry?.querySelector<HTMLElement>(`${OWN_ROW}, ${PINS_HEADER} button`) ?? null
export const reviewButton = (entry: Element | undefined): HTMLElement | null =>
  entry?.querySelector<HTMLElement>(
    `[data-bot-row-badge] button, ${PINS_HEADER} button:not([aria-expanded])`
  ) ?? null

/** What a hidden row says about itself. */
export function readRow(entry: Element) {
  const surface = ownRow(entry)
  const said = (what: string): string => {
    const part = surface?.querySelector(`[data-bot-row-${what}]`)
    return (part?.querySelector('[aria-hidden]:not(svg)') ?? part)?.textContent?.trim() ?? ''
  }
  return {
    line: said('line'),
    age: said('value'),
    needs: said('badge'),
    working:
      (surface?.querySelector('[data-worktree-card-status-slot] [data-agent-spinner]') ?? null) !==
      null,
    active: surface?.getAttribute('data-worktree-card-active') === 'primary',
    dimmed: surface !== null && Number(getComputedStyle(surface).opacity) < 1,
    picture: surface?.firstElementChild ?? null,
    menuName: '',
    ...readFold(surface)
  }
}

/** The same for a folder, whose second line is its size. */
export function readFolder(entry: Element) {
  const header = ownRow(entry)
  return {
    ...readRow(entry),
    line: [...(header?.querySelectorAll('span.truncate') ?? [])].at(-1)?.textContent ?? '',
    menuName: header?.querySelector('button[aria-haspopup]')?.getAttribute('aria-label') ?? ''
  }
}

/** The same for the heading over pinned rows, whose second line is how many it hides. */
export function readPins(entry: Element) {
  return {
    ...readRow(entry),
    line: ownRow(entry)?.querySelector('span')?.textContent ?? '',
    needs: reviewButton(entry)?.querySelector('[aria-hidden]')?.textContent?.trim() ?? '',
    open: ownRow(entry)?.getAttribute('aria-expanded') === 'true',
    picture: null
  }
}
