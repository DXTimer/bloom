// Puts two PNGs side by side, or counts the pixels that differ:
//   node blood/tools/compare.mjs LEFT.png RIGHT.png OUT.png side|diff
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
const r = createRequire(new URL('../../package.json', import.meta.url))
const { PNG } = r('pngjs')
const [a, b, out, mode] = process.argv.slice(2)
const A = PNG.sync.read(readFileSync(a)),
  B = PNG.sync.read(readFileSync(b))
const g = mode === 'diff' ? 0 : 24,
  w = mode === 'diff' ? A.width : A.width + g + B.width,
  h = Math.max(A.height, B.height)
const O = new PNG({ width: w, height: h })
let n = 0,
  sum = 0
for (let y = 0; y < h; y++) {
  for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4
    O.data[o + 3] = 255
    if (mode === 'diff') {
      let m = 0
      for (let c = 0; c < 3; c++) {
        const d = Math.abs(A.data[(y * A.width + x) * 4 + c] - B.data[(y * B.width + x) * 4 + c])
        O.data[o + c] = d
        m = Math.max(m, d)
      }
      sum += m
      if (m > 32) {
        n++
      }
    } else {
      const s = x < A.width ? [A, x] : x >= A.width + g ? [B, x - A.width - g] : null
      for (let c = 0; c < 3; c++) {
        O.data[o + c] = s && y < s[0].height ? s[0].data[(y * s[0].width + s[1]) * 4 + c] : 255
      }
    }
  }
}
writeFileSync(out, PNG.sync.write(O))
if (mode === 'diff') {
  console.log(
    `${out.split('/').pop()}: ${((100 * n) / (w * h)).toFixed(2)}% of pixels differ by more than 32/255; mean ${(sum / (w * h)).toFixed(2)}`
  )
}
