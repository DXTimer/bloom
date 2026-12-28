import { useLayoutEffect, useState } from 'react'

const foreground = (percent: number): string =>
  `color-mix(in srgb, var(--worktree-sidebar-foreground) ${percent}%, transparent)`

/** What each color of `Look` in blood/sidebar/theme.blood is in the page: light, and dark where that differs. */
const COLORS = {
  sidebar: ['var(--worktree-sidebar)'],
  foreground: ['var(--worktree-sidebar-foreground)'],
  title: ['var(--foreground)'],
  // Studio's color for the selected row; the other looks keep the title's.
  picked: ['var(--foreground)'],
  // UnifiedThreadRow.tsx
  settled: ['color-mix(in srgb, var(--foreground) 25%, var(--muted-foreground))'],
  muted: ['var(--muted-foreground)'],
  destructive: ['var(--destructive)'],
  doneDot: ['var(--agent-done)'],
  question: ['var(--agent-question)'],
  questionText: ['var(--agent-question-text)'],
  // main.css, the [data-worktree-card-v2] rules
  hover: [foreground(4.5), foreground(5.5)],
  selected: [
    `var(--worktree-sidebar-active, ${foreground(7.5)})`,
    `var(--worktree-sidebar-active, ${foreground(9)})`
  ],
  divider: ['var(--worktree-sidebar-section-divider)']
} as const satisfies Record<string, readonly [light: string, dark?: string]>

type ColorName = keyof typeof COLORS
const COLOR_NAMES = Object.keys(COLORS).filter((name): name is ColorName => name in COLORS)

/** Colors as 0xRRGGBBAA. */
export type BloodColors = Record<ColorName, number>
export type BloodLook = { dark: boolean; colors: BloodColors }

/** Mixing a color makes the browser answer in plain sRGB, whatever it was written in. */
function packed(css: string): number {
  const [red = 0, green = 0, blue = 0, alpha = 1] = (
    css.replace(/^color\(srgb/, '').match(/-?[\d.]+(?:e[-+]?\d+)?/g) ?? []
  ).map(Number)
  return [red, green, blue, alpha].reduce(
    (all, part) => all * 256 + Math.round(255 * Math.min(1, Math.max(0, part))),
    0
  )
}

/** The page's sidebar colors at this moment, where `host` is. */
export function readBloodLook(host: Element): BloodLook {
  const dark = document.documentElement.classList.contains('dark')
  const probe = host.appendChild(document.createElement('span'))
  const style = getComputedStyle(probe)
  const read = (name: ColorName): number => {
    const [light, night = light]: readonly [string, string?] = COLORS[name]
    const own = dark ? night : light
    const color =
      name === 'picked' && document.documentElement.dataset.look === 'studio'
        ? 'var(--worktree-sidebar-accent-foreground)'
        : own
    probe.style.color = `color-mix(in srgb, ${color}, ${color})`
    return packed(style.color)
  }
  // SAFETY: COLOR_NAMES holds every name in COLORS.
  const colors = Object.fromEntries(COLOR_NAMES.map((name) => [name, read(name)])) as BloodColors
  probe.remove()
  return { dark, colors }
}

/** Follows the theme, macOS switching, app themes and a tinted sidebar: all of them change an attribute on the way up. */
export function useBloodLook(host: Element | null): BloodLook {
  const [look, setLook] = useState(() => readBloodLook(document.body))
  useLayoutEffect(() => {
    if (!host) {
      return undefined
    }
    const read = (): void => {
      const next = readBloodLook(host)
      setLook((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next))
    }
    read()
    const observer = new MutationObserver(read)
    for (let each: Element | null = host.parentElement; each; each = each.parentElement) {
      observer.observe(each, { attributes: true })
    }
    return () => observer.disconnect()
  }, [host])
  return look
}
