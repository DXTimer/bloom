// Orca Blood's entry: checks that every folder is its own, then loads the Orca built next to it.
const { app, dialog } = require('electron')
const { mkdirSync, readFileSync } = require('node:fs')
const { homedir } = require('node:os')
const { join } = require('node:path')
const { pathToFileURL } = require('node:url')

const root = process.env.ORCA_BLOOD_COPY
if (!root || homedir() !== join(root, 'home')) {
  dialog.showErrorBox(
    'Orca Blood cannot start',
    'It has to be opened as the app, so that it uses its own folders.'
  )
  app.exit(70)
} else {
  const code = readFileSync(join(root, 'code.txt'), 'utf8').trim()
  const home = homedir()
  const own = {
    home,
    appData: join(home, 'Library/Application Support'),
    userData: join(root, 'data'),
    sessionData: join(root, 'data'),
    logs: join(root, 'data/logs'),
    crashDumps: join(root, 'data/crashes'),
    temp: join(root, 'tmp'),
    desktop: join(home, 'Desktop'),
    documents: join(home, 'Documents'),
    downloads: join(home, 'Downloads')
  }
  for (const [name, path] of Object.entries(own)) {
    mkdirSync(path, { recursive: true })
    app.setPath(name, path)
  }
  app.setName(require('./package.json').productName)
  app.setName = () => {}
  if (app.dock) {
    // Orca would put its development icon over this copy's own.
    app.dock.setIcon = () => {}
  }
  app.setVersion(JSON.parse(readFileSync(join(code, 'package.json'), 'utf8')).version)
  app.setAppPath(code)
  process.chdir(home)
  import(pathToFileURL(join(code, 'out/main/index.js')).href).catch((error) => {
    dialog.showErrorBox('Orca Blood cannot start', String(error?.stack ?? error))
    app.exit(70)
  })
}
