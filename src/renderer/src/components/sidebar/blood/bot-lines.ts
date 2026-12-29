import type { FeedBotLine, FeedFold } from './blood-feed'
import { partPicture } from './bot-picture'

const SURFACE = '[data-worktree-card-surface]'
/** The row that stands for a bot, a group or a folder itself. */
export const OWN_ROW = `${SURFACE}, [data-bot-folder-header]`
const CHAT = '[data-bot-sidebar-chat]'
const ROW = `${CHAT}, [data-bot-sidebar-line] ${SURFACE}`
const WORKER_TITLE = '[data-worktree-title-inline-rename]'
/** Clear of the numbers bots' own pictures have. */
export const FIRST_LINE_PICTURE = 100_000

/** The pictures of lines, kept while what they show stays the same. */
export type LinePictures = Map<string, HTMLCanvasElement | null>

const isShown = (element: Element): boolean => element.closest('.sr-only') === null

function shownText(element: Element | null | undefined): string {
  if (!element) {
    return ''
  }
  const copy = element.cloneNode(true)
  if (copy instanceof Element) {
    copy.querySelectorAll('.sr-only').forEach((hidden) => hidden.remove())
  }
  return copy.textContent?.trim() ?? ''
}

const arrowOf = (row: Element): HTMLElement | null =>
  row.querySelector<HTMLElement>('button[aria-expanded]:not([aria-haspopup])')

/** The arrow of a bot's or a line's own row. */
export function readFold(row: Element | null): FeedFold {
  const arrow = row && arrowOf(row)
  return {
    foldName: arrow?.getAttribute('aria-label') ?? '',
    open: arrow?.getAttribute('aria-expanded') === 'true'
  }
}

/** What stands before the title in its row, and after it. */
function besides(row: Element, title: Element): { before: Element[]; after: Element[] } {
  const before: Element[] = []
  const after: Element[] = []
  for (let each: Element | null = title; each && each !== row; each = each.parentElement) {
    const beside = [...(each.parentElement?.children ?? [])]
    const at = beside.indexOf(each)
    before.unshift(...beside.slice(0, at))
    after.push(...beside.slice(at + 1))
  }
  return { before, after }
}

function isDimmed(row: Element, entry: Element): boolean {
  for (let each: Element | null = row; each && each !== entry; each = each.parentElement) {
    if (Number(getComputedStyle(each).opacity) < 1) {
      return true
    }
  }
  return false
}

/** Where a link's words are; its own box has room around them. */
function wordsBox(link: Element): DOMRect {
  const range = document.createRange()
  const words = [...link.querySelectorAll('*'), link]
    .flatMap((each) => [...each.childNodes])
    .find((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim())
  range.selectNodeContents(words ?? link)
  return range.getBoundingClientRect()
}

/** What stands under a bot's row, and the element each line's clicks go to. */
export function readBotLines(
  entry: Element,
  first: number,
  muted: string,
  kept: LinePictures,
  onReady: () => void
): { lines: FeedBotLine[]; rows: HTMLElement[]; pictures: [number, HTMLCanvasElement][] } {
  const home = entry.getBoundingClientRect()
  const own = entry.querySelector(OWN_ROW)
  const rows = [
    ...entry.querySelectorAll<HTMLElement>(`${ROW}, button, [data-bot-folder] p`)
  ].filter(
    (row) =>
      row.matches(ROW) ||
      (!own?.contains(row) && row.closest(`${CHAT}, ${SURFACE}`) === null && isShown(row))
  )
  const pictures: [number, HTMLCanvasElement][] = []
  const lines = rows.map((row, index): FeedBotLine => {
    const at = first + index
    const box = row.getBoundingClientRect()
    const isLink = !row.matches(ROW)
    const isChat = row.matches(CHAT)
    const title =
      (isLink
        ? null
        : isChat
          ? row.children[1]?.querySelector('span > span')
          : row.querySelector(WORKER_TITLE)) ?? row
    const words = isLink ? wordsBox(row) : title.getBoundingClientRect()
    const style = getComputedStyle(title)
    const { before, after } = isLink
      ? {
          before: [...row.querySelectorAll('svg')].filter(
            (icon) => icon.getBoundingClientRect().x < words.x
          ),
          after: [...row.querySelectorAll('svg')].filter(
            (icon) => icon.getBoundingClientRect().x > words.x
          )
        }
      : besides(row, title)
    const rings = [...row.querySelectorAll('[data-agent-spinner]')].filter(isShown)
    const ring = rings
      .map((each) => each.getBoundingClientRect())
      .find(({ x, width }) => width > 0 && x < words.x)
    const slot = [...row.querySelectorAll('[data-worktree-card-slot]')].find(isShown)
    const said = isChat ? row.querySelector('[data-bot-row-value]') : slot
    const spoken = said?.querySelector('[aria-hidden]:not(svg)') ?? said
    const value = shownText(spoken)
    const fold = readFold(isLink ? null : row)
    // Folded, a worker says how many are under it, before its own state.
    const count =
      isChat || !fold.foldName || fold.open
        ? null
        : arrowOf(row)?.parentElement?.parentElement?.querySelector(
            ':scope > span:first-child > [aria-hidden]:not(button)'
          )
    const paint = (id: number, parts: Element[], x: number, width: number): number => {
      const key = `${width}x${box.height} ${parts.map((part) => `${part.getBoundingClientRect().x - x} ${part.outerHTML}`).join('')}`
      let picture = kept.get(key)
      if (picture === undefined) {
        picture = width > 0 && parts.length > 0 ? partPicture(parts, x, box, width, onReady) : null
        kept.set(key, picture)
      }
      if (!picture) {
        return 0
      }
      pictures.push([id, picture])
      return id
    }
    const id = FIRST_LINE_PICTURE + 2 * at
    const working = rings.some((each) => each.getBoundingClientRect().x > words.x)
    const mark = isLink
      ? after
      : slot && !working && !value && slot.childElementCount > 0
        ? [slot]
        : []
    const markBox = mark[0]?.getBoundingClientRect()
    const endX = isLink ? words.right : (markBox?.x ?? 0)
    const end = markBox ? paint(id + 1, mark, endX, Math.ceil(markBox.right - endX)) : 0
    return {
      at,
      top: box.y - home.y,
      height: box.height,
      left: box.x - home.x,
      text: words.x - home.x,
      titleWidth: isLink ? words.width + 0.5 : 0,
      title: shownText(title),
      value: [shownText(count), value].filter(Boolean).join('  '),
      loud: Boolean(value && spoken) && Number(getComputedStyle(spoken ?? row).fontWeight) >= 500,
      needs: shownText(row.querySelector('[data-bot-row-badge] [aria-hidden]')),
      picture: paint(id, before, box.x, words.x - box.x),
      end,
      endWidth: end && markBox ? Math.ceil(markBox.right - endX) : 0,
      ringX: ring ? ring.x - box.x : 0,
      ringY: ring ? ring.y - box.y : 0,
      ring: ring?.width ?? 0,
      working,
      active:
        row.getAttribute('aria-current') === 'true' ||
        row.getAttribute('data-worktree-card-active') === 'primary',
      bold: Number(style.fontWeight) >= 600,
      quiet: style.color === muted,
      dimmed: isDimmed(row, entry),
      size: Number.parseFloat(style.fontSize),
      ...fold
    }
  })
  return { lines, rows, pictures }
}

/** Orca's own arrow, which a click on Blood's stands for. */
export const pressFold = (row: Element | null | undefined): void => {
  if (row) {
    arrowOf(row)?.click()
  }
}
