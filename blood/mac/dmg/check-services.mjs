// Looks in the finished app for places of Orca and stops when one is there that is not on the short list.
//   node blood/mac/dmg/check-services.mjs Bloom.app CHECKOUT
import { readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { brotliDecompressSync } from 'node:zlib'
import { ALLOWED, OFF, PLACES } from './services.mjs'

const [app, checkout] = process.argv.slice(2)
const asar = createRequire(join(checkout, 'package.json'))('@electron/asar')
const archive = join(app, 'Contents/Resources/app.asar')
const places = new Map()
let count = 0

function look(name, content) {
  count += 1
  for (const [found] of content.toString('latin1').matchAll(PLACES)) {
    const place = found.replace(/[./]+$/, '')
    places.set(place, (places.get(place) ?? new Set()).add(name))
  }
  if (name.endsWith('.br')) {
    look(name.slice(0, -3), brotliDecompressSync(content))
  }
}
for (const path of asar.listPackage(archive)) {
  const name = path.slice(1)
  const entry = asar.statFile(archive, name)
  if (!entry.files && !entry.link && !entry.unpacked) {
    look(name, asar.extractFile(archive, name))
  }
}
function walk(folder) {
  for (const each of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, each.name)
    if (each.isDirectory()) {
      walk(path)
    } else if (each.isFile() && path !== archive) {
      look(path.slice(app.length + 1), readFileSync(path))
    }
  }
}
walk(app)

const reasons = new Map()
const forbidden = []
for (const [place, files] of [...places].sort(([a], [b]) => a.localeCompare(b))) {
  const reason = ALLOWED.find(([pattern]) => pattern.test(place))?.[1]
  if (reason) {
    reasons.set(reason, [...(reasons.get(reason) ?? []), place])
  } else {
    forbidden.push(`${place}\n   in ${[...files].slice(0, 4).join(', ')}`)
  }
}
console.log(`${count} files looked at for places of Orca; its services stay off:`)
console.log(OFF.map(([from, , what]) => `   ${from.replaceAll("'", '')}: ${what}`).join('\n'))
for (const [reason, names] of reasons) {
  console.log(`allowed, ${reason}\n   ${names.join(', ')}`)
}
if (count < 5000) {
  console.error('\nStopped: too few files; was this the whole app?')
  process.exit(1)
}
if (forbidden.length > 0) {
  console.error(
    `\nStopped: these are in the app and not on the short list in services.mjs:\n${forbidden.join('\n')}`
  )
  process.exit(1)
}
