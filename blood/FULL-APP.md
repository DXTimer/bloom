# The Blood sidebar in the full Orca app

**Yes, it can.** Orca runs with the Blood sidebar in place of the React one, in two layouts. A first private copy ran on a MacBook; this second one has only run on Linux so far. This is still the short version; the route comparison, the full table of functions, the speed measurement and the owner's decisions follow.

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

- `tools/app/prove-window.mjs`, 40 steps with a real pointer and a window manager, all pass: opening, clicking, status changes, the row, project, group and filter menus, folding, Search, New, Settings, and every row of the table above except the bell, which was tried separately. The app stayed usable after a thread was opened. The hang seen earlier came only from hidden windows, with React too.
- `tools/app/prove.mjs`, 14 steps for the sidebar inside Orca, all pass.
- `tools/app/spinner.mjs`, 10 seconds each: with one spinner 12 redraws a second in its own window and 11.8 inside Orca; with nothing moving 0 in both. Its own process used 13.0% of a core with the spinner and 0.1% at rest; without a graphics card the processor does all the drawing, so this says little about a Mac.
- `tools/app/try-copy.mjs`: the private copy in a made-up home folder, with pretend `claude` and `codex` programs, every file change traced. Orca's agent hooks went into the copy's own home, and no file in the made-up home changed. `claude` there is the script from the Mac this is for, and it starts in the copy. Building again over the used copy kept its workspaces and a changed setting. The only writes elsewhere were in the copy's own folder in `/tmp`, used because the test's path is very long.
- `mac/build.sh` ran to the end twice from a clean checkout of the bundle, with stand-ins for the Mac's own tools and the real Electron app for Mac to work on. `mac/undo.sh` removed exactly what the copy made.

Pictures: `pictures/window-*.png` (own window), `pictures/full-app-*.png` (inside Orca), `pictures/private-copy-*.png`.

## On the MacBook

The first version (`bdd64e9858`) was built and run there by someone else: both windows, thread states, opening by click, status within 2 seconds and folding work, and the installed Orca was unchanged. Its text was too thin; that is fixed here but not seen on the Mac yet.

## Not tried on a Mac yet

Search, New, the menus, scrolling, closing the sidebar and getting it back, quitting, and going to Attached and back; the window buttons over the sidebar's top edge; whether both windows come forward together; full screen in its own Space; notifications; signing in to the agents inside the copy; and speed.

The Mac copy itself, with its steps, limits and what it touches: [mac/README.md](mac/README.md).
