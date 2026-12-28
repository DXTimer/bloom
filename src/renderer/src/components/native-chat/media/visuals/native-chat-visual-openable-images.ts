import { NATIVE_CHAT_VISUAL_MIN_OPENABLE_IMAGE_SIDE } from '../../../../../../shared/native-chat/visuals/native-chat-visual-shell'

export type NativeChatVisualOpenableImage = {
  /** Where it stands in the page's `document.images`. */
  place: number
  src: string
  alt: string
}

// A click here already means something else.
const CONTROLS = [
  'a,button,label,summary,input,select,textarea,[onclick],[contenteditable]',
  ...['button', 'link', 'tab', 'option', 'menuitem', 'checkbox', 'radio', 'switch'].map(
    (role) => `[role=${role}]`
  )
].join()

/** Sized as an icon by the page; the frame also checks the size it is drawn at. */
function isIcon(img: HTMLImageElement): boolean {
  const sides = [
    img.style.width || img.getAttribute('width'),
    img.style.height || img.getAttribute('height')
  ]
    .filter((side) => /^\s*[\d.]+(?:px)?\s*$/.test(side ?? ''))
    .map((side) => Number.parseFloat(side ?? ''))
  return sides.length > 0 && Math.max(...sides) < NATIVE_CHAT_VISUAL_MIN_OPENABLE_IMAGE_SIDE
}

function sources(img: HTMLImageElement): string[] {
  const picture = img.parentElement?.tagName === 'PICTURE' ? img.parentElement : null
  const sets = [img, ...(picture?.querySelectorAll('source') ?? [])].map(
    (element) => element.getAttribute('srcset') ?? ''
  )
  return [
    (img.getAttribute('src') ?? '').trim(),
    ...sets.flatMap((set) => set.split(/\s+/).map((candidate) => candidate.replace(/,+$/, '')))
  ]
}

/** The page's images a click may open: only those whose bytes this app filled in, found by parsing it as the frame does; nothing loads or runs. */
export function nativeChatVisualOpenableImages(
  html: string,
  filled: readonly string[]
): NativeChatVisualOpenableImage[] {
  if (filled.length === 0) {
    return []
  }
  const page = new DOMParser().parseFromString(html, 'text/html')
  // The frame runs scripts, so there a noscript holds only text.
  return [...page.images]
    .filter((img) => !img.closest('noscript'))
    .flatMap((img, place) => {
      if (img.hasAttribute('usemap') || img.closest(CONTROLS) || isIcon(img)) {
        return []
      }
      const named = sources(img)
      const src = filled.find((uri) => named.includes(uri))
      return src === undefined ? [] : [{ place, src, alt: img.alt.trim() }]
    })
}
