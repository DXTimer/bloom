# The Blood sidebar in the full Orca app

**Yes, it can.** Orca runs with the Blood sidebar in place of the React one, in two layouts. A first, rough private copy for a Mac is ready to build, but nothing here has run on a Mac yet. This is the short version, written with that first copy; the route comparison, the full table of functions, the speed measurement and the owner's decisions follow.

## The two layouts

- **Own window (the default)**: Orca starts the native Blood program as a second window beside its own and feeds it over a private socket.
- **In the Orca window**: the same sidebar code as WebAssembly, drawn on a canvas where the React sidebar was. The native speed figures in [SPEED.md](SPEED.md) do not apply to this one: Electron's own start and memory are already paid, and Chromium draws.

Both show the rows Orca's own code works out, so the list and its order are Orca's. Settings > Appearance > Sidebar window switches between them. Settings > Experimental switches back to React.

## What happens to the window

| When                        | The sidebar                                                                                     |
| --------------------------- | ----------------------------------------------------------------------------------------------- |
| First start                 | opens left of the Orca window, which makes room; later its last place and size are used         |
| It is closed                | Orca says so and offers "Show again"; the sidebar button and Command-B do the same              |
| Orca quits                  | closes too                                                                                      |
| It crashes                  | starts again; after a second crash within a minute it appears inside Orca, with "Open it again" |
| Orca is full screen         | moves inside Orca, and back out afterwards                                                      |
| Orca is minimised or hidden | hides and comes back with it                                                                    |
| The bell is pressed         | makes way for Orca's activity list, until that is turned off                                    |

## What was proved, and how (measured)

All in the running app, built from this branch, on a private screen of a Linux server without a graphics card. The threads travel Orca's normal path; the agents in them are stand-ins.

- `tools/app/prove-window.mjs`, 31 steps with a real pointer and a window manager, all pass: opening, clicking, status changes, the row menu, folding, Search, New, Settings, and every row of the table above except the bell, which was tried separately. The app stayed usable after a thread was opened. The hang seen earlier came only from hidden windows, with React too.
- `tools/app/prove.mjs`, 13 steps for the sidebar inside Orca, all pass.
- `tools/app/spinner.mjs`, 10 seconds each: with one spinner 12 redraws a second in its own window and 11.8 inside Orca; with nothing moving 0 in both. Its own process used 13.0% of a core with the spinner and 0.1% at rest; without a graphics card the processor does all the drawing, so this says little about a Mac.
- `tools/app/try-copy.mjs`: the private copy in a made-up home folder, with pretend `claude` and `codex` programs, every file change traced. Orca's agent hooks went into the copy's own home, and no file in the made-up home changed. The only writes elsewhere were in the copy's own folder in `/tmp`, used because the test's path is very long.
- `mac/build.sh` ran to the end twice from a clean checkout of the bundle, with stand-ins for the Mac's own tools and the real Electron app for Mac to work on. `mac/undo.sh` removed exactly what the copy made.

Pictures: `pictures/window-*.png` (own window), `pictures/full-app-*.png` (inside Orca), `pictures/private-copy-*.png`.

## Not tried, because there is no Mac here

The Mac's Blood build and the small piece that brings windows forward (`detached/front_mac.m` has never been compiled); signing; the window buttons over the sidebar's top edge; whether both windows come forward together; full screen in its own Space; notifications; signing in to the agents inside the copy; and speed.

The Mac copy itself, with its steps, limits and what it touches: [mac/README.md](mac/README.md).
