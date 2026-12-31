// Still pictures of pages, taken from the screen once per page and scheme and kept on disk.
import {
  committedTransaction,
  indexedDbConnection,
  settledRequest
} from '@/app-shell/storage/indexeddb-connection'

export type ArtifactStill = {
  key: string
  revision: string
  /** Null for a page that drew nothing to see without its scripts. */
  blob: Blob | null
  /** CSS pixels it was taken at, so a larger place can take a sharper one. */
  width: number
  at: number
}

const STORE = 'stills'
const MAX_STILLS = 600
const MAX_WIDTH_PX = 640
/** Inside the rounding of the box around it. */
const CORNER = 6
const BLANK_SAMPLE = 24
const BLANK_SPREAD = 6

const connect = indexedDbConnection(indexedDB, 'bloom-artifact-stills', 1, (db) => {
  db.createObjectStore(STORE, { keyPath: 'key' }).createIndex('at', 'at')
})
const listeners = new Map<string, Set<() => void>>()

export function onArtifactStill(key: string, listener: () => void): () => void {
  const each = listeners.get(key) ?? new Set()
  listeners.set(key, each.add(listener))
  return () => {
    each.delete(listener)
    if (each.size === 0 && listeners.get(key) === each) {
      listeners.delete(key)
    }
  }
}

export async function readArtifactStill(key: string): Promise<ArtifactStill | undefined> {
  const db = await connect()
  return settledRequest(db.transaction(STORE).objectStore(STORE).get(key))
}

async function saveArtifactStill(still: ArtifactStill): Promise<void> {
  const db = await connect()
  const tx = db.transaction(STORE, 'readwrite')
  const store = tx.objectStore(STORE)
  store.put(still)
  const over = (await settledRequest(store.count())) - MAX_STILLS
  if (over > 0) {
    for (const old of await settledRequest(store.index('at').getAllKeys(null, over))) {
      store.delete(old)
    }
  }
  await committedTransaction(tx)
  listeners.get(still.key)?.forEach((listener) => listener())
}

/** One flat colour: nothing a person would recognize. */
function isBlank(picture: ImageBitmap): boolean {
  const canvas = new OffscreenCanvas(BLANK_SAMPLE, BLANK_SAMPLE)
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) {
    return false
  }
  context.drawImage(picture, 0, 0, BLANK_SAMPLE, BLANK_SAMPLE)
  const { data } = context.getImageData(0, 0, BLANK_SAMPLE, BLANK_SAMPLE)
  return data.every((value, index) => Math.abs(value - data[index % 4]!) <= BLANK_SPREAD)
}

/** Takes the frame as it stands on screen; false when something covers it or nothing was drawn. */
export async function takeArtifactStill(
  frame: HTMLIFrameElement,
  clip: Element,
  page: { key: string; revision: string }
): Promise<boolean> {
  const capture = window.api.nativeChat.captureFrame
  const { x, y, width, height } = clip.getBoundingClientRect()
  const inset = Math.min(CORNER, width / 2, height / 2)
  const visible =
    width > 1 &&
    height > 1 &&
    [x + inset, x + width - inset].every((left) =>
      [y + inset, y + height - inset].every((top) => document.elementFromPoint(left, top) === frame)
    )
  if (!capture || !visible) {
    return false
  }
  try {
    const shot = await capture({ x, y, width, height })
    const picture = await createImageBitmap(new Blob([new Uint8Array(shot.png)]))
    const scale = Math.min(1, MAX_WIDTH_PX / picture.width)
    const canvas = new OffscreenCanvas(
      Math.max(1, Math.round(picture.width * scale)),
      Math.max(1, Math.round(picture.height * scale))
    )
    canvas.getContext('2d')?.drawImage(picture, 0, 0, canvas.width, canvas.height)
    const blob = isBlank(picture)
      ? null
      : await canvas.convertToBlob({ type: 'image/webp', quality: 0.85 })
    picture.close()
    await saveArtifactStill({ ...page, blob, width: Math.round(width), at: Date.now() })
    return true
  } catch {
    return false
  }
}

let line: Promise<unknown> = Promise.resolve()

/** One page at a time is drawn for its still. */
export function inStillLine(run: () => Promise<void>): void {
  line = line.then(run, run)
}
