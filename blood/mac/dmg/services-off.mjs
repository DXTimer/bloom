// Takes the addresses of Orca's services out of the source, before anything is built from it.
//   node blood/mac/dmg/services-off.mjs      (dmg.sh runs this in its own checkout, never in yours)
import { execFileSync } from 'node:child_process'
import { lstatSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { OFF } from './services.mjs'

const code = resolve(import.meta.dirname, '../../..')
// From git, because reading the folders follows the links between installed packages without end.
const files = execFileSync('git', ['ls-files', '-z', 'src', 'mobile/src', 'mobile/app'], {
  cwd: code,
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024
})
  .split('\0')
  .filter((file) => /\.(ts|tsx|js|mjs|cjs|json)$/.test(file) && !/\.test\./.test(file))
  .filter((file) => !basename(file).includes('fixture'))
  .map((file) => join(code, file))
  .filter((file) => lstatSync(file).isFile())
const found = new Map(OFF.map(([from]) => [from, 0]))
for (const file of files) {
  const before = readFileSync(file, 'utf8')
  let after = before
  for (const [from, to] of OFF) {
    if (after.includes(from)) {
      after = after.replaceAll(from, to)
      found.set(from, found.get(from) + 1)
    }
  }
  if (after !== before) {
    writeFileSync(file, after)
  }
}
const gone = [...found].filter(([, count]) => count === 0).map(([from]) => from)
if (gone.length > 0) {
  console.error(
    `Orca wrote these addresses in another way; look where they went, and change services.mjs:\n${gone.join('\n')}`
  )
  process.exit(1)
}
console.log([...found].map(([from, count]) => `${from}: ${count} files`).join('\n'))
