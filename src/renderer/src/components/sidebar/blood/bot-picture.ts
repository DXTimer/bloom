/** A bot's picture box: the 32px face plus the 4px its corner mark sticks out. */
const PICTURE = 36
const FACE = 24
const SCALE = 3

export type FaceRing = 'attention' | 'working' | 'current' | null

const marks = new Map<string, HTMLImageElement>()

/** An icon of the page as a picture; null until the browser has read it. */
function markImage(svg: SVGElement, onReady: () => void): HTMLImageElement | null {
  const { width, height } = svg.getBoundingClientRect()
  const copy = svg.cloneNode(true)
  if (!(copy instanceof SVGElement)) {
    return null
  }
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  copy.setAttribute('width', String(width * SCALE))
  copy.setAttribute('height', String(height * SCALE))
  copy.style.color = getComputedStyle(svg).color
  const source = copy.outerHTML
  let image = marks.get(source)
  if (!image) {
    image = new Image()
    image.src = `data:image/svg+xml,${encodeURIComponent(source)}`
    marks.set(source, image)
  }
  if (!image.complete) {
    image.addEventListener('load', onReady, { once: true })
    return null
  }
  // Drawing one that failed to load throws.
  return image.naturalWidth > 0 ? image : null
}

const pixels = (value: string, whole: number): number =>
  value.startsWith('calc(100% - ')
    ? whole - Number.parseFloat(value.slice(12))
    : Number.parseFloat(value)

/** Cuts the holes a radial-gradient mask leaves for a corner mark or an overlapping face. */
function cutHoles(context: CanvasRenderingContext2D, mask: string, box: DOMRect): void {
  const holes = mask.matchAll(
    /circle at (calc\([^)]*\)|[\d.]+px) (calc\([^)]*\)|[\d.]+px), (?:transparent|rgba\(0, 0, 0, 0\)) ([\d.]+)px/g
  )
  for (const [, x, y, radius] of holes) {
    context.save()
    context.globalCompositeOperation = 'destination-out'
    context.beginPath()
    context.arc(
      box.x + pixels(x, box.width),
      box.y + pixels(y, box.height),
      Number(radius) + 0.25,
      0,
      7
    )
    context.fill()
    context.restore()
  }
}

/** Draws an element and what is in it: fills, borders, pictures, icons and letters. */
function drawElement(
  context: CanvasRenderingContext2D,
  element: Element,
  onReady: () => void,
  masks: boolean
): void {
  if (element.matches('[data-agent-spinner], .sr-only')) {
    return
  }
  const style = getComputedStyle(element)
  const opacity = Number(style.opacity)
  const box = element.getBoundingClientRect()
  if (opacity === 0 || style.display === 'none') {
    return
  }
  context.save()
  context.globalAlpha *= opacity
  context.beginPath()
  context.roundRect(box.x, box.y, box.width, box.height, Number.parseFloat(style.borderRadius) || 0)
  context.fillStyle = style.backgroundColor
  context.fill()
  if (style.overflow !== 'visible') {
    context.clip()
  }
  if (element instanceof HTMLImageElement) {
    if (element.complete && element.naturalWidth > 0) {
      const { naturalWidth, naturalHeight } = element
      const zoom =
        style.objectFit === 'cover'
          ? Math.min(naturalWidth / box.width, naturalHeight / box.height)
          : 0
      const width = zoom ? box.width * zoom : naturalWidth
      const height = zoom ? box.height * zoom : naturalHeight
      context.drawImage(
        element,
        (naturalWidth - width) / 2,
        (naturalHeight - height) / 2,
        width,
        height,
        box.x,
        box.y,
        box.width,
        box.height
      )
    }
  } else if (element instanceof SVGElement) {
    const image = markImage(element, onReady)
    if (image) {
      context.drawImage(image, box.x, box.y, box.width, box.height)
    }
  } else {
    for (const child of element.childNodes) {
      if (child instanceof Element) {
        drawElement(context, child, onReady, masks)
      } else if (child.textContent?.trim()) {
        context.fillStyle = style.color
        context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
        context.textAlign = 'center'
        context.textBaseline = 'middle'
        context.fillText(child.textContent.trim(), box.x + box.width / 2, box.y + box.height / 2)
      }
    }
  }
  context.restore()
  if (masks && style.maskImage !== 'none') {
    cutHoles(context, style.maskImage, box)
  }
}

function canvasOf(
  size: number,
  height = size
): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  const canvas = document.createElement('canvas')
  canvas.width = size * SCALE
  canvas.height = height * SCALE
  const context = canvas.getContext('2d')
  context?.scale(SCALE, SCALE)
  return context ? [canvas, context] : null
}

/** The row's picture with its corner mark, as the page shows it. The turning ring is left to Blood. */
export function botPicture(
  picture: Element,
  onReady: () => void,
  /** A folder's icon stands on a fill of its own. */
  withFill = false
): HTMLCanvasElement | null {
  const made = canvasOf(PICTURE)
  if (!made) {
    return null
  }
  const [canvas, context] = made
  const { x, y } = picture.getBoundingClientRect()
  context.translate(-x, -y)
  for (const part of withFill ? [picture] : picture.children) {
    drawElement(context, part, onReady, true)
  }
  return canvas
}

/** Parts of a row side by side, in a box as high as the row that starts at `x`. */
export function partPicture(
  parts: readonly Element[],
  x: number,
  row: DOMRect,
  width: number,
  onReady: () => void
): HTMLCanvasElement | null {
  const made = canvasOf(width, row.height)
  if (!made) {
    return null
  }
  const [canvas, context] = made
  context.translate(-x, -row.y)
  for (const part of parts) {
    drawElement(context, part, onReady, true)
  }
  return canvas
}

/** The round face in the folded header with its ring, BotCollapsedPreview.tsx. */
export function botFace(
  picture: Element,
  ring: FaceRing,
  onReady: () => void
): HTMLCanvasElement | null {
  const made = canvasOf(FACE)
  const face = picture.firstElementChild
  if (!made || !face) {
    return null
  }
  const [canvas, context] = made
  const middle = FACE / 2
  const style = getComputedStyle(picture)
  const circle = (radius: number, color: string): void => {
    context.beginPath()
    context.arc(middle, middle, radius, 0, 7)
    context.fillStyle = style.getPropertyValue(color)
    context.fill()
  }
  if (ring === 'attention') {
    circle(11.5, '--status-warning-text')
  } else if (ring !== 'working') {
    circle(12, ring === 'current' ? '--sidebar-foreground' : '--sidebar')
  }
  const gap = ring === 'attention' || ring === 'working'
  circle(10, '--worktree-sidebar')
  context.beginPath()
  context.arc(middle, middle, gap ? 9 : 10, 0, 7)
  context.clip()
  const { x, y, width } = face.getBoundingClientRect()
  context.translate(2, 2)
  context.scale(20 / width, 20 / width)
  context.translate(-x, -y)
  for (const part of face.children) {
    drawElement(context, part, onReady, false)
  }
  return canvas
}
