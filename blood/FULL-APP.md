# The Blood sidebar in the full Orca app

**Yes, it can.** Orca runs with the Blood sidebar in place of the React one, inside its one window. This is still the short version; the route comparison, the full table of functions, the speed measurement and the owner's decisions follow.

## Two shapes, one route

- **Floating (the default)**: a rounded panel that lies loose in the window, 8 px from the edges and the content.
- **Attached**: the same sidebar against the edge of the window, where the React one is.

Both are the same Blood code as WebAssembly, drawn on a canvas in Orca's page. Orca's own code works out the rows, so the list and its order are Orca's. Settings > Appearance > Window look switches between them and Studio; Settings > Experimental switches back to React.

**The native figures in [SPEED.md](SPEED.md) do not hold for this route.** Electron's start and memory are already paid, and Chromium draws.

| Picture                                                                                   | What runs                                                       |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| [floating.png](pictures/floating.png)                                                     | Floating, with threads and bots                                 |
| [floating-bots-folded.png](pictures/floating-bots-folded.png)                             | The bots folded to their pictures                               |
| [floating-no-bots.png](pictures/floating-no-bots.png)                                     | No bots yet                                                     |
| [floating-hidden.png](pictures/floating-hidden.png)                                       | Hidden: no gap stays                                            |
| [floating-wide.png](pictures/floating-wide.png)                                           | Made wider by its edge                                          |
| [floating-setting.png](pictures/floating-setting.png)                                     | The setting                                                     |
| [attached.png](pictures/attached.png)                                                     | Attached                                                        |
| [beside-react.png](pictures/beside-react.png), [folded](pictures/beside-react-folded.png) | Blood left, React right: same threads, bots, width and settings |
| [private-copy-open.png](pictures/private-copy-open.png)                                   | The private copy, laid out as on the Mac                        |

All are screenshots of the running app on Linux. The threads and bots are test content, and their agents are stand-ins.

**Beside React at double size**, text and icons are within one or two device pixels, and the letter spacing is even. The chats under each bot and the search button for bots came later and are not in these pictures.

## How the bots work

Blood draws the bots from data, and no hidden copy of Orca's rows stays in the page. What a row says comes from the same hooks and functions Orca's own rows use, and a click calls the same function. Folders, pins and the order are Orca's and stored where Orca stores them.

React still does this for the bots:

- **Always**: for each listed bot, and each chat and workspace line that is not folded away, a component without anything in the page runs Orca's hooks and passes on what changed. So a new message still costs React work, about as much as in Orca's own sidebar. Orca does this only for rows in or near view; here it is done for all, so with very many bots there are more reads of their SOUL.md at the start and when the window gets the focus.
- **Once for each picture**: agent and mascot icons are drawn by Orca's components outside the page, then kept as an image.
- **One of Orca's own rows** while a bot has its hover card, its menu or its name being changed. It is made when the pointer has rested on the row for 80 ms, and goes half a second after the card, or four seconds after a menu or a new name.
- **Orca's own list of bots during a drag**, from the fourth pixel of movement until the drop, Escape, or a lost window or pointer. It lies over Blood's list, so where a bot may land, the marks and the scrolling at the edge are Orca's.
- **The search field with its results, and the dialogs**, laid over the room Blood leaves for them.

One thing is not taken over: in Orca, the chats under a bot stay as they are while the pointer or the focus is in the list; here a chat that becomes an older one may make way then. A menu that is open on it stays.

## What still happens twice

Between two frames of the page Blood runs as often as needed, but the canvas is painted once, and only what changed goes to Blood. This stays double for now:

- **A button over each row in view**: a canvas has nothing for a screen reader or the Tab key. While the list scrolls they follow ten times a second, and at every frame while one of them has the focus.
- **An unseen box under the pointer**: Orca's hover card needs an element to open from. There is one for the thread under the pointer, and the one before it; for a bot it is the row named above.
- **The list of threads**: Studio's "Recent sessions" filters the same threads again for its four rows, about 0.1 ms per click.

## What was proved, and how

All in the running app, built from this branch, on a private screen of a Linux server without a graphics card.

- `tools/app/prove-floating.mjs`, 22 steps, all pass: the panel's place, compact rows, bots (open, menu, rename, plus, folded faces), resizing with the status bar following, hiding and Control-B, the setting, Attached, a saved "own window" that now floats, a chosen two-line view that stays, and no empty strip when the Bots section is off.
- `tools/app/prove.mjs`, for the threads, menus, Search, New and Done in Attached: all pass.
- `tools/app/try-copy.mjs`: the private copy in a made-up home folder, with every file change traced. No file in that home changed. Built again over a used copy with the old window chosen, it floats, has compact rows, and keeps its workspaces and settings. The only writes elsewhere went to the copy's own folder in `/tmp`, used because the test's path is very long.

**Not tried on a Mac yet:** the place of the three window buttons in the panel, dragging the window by it, full screen, and speed. The build script changed (one step fewer) and has not run on a Mac in this form.

## React and Blood in one build

Both sidebars are in every build, so they can be compared with the same app and threads. `tools/app/spinner.mjs` does that on Linux. One run of 10 seconds each, all of the app's processes together:

|                 | One spinner     | Nothing moving | Memory, nothing moving |
| --------------- | --------------- | -------------- | ---------------------- |
| React           | 22.1% of a core | 6.0%           | 758 MB                 |
| Blood, Floating | 24.0%           | 5.8%           | 781 MB                 |
| Blood, Attached | 22.4%           | 11.8%          | 784 MB                 |

**No gain shows here.** With one run each, the differences are no larger than the noise: Floating and Attached are the same drawing, yet differ by 6 points at rest. Blood drew 11.8 times a second with a spinner and at most 0.1 times without.

On a MacBook with an M5 Pro, in a window of 1800 by 1043 points that was never shown, three samples of 20 seconds each, all processes together: a ring that repaints the sidebar 12 times a second, as it was before, 7 to 12% of a core; the ring on its own layer, as it is now, about 6%; a ring that stands still 0.4%. What is left is Chromium putting out 12 frames a second for the window, and Orca's own rings do the same. A turning animation by timer was not cheaper.

## Can Rune do this too?

**Yes, according to its own source; I did not run it.** Looked at in Rune `51fd90cb4d`, the version used in the Rune trial:

- **It draws in a page.** `WEB.md`: the web target renders on a canvas with WebGPU, and falls back to its own painter on the processor without it.
- **It is made to sit inside React.** `examples/web-react-island` puts several Rune panels in an existing React page: `mount_rune_island(element, name, json)`, then `update(json)`, events back, and `unmount()`. That is the shape of what Blood does here.
- **Its makers call it experimental.** It runs on the page's main thread, like Blood.
- **It is larger.** Their full gallery is 25.5 MB, or 7.1 MB compressed. A sidebar needs less, but I did not measure how much. Blood's file is 0.9 MB, or 0.27 MB compressed.

**What could be reused:** the rows as JSON, the numbers for clicks, the bots' data, the menus, the settings, the floating panel in CSS, and the Mac copy's scripts. **What would be new:** the glue between the page and Rune, and a web build of the trial's sidebar without its live part, which uses a socket and threads that a page does not have. A Rune copy needs its own name, app ID and folders beside this one.

## Left of the separate window

No longer offered, built or started. The code that stays, because it costs nothing and nothing calls it: `BloodWindowSlot` and `BloodWindowHost.tsx` with its texts, `src/main/blood-sidebar`, its messages to and from the page, the `bloodSidebarInWindow` field, `blood/detached`, and `tools/app/prove-window.mjs`, which only works once the slot is put back.

The Mac copy, with its steps, limits and what it touches: [mac/README.md](mac/README.md).
