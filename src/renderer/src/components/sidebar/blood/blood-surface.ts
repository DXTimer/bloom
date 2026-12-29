import { memoizeSuccessfulLoad } from '#shared/concurrency/memoize-successful-load'
import bloodWasmUrl from './wasm/sidebar.wasm?url'
import type { BloodFeed } from './blood-feed'

type BloodExports = {
  memory: WebAssembly.Memory
  blood_alloc: (bytes: number, align: number) => number
  blood_free: (at: number, bytes: number) => void
  __wasm_call_ctors?: () => void
  open_surface: (width: number, height: number, reduced: number) => bigint
  close_surface: (surface: bigint) => number
  feed_surface: (surface: bigint, at: number, bytes: number) => number
  take_told: (surface: bigint) => bigint
  read_icon: (surface: bigint, slot: number, at: number, bytes: number) => number
  step_surface: (
    surface: bigint,
    nowNs: bigint,
    kind: number,
    mods: number,
    a: number,
    b: number,
    header: number,
    words: number
  ) => number
} & Record<`read_surface_${string}`, (surface: bigint, at: number, items: number) => number>

/** Blood's host events, pkg/ui/web/js/abi.js. */
export const BLOOD_EVENT = {
  none: 0,
  resize: 2,
  move: 3,
  down: 4,
  up: 5,
  scroll: 6,
  blur: 12,
  access: 17
} as const
export const BLOOD_ACCESS_PRESS = 1

/** What the sidebar asks for, sidebar/feed.blood. */
export const BLOOD_TOLD = {
  open: 1,
  flipDone: 2,
  fold: 3,
  foldDone: 4,
  foldAll: 5,
  more: 6,
  toggleThreads: 7,
  search: 8,
  new: 9,
  filter: 10,
  bell: 11,
  projectMenu: 12,
  projectNew: 13,
  settings: 14,
  rowMenu: 16,
  pick: 17,
  menuShut: 18,
  toggleBots: 19,
  openBot: 20,
  /** Only from the page: a right-click on a bot. */
  botMenu: 21,
  newBotMenu: 22,
  firstBot: 23,
  foldBot: 24,
  openLine: 25,
  foldLine: 26,
  /** Only from the page: a right-click on a line under a bot. */
  lineMenu: 27,
  findBot: 28,
  folderMenu: 29,
  review: 30
} as const
export type BloodTold = { what: number; at: number }

const ABI_VERSION = 2
const HEADER_WORDS = 32
// Bytes per item, and where its count sits in the header.
const PLANES = {
  quads: [80, 2],
  runs: [64, 5],
  strokes: [64, 7],
  images: [64, 8],
  clips: [32, 9],
  text: [1, 10],
  controls: [64, 11],
  names: [1, 12]
} as const
type PlaneName = keyof typeof PLANES
const PLANE_NAMES: readonly PlaneName[] = [
  'quads',
  'runs',
  'strokes',
  'images',
  'clips',
  'text',
  'controls',
  'names'
]

/** Views into Blood's memory, valid until the next call into it. */
export type BloodFrame = Record<PlaneName, DataView> & {
  /** When Blood wants to run again: now, at a time in ms, or not at all. */
  wake: 'now' | number | null
}

export type BloodSurface = {
  step: (kind?: number, a?: number, b?: number, mods?: number) => BloodFrame
  feed: (feed: BloodFeed) => void
  told: () => BloodTold | null
  iconSvg: (slot: number) => string
  close: () => void
}

const loadBloodModule = memoizeSuccessfulLoad(async () => {
  const response = await fetch(bloodWasmUrl)
  return WebAssembly.compile(await response.arrayBuffer())
})

const encoder = new TextEncoder()
const decoder = new TextDecoder()

export async function openBloodSurface(width: number, height: number): Promise<BloodSurface> {
  const { exports } = await WebAssembly.instantiate(await loadBloodModule(), {})
  // SAFETY: the wasm file is built from blood/web in this repository, which exports exactly these.
  const e = exports as unknown as BloodExports
  e.__wasm_call_ctors?.()
  const surface = e.open_surface(width, height, 0)
  const header = e.blood_alloc(HEADER_WORDS * 4, 16) >>> 0
  const rooms = new Map<PlaneName, { at: number; items: number }>()

  const readPlane = (name: PlaneName, items: number): DataView => {
    const [stride] = PLANES[name]
    let room = rooms.get(name)
    if (!room || room.items < items) {
      if (room) {
        e.blood_free(room.at, room.items * stride)
      }
      const next = Math.max(64, items * 2)
      room = { at: e.blood_alloc(next * stride, 16) >>> 0, items: next }
      rooms.set(name, room)
    }
    if (items > 0) {
      e[`read_surface_${name}`](surface, room.at, room.items)
    }
    return new DataView(e.memory.buffer, room.at, items * stride)
  }

  const wakeOf = (view: DataView): BloodFrame['wake'] => {
    const flags = view.getUint32(4, true)
    return flags & 4 ? 'now' : flags & 8 ? Number(view.getBigUint64(64, true)) / 1e6 : null
  }

  return {
    step(kind = BLOOD_EVENT.none, a = 0, b = 0, mods = 0) {
      const now = BigInt(Math.round(performance.now() * 1e6))
      const ok = e.step_surface(surface, now, kind, mods, a, b, header, HEADER_WORDS)
      const head = new DataView(e.memory.buffer.slice(header, header + HEADER_WORDS * 4))
      if (!ok || head.getUint32(0, true) !== ABI_VERSION) {
        throw new Error('The Blood sidebar did not draw')
      }
      for (const name of PLANE_NAMES) {
        readPlane(name, head.getUint32(PLANES[name][1] * 4, true))
      }
      // Growing one plane can move Blood's memory, so take the views once all are read.
      const view = (name: PlaneName): DataView =>
        new DataView(
          e.memory.buffer,
          rooms.get(name)!.at,
          head.getUint32(PLANES[name][1] * 4, true) * PLANES[name][0]
        )
      return {
        quads: view('quads'),
        runs: view('runs'),
        strokes: view('strokes'),
        images: view('images'),
        clips: view('clips'),
        text: view('text'),
        controls: view('controls'),
        names: view('names'),
        wake: wakeOf(head)
      }
    },
    feed(feed) {
      const bytes = encoder.encode(JSON.stringify(feed))
      const at = e.blood_alloc(bytes.length, 16) >>> 0
      new Uint8Array(e.memory.buffer, at, bytes.length).set(bytes)
      const taken = e.feed_surface(surface, at, bytes.length)
      e.blood_free(at, bytes.length)
      if (!taken) {
        throw new Error('The Blood sidebar refused its rows')
      }
    },
    told() {
      const word = e.take_told(surface)
      return word === 0n ? null : { what: Number(word >> 32n), at: Number(word & 0xffffffffn) }
    },
    iconSvg(slot) {
      const room = 8192
      const at = e.blood_alloc(room, 16) >>> 0
      const length = e.read_icon(surface, slot, at, room)
      const text = decoder.decode(new Uint8Array(e.memory.buffer, at, Math.min(length, room)))
      e.blood_free(at, room)
      return length <= room ? text : ''
    },
    close() {
      e.close_surface(surface)
    }
  }
}
