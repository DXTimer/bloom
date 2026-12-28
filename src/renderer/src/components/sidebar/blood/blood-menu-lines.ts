import type { BloodMenuLine } from '#shared/blood-sidebar/blood-sidebar-window'

const LINES = [
  '[role="menuitem"]',
  '[role="menuitemcheckbox"]',
  '[role="menuitemradio"]',
  '[role="radio"]',
  '[role="separator"]',
  '[data-slot$="menu-label"]'
].join(',')

/** The open menu on top: a submenu once it is open, else the menu itself. */
export const topMenu = (): HTMLElement | null =>
  [...document.querySelectorAll<HTMLElement>('[role="menu"][data-state="open"]')].at(-1) ?? null

export const menuElements = (menu: HTMLElement): HTMLElement[] => [
  ...menu.querySelectorAll<HTMLElement>(LINES)
]

function labelOf(element: HTMLElement): string {
  const copy = element.cloneNode(true)
  if (!(copy instanceof HTMLElement)) {
    return ''
  }
  copy
    .querySelectorAll('svg,[data-slot$="menu-shortcut"],.sr-only')
    .forEach((each) => each.remove())
  const text = copy.textContent?.trim() ?? ''
  // A line's name and its present choice sit in elements of their own, set apart by layout alone.
  const parts = [...copy.querySelectorAll('*')]
    .filter((each) => each.childElementCount === 0)
    .flatMap((each) => each.textContent?.trim() || [])
  return (parts.join('') === text ? parts.join('  ') : text).replace(/\s*\n\s*/g, ' ')
}

/** Reads an open React menu as lines Blood can draw. */
export function readMenuLines(menu: HTMLElement): BloodMenuLine[] {
  const lines = menuElements(menu).map((element): BloodMenuLine => {
    if (element.getAttribute('role') === 'separator') {
      return { line: true }
    }
    const heading = element.dataset.slot?.endsWith('menu-label') ?? false
    const off =
      heading ||
      element.hasAttribute('data-disabled') ||
      element.getAttribute('aria-disabled') === 'true'
    return {
      label: labelOf(element),
      ...(off ? { off } : {}),
      ...(element.getAttribute('aria-checked') === 'true' ? { checked: true } : {}),
      ...(element.dataset.variant === 'destructive' ? { danger: true } : {}),
      ...(element.getAttribute('aria-haspopup') === 'menu' ? { more: true } : {})
    }
  })
  return lines
}
