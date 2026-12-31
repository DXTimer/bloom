import {
  NATIVE_CHAT_VISUAL_CONTROLS,
  NATIVE_CHAT_VISUAL_MIN_OPENABLE_IMAGE_SIDE
} from '../../../../../../shared/native-chat/visuals/native-chat-visual-shell'

export type NativeChatVisualOpenableImage = {
  /** Where it stands among all elements of the page's body. */
  place: number
  src: string
  alt: string
}

type FilledPage = { html: string; filledImages?: readonly string[] }

/** Sized as an icon by the page; the frame also checks the size it is drawn at. */
function isIcon(img: HTMLImageElement): boolean {
  const sides = [
    img.style.width || img.getAttribute('width'),
    img.style.height || img.getAttribute('height')
  ]
    .filter((side) => /^\s*[\d.]+(?:px)?\s*$/.test(side ?? ''))
    .map((side) => Number.parseFloat(side ?? ''))
  // One side alone can be the short one of a long picture.
  const least = NATIVE_CHAT_VISUAL_MIN_OPENABLE_IMAGE_SIDE / (sides.length === 1 ? 2 : 1)
  return sides.length > 0 && Math.max(...sides) < least
}

function imageSources(img: HTMLImageElement): string[] {
  const picture = img.parentElement?.tagName === 'PICTURE' ? img.parentElement : null
  const sets = [img, ...(picture?.querySelectorAll('source') ?? [])].map(
    (element) => element.getAttribute('srcset') ?? ''
  )
  return [
    (img.getAttribute('src') ?? '').trim(),
    ...sets.flatMap((set) => set.split(/\s+/).map((candidate) => candidate.replace(/,+$/, '')))
  ]
}

const inStyle = (style: string, filled: readonly string[]): string | undefined =>
  style.includes('data:') ? filled.find((uri) => style.includes(uri)) : undefined

/** Elements the page's style sheets give one of the images as background; a later rule wins. */
function styledBackgrounds(page: Document, filled: readonly string[]): Map<Element, string> {
  const found = new Map<Element, string>()
  const read = (rules: CSSRuleList): void => {
    for (const rule of rules) {
      if (rule instanceof CSSStyleRule) {
        const src = inStyle(rule.style.backgroundImage, filled)
        if (src !== undefined) {
          try {
            // A picture drawn before or after an element is clicked as that element.
            const elements = page.querySelectorAll(
              rule.selectorText.replace(/::?(?:before|after)\b/g, '')
            )
            elements.forEach((element) => found.set(element, src))
          } catch {
            // A selector this document cannot ask for draws nothing to open.
          }
        }
      } else if (rule instanceof CSSGroupingRule) {
        read(rule.cssRules)
      }
    }
  }
  for (const { textContent } of page.querySelectorAll('style')) {
    if (inStyle(textContent, filled) !== undefined) {
      const sheet = new CSSStyleSheet()
      sheet.replaceSync(textContent)
      read(sheet.cssRules)
    }
  }
  return found
}

function openableImages({ html, filledImages = [] }: FilledPage): NativeChatVisualOpenableImage[] {
  if (filledImages.length === 0) {
    return []
  }
  // Opened as the frame's own document is, so every element of the body has the same place there.
  const page = new DOMParser().parseFromString(
    `<!doctype html><html><head></head>${html}`,
    'text/html'
  )
  const backgrounds = styledBackgrounds(page, filledImages)
  // The frame runs scripts, so there a noscript holds only text.
  return [...page.body.querySelectorAll('*')]
    .filter((element) => !element.parentElement?.closest('noscript'))
    .flatMap((element, place) => {
      let src: string | undefined
      if (element instanceof HTMLImageElement) {
        const named = imageSources(element)
        src =
          element.hasAttribute('usemap') || isIcon(element)
            ? undefined
            : filledImages.find((uri) => named.includes(uri))
      } else if (element instanceof SVGImageElement) {
        src = filledImages.find((uri) => uri === element.href.baseVal)
      } else {
        src = inStyle(element.getAttribute('style') ?? '', filledImages) ?? backgrounds.get(element)
      }
      return src === undefined || element.closest(NATIVE_CHAT_VISUAL_CONTROLS)
        ? []
        : [{ place, src, alt: imageName(element) }]
    })
}

const imageName = (element: Element): string =>
  (element.getAttribute('alt') || element.getAttribute('aria-label') || '').trim()

const known = new WeakMap<object, NativeChatVisualOpenableImage[]>()

/** The page's images a click may open: only those whose bytes this app filled in, found by parsing it as the frame does; nothing loads or runs. */
export function nativeChatVisualOpenableImages(
  page: FilledPage
): readonly NativeChatVisualOpenableImage[] {
  const images = known.get(page) ?? openableImages(page)
  known.set(page, images)
  return images
}
