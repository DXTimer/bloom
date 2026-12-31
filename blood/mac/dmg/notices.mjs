// Writes out/bloom-notices: the licence of every package the build installed, of its Rust crates, Electron and Node.
//   node blood/mac/dmg/notices.mjs CARGO_HOME NODE_FOLDER      (dmg.sh runs this in its checkout)
// It also names packages that only help to build; leaving one out by mistake would be worse.
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync
} from 'node:fs'
import { join, resolve } from 'node:path'

const [cargo, node] = process.argv.slice(2)
const code = resolve(import.meta.dirname, '../../..')
const out = join(code, 'out/bloom-notices')
const LICENCE = /^(licen[cs]e|copying|notice|copyright|unlicense)([-._].*)?$/i
const list = (folder) => (existsSync(folder) ? readdirSync(folder, { withFileTypes: true }) : [])

function* packages(modules) {
  for (const { name } of list(modules)) {
    if (name.startsWith('.')) {
      continue
    }
    const folder = join(modules, name)
    if (name.startsWith('@')) {
      yield* list(folder).map((each) => join(folder, each.name))
    } else {
      yield folder
    }
  }
}

const found = new Map()
const texts = new Map()
function add(kind, name, version, licence, folder) {
  const key = `${name} ${version}`
  if (found.has(key)) {
    return
  }
  const files = list(folder).filter((each) => each.isFile() && LICENCE.test(each.name))
  found.set(key, { kind, licence })
  for (const file of files) {
    const text = readFileSync(join(folder, file.name), 'utf8').replaceAll('\r\n', '\n').trim()
    if (text) {
      texts.set(text, [...(texts.get(text) ?? []), key])
    }
  }
}

for (const root of [code, join(code, 'mobile')]) {
  const store = join(root, 'node_modules/.pnpm')
  const folders = [...packages(join(root, 'node_modules'))]
  for (const { name } of list(store)) {
    folders.push(...packages(join(store, name, 'node_modules')))
  }
  for (const folder of folders) {
    const file = join(folder, 'package.json')
    if (!existsSync(file)) {
      continue
    }
    const { name, version, license, licenses } = JSON.parse(readFileSync(file, 'utf8'))
    if (!name || !version) {
      continue
    }
    const words = license ?? licenses ?? 'see its text'
    add('npm', name, version, typeof words === 'string' ? words : JSON.stringify(words), folder)
  }
}
for (const registry of list(join(cargo, 'registry/src'))) {
  for (const { name } of list(join(cargo, 'registry/src', registry.name))) {
    const folder = join(cargo, 'registry/src', registry.name, name)
    const licence = /^license = "(.*)"$/m.exec(
      readFileSync(join(folder, 'Cargo.toml'), 'utf8')
    )?.[1]
    const at = name.lastIndexOf('-', name.search(/-\d/) + 1)
    add('crate', name.slice(0, at), name.slice(at + 1), licence ?? 'see its text', folder)
  }
}
if (found.size < 500) {
  throw new Error(`only ${found.size} packages found; is this an installed checkout?`)
}

mkdirSync(out, { recursive: true })
const names = [...found].sort(([a], [b]) => a.localeCompare(b))
writeFileSync(
  join(out, 'THIRD-PARTY-NOTICES.txt'),
  `${[
    'Bloom is a changed copy of Orca (https://github.com/stablyai/orca); its licence is in ORCA-LICENSE.txt.',
    `Bloom and the tools that build it use these ${names.length} packages. Their texts follow the list.\n`,
    ...names.map(([key, { kind, licence }]) => `${key} (${kind}): ${licence}`),
    ...[...texts].map(
      ([text, keys]) => `\n${'='.repeat(80)}\n${keys.join(', ')}\n${'-'.repeat(80)}\n${text}`
    )
  ].join('\n')}\n`
)
const electron = join(code, 'node_modules/electron/dist')
copyFileSync(join(electron, 'LICENSE'), join(out, 'ELECTRON-LICENSE.txt'))
copyFileSync(join(electron, 'LICENSES.chromium.html'), join(out, 'CHROMIUM-LICENSES.html'))
copyFileSync(join(node, 'LICENSE'), join(out, 'NODE-LICENSE.txt'))
console.log(`${names.length} packages, ${texts.size} texts`)
