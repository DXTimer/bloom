// Makes blood/mac/icon.icns and icon-dev.icns: Orca's own icon with dark red (Bloom) or blue (Bloom Dev) in place of
// black, so the three are told apart at once.
//   node blood/mac/draw-icon.mjs [dev] [PREVIEW.png]     (the result is in git)
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { crc32, deflateSync, inflateSync } from 'node:zlib'

const dev = process.argv[2] === 'dev'
const preview = process.argv[dev ? 3 : 2]
const COLOUR = dev ? [20, 78, 176] : [150, 16, 28]
const SIZE = 1024
const here = import.meta.dirname
const file = readFileSync(resolve(here, '../../resources/build/icon.png'))
if (file.readUInt32BE(16) !== SIZE || file[24] !== 8 || file[25] !== 6) {
  throw new Error('expected a 1024 pixel icon with 8 bits for each of red, green, blue and alpha')
}
const parts = []
for (let at = 8; at < file.length; at += 12 + file.readUInt32BE(at)) {
  if (file.toString('latin1', at + 4, at + 8) === 'IDAT') {
    parts.push(file.subarray(at + 8, at + 8 + file.readUInt32BE(at)))
  }
}
const packed = inflateSync(Buffer.concat(parts))
const stride = SIZE * 4
let pixels = Buffer.alloc(stride * SIZE)
for (let y = 0; y < SIZE; y++) {
  const filter = packed[y * (stride + 1)]
  for (let x = 0; x < stride; x++) {
    const left = x >= 4 ? pixels[y * stride + x - 4] : 0
    const up = y > 0 ? pixels[(y - 1) * stride + x] : 0
    const corner = x >= 4 && y > 0 ? pixels[(y - 1) * stride + x - 4] : 0
    const guess = left + up - corner
    const [a, b, c] = [left, up, corner].map((each) => Math.abs(guess - each))
    const paeth = a <= b && a <= c ? left : b <= c ? up : corner
    pixels[y * stride + x] =
      packed[y * (stride + 1) + 1 + x] + [0, left, up, (left + up) >> 1, paeth][filter]
  }
}
for (let at = 0; at < pixels.length; at += 4) {
  const light = (pixels[at] + pixels[at + 1] + pixels[at + 2]) / 765
  COLOUR.forEach((part, i) => {
    pixels[at + i] = Math.round(255 * light + part * (1 - light))
  })
}

const chunk = (type, body) => {
  const text = Buffer.concat([Buffer.from(type), body])
  const [length, sum] = [Buffer.alloc(4), Buffer.alloc(4)]
  length.writeUInt32BE(body.length)
  sum.writeUInt32BE(crc32(text))
  return Buffer.concat([length, text, sum])
}
const png = (size) => {
  const rows = Buffer.alloc((size * 4 + 1) * size)
  for (let y = 0; y < size; y++) {
    pixels.copy(rows, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4)
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(size, 0)
  head.writeUInt32BE(size, 4)
  head.set([8, 6, 0, 0, 0], 8)
  return Buffer.concat([
    file.subarray(0, 8),
    chunk('IHDR', head),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ])
}
const half = (size) => {
  const next = Buffer.alloc(size * size)
  for (let y = 0; y < size / 2; y++) {
    for (let x = 0; x < size / 2; x++) {
      const four = [0, 4, size * 4, size * 4 + 4].map((step) => (y * size * 2 + x * 2) * 4 + step)
      const alpha = four.reduce((sum, at) => sum + pixels[at + 3], 0)
      const to = (y * (size / 2) + x) * 4
      for (let i = 0; i < 3; i++) {
        next[to + i] = alpha
          ? Math.round(four.reduce((sum, at) => sum + pixels[at + i] * pixels[at + 3], 0) / alpha)
          : 0
      }
      next[to + 3] = Math.round(alpha / 4)
    }
  }
  pixels = next
}
const NAMES = {
  1024: ['ic10'],
  512: ['ic09', 'ic14'],
  256: ['ic08', 'ic13'],
  128: ['ic07'],
  64: ['ic12'],
  32: ['ic11']
}
const entries = []
for (let size = SIZE; size >= 32; size /= 2) {
  const picture = png(size)
  if (size === 512 && preview) {
    writeFileSync(preview, picture)
  }
  for (const name of NAMES[size]) {
    const head = Buffer.alloc(8)
    head.write(name, 'latin1')
    head.writeUInt32BE(picture.length + 8, 4)
    entries.push(head, picture)
  }
  half(size)
}
const body = Buffer.concat(entries)
const head = Buffer.alloc(8)
head.write('icns', 'latin1')
head.writeUInt32BE(body.length + 8, 4)
writeFileSync(join(here, dev ? 'icon-dev.icns' : 'icon.icns'), Buffer.concat([head, body]))
