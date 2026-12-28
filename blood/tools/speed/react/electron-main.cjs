// Opens one page in a bare window at the test's size. Args: PAGE.html QUERY
const { app, BrowserWindow } = require('electron')
const [page, query] = process.argv.slice(-2)
// What Orca does on a machine without a graphics card (ensure-virtual-display.ts).
if (process.platform === 'linux') {
  app.disableHardwareAcceleration()
  app.commandLine.appendSwitch('disable-gpu')
}
app.whenReady().then(() => {
  const window = new BrowserWindow({
    // On a Mac it opens in the middle, as Blood's window does.
    ...(process.platform === 'linux' ? { x: 0, y: 0 } : {}),
    width: 280,
    height: 560,
    frame: false,
    backgroundColor: '#171717',
    webPreferences: { sandbox: true, contextIsolation: true }
  })
  void window.loadFile(page, { search: query })
})
app.on('window-all-closed', () => app.quit())
