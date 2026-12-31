// Stops the DMG when something of the person who made it is in the app.
//   node check-private.mjs APP BUILD_FOLDER NAME...      looks for home folders, those names, keys and source maps
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, relative } from 'node:path'
import { brotliDecompressSync, gunzipSync } from 'node:zlib'

// The build folder names nobody, so compilers may leave it in the app.
const [app, work, ...person] = process.argv.slice(2)
const asar = createRequire(join(work, 'code/node_modules/app-builder-lib/package.json'))(
  '@electron/asar'
)
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const names = [...new Set(person.map((each) => each.trim()).filter((each) => each.length > 3))]
const MUST_NOT = [
  ...names.map((name) => [
    'a name of the maker',
    new RegExp(`(?<![A-Za-z0-9])${escape(name)}(?![A-Za-z0-9])`, 'gi')
  ]),
  ['a private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----\s*[A-Za-z0-9+/=]{40}/g],
  [
    'a token',
    /\b(?:gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{60,}|sk-ant-[a-z0-9]+-[A-Za-z0-9_-]{40,}|sk-(?:proj-)?[A-Za-z0-9]{40,}|xox[abps]-\d{8,}-[A-Za-z0-9-]{20,}|AKIA[0-9A-Z]{16}|phc_[A-Za-z0-9]{30,})\b/g
  ]
]
const FOLDER = /\/(?:Users|home)\/([A-Za-z0-9._-]+)\//g
const FILES =
  /\.map$|(?:^|\/)(?:\.env(?:\.|$)|orca-data\.json|credentials\.json|auth\.json|bot\.json|\.DS_Store|\.git(?:\/|$))/

const problems = new Map()
const folders = new Map()
let count = 0
const note = (what, where) => problems.set(what, [...(problems.get(what) ?? []), where])
function look(root) {
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) {
      continue
    }
    const file = join(entry.parentPath, entry.name)
    const shown = relative(root, file)
    if (FILES.test(shown)) {
      note('a file that does not belong there', shown)
    }
    let bytes = readFileSync(file)
    if (file.endsWith('.br')) {
      bytes = brotliDecompressSync(bytes)
    } else if (file.endsWith('.gz')) {
      bytes = gunzipSync(bytes)
    }
    count++
    // V8 keeps some strings with two bytes for each letter.
    for (const text of [
      bytes.toString('latin1'),
      bytes.includes('U\0s\0e\0r\0s\0') ? bytes.toString('utf16le') : ''
    ]) {
      for (const [what, pattern] of MUST_NOT) {
        for (const [match] of text.matchAll(pattern)) {
          note(`${what}: ${match.slice(0, 40)}`, shown)
        }
      }
      for (const [, name] of text.matchAll(FOLDER)) {
        folders.set(name, (folders.get(name) ?? new Set()).add(shown))
      }
    }
  }
}
look(app)
// An asar is its files one after another, so their text was read above; their names stand in its list.
const archive = join(app, 'Contents/Resources/app.asar')
for (const name of asar.listPackage(archive).filter((each) => FILES.test(each))) {
  note('a file that does not belong there', `app.asar${name}`)
}
const links = execFileSync('/usr/bin/find', [app, '-type', 'l', '-lname', '/*'], {
  encoding: 'utf8'
}).trim()
if (links) {
  note('a link to a place outside the app', links)
}

console.log(`   ${count} files looked at`)
for (const [name, where] of folders) {
  console.log(`   home folder named in a text: ${name} (${where.size}x, ${[...where][0]})`)
}
for (const [what, where] of problems) {
  console.log(`   FOUND ${what}\n      ${[...new Set(where)].slice(0, 5).join('\n      ')}`)
}
if (problems.size > 0) {
  process.exitCode = 1
}
