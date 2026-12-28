# Is the Blood sidebar faster than the React one?

**Mostly yes, with one clear exception.** On this server the Blood copy opens a warm start in 0.17 s against 0.81 s, uses under half the memory, and spends 3 to 20 times less time on its own logic and layout for scrolling, selecting, folding and status changes.

**The exception is the spinner.** While one thread is working, Blood redraws the whole window 112 times a second and used 2.5 processor cores here; React used 4% of one core. A graphics card takes over most of that, but not all: Blood's own code still used about 8% of a core against 0.1%. Fix this before anyone uses the Blood app all day.

**What you would notice is smaller than the ratios suggest.** Both keep up 60 steps a second while scrolling, and both answered every action within 60 ms. The clearest differences are start time, memory, and folding in long lists.

These numbers are about the sidebar only. They do not predict how fast all of Orca would be in Blood.

## Results

A is the real React component, production build, in Orca's own Electron 45.8.2. B is the Blood copy, release build. Values are medians with 1,000 threads unless stated; ranges are the middle half of the runs, or "median / 95th percentile / worst". Every size is in [speed-tables.md](speed-tables.md).

| Measured                                                  | A: React in Electron     | B: Blood                 | Better                           |
| --------------------------------------------------------- | ------------------------ | ------------------------ | -------------------------------- |
| Warm start to the complete picture                        | 809 ms (786-868)         | 174 ms (166-185)         | **B**, 4.6x                      |
| Cold start to the complete picture                        | 1178 ms (1121-1216)      | 969 ms (928-1066)        | **B**, 1.2x; single runs overlap |
| Memory after start                                        | 285 MB (284-286)         | 130 MB (130-130)         | **B**, 2.2x                      |
| Memory after use                                          | 469 MB (450-493)         | 134 MB (134-134)         | **B**, 3.5x                      |
| CPU, nothing moving                                       | 0.1% of a core           | 0.5% of a core           | **A**                            |
| CPU, one spinner running (100 threads)                    | 4.1% of a core (3.9-4.2) | 260% of a core (245-262) | **A**, 63x                       |
| Size on disk, with system libraries                       | 363 MB + 43 MB           | 2.8 MB + 18 MB           | **B**                            |
| **Time from input to first redraw, ms**                   |                          |                          |                                  |
| Hover                                                     | 7.6 / 9.6 / 15.3         | 5.8 / 7.9 / 13.0         | B by 2 ms                        |
| Select a thread                                           | 10.8 / 17.0 / 22.3       | 6.6 / 11.5 / 17.0        | **B**                            |
| Fold a project                                            | 33.4 / 43.1 / 45.7       | 6.7 / 10.7 / 17.9        | **B**, 5x                        |
| One status changes                                        | 8.5 / 12.4 / 16.9        | 6.2 / 8.8 / 12.7         | B by 2 ms                        |
| Wheel click                                               | 8.0 / 9.6 / 19.6         | 7.2 / 13.7 / 19.0        | no clear difference              |
| Time between redraws, steady scrolling                    | 16.6 / 18.8 / 23.6       | 16.0 / 18.0 / 29.1       | no clear difference              |
| **Logic and layout: the program's own thread, ms of CPU** |                          |                          |                                  |
| Scrolling, per step                                       | 10.2 / 14.9 / 19.7       | 2.0 / 3.3 / 7.1          | **B**, 5x                        |
| Hover, whole action                                       | 12.6 / 14.6 / 16.5       | 1.4 / 1.7 / 2.3          | **B**, 9x, but see below         |
| Select                                                    | 8.7 / 15.7 / 62.7        | 1.8 / 2.2 / 5.2          | **B**, 5x                        |
| Fold                                                      | 41.9 / 57.2 / 69.8       | 2.0 / 2.9 / 3.6          | **B**, 21x                       |
| Status change                                             | 6.6 / 8.8 / 34.6         | 1.8 / 2.1 / 4.9          | **B**, 4x                        |
| **All CPU, with software drawing, ms**                    |                          |                          |                                  |
| Scrolling, per step                                       | 16.4 / 24.1 / 69.4       | 27.5 / 54.2 / 68.2       | **A**                            |
| Hover, whole action                                       | 32.3 / 38.4 / 41.1       | 24.1 / 28.5 / 30.6       | B                                |
| Select                                                    | 16.4 / 30.3 / 173        | 25.4 / 30.8 / 43.5       | **A**                            |
| Fold                                                      | 69.8 / 158 / 222         | 25.8 / 49.2 / 60.1       | B                                |
| Status change                                             | 12.4 / 24.1 / 137        | 23.9 / 28.5 / 34.3       | **A**                            |

### How it grows with the number of threads

| Own thread, median ms       | 10         | 100        | 1,000      | 5,000      |
| --------------------------- | ---------- | ---------- | ---------- | ---------- |
| Select, A / B               | 8.3 / 1.6  | 9.0 / 1.7  | 8.7 / 1.8  | 14.3 / 2.5 |
| Fold, A / B                 | 17.2 / 1.5 | 35.8 / 1.8 | 41.9 / 2.0 | 46.9 / 2.8 |
| Status change, A / B        | 4.9 / 1.5  | 5.4 / 1.7  | 6.6 / 1.8  | 11.5 / 2.5 |
| Warm start, complete, A / B | 773 / 169  | 813 / 170  | 809 / 174  | 832 / 171  |

Both sides draw only the rows in view, plus a margin, so 5,000 threads cost little more than 100 on either side. The Blood copy needed no fixes for large lists, so there is no before and after.

### The engine and the sidebar, separately

|                      | Empty page in Electron | A       | B      |
| -------------------- | ---------------------- | ------- | ------ |
| Warm start, complete | 165 ms (155-174)       | 813 ms  | 170 ms |
| Cold start, complete | 460 ms (452-487)       | 1144 ms | 989 ms |
| Memory after start   | 197 MB (195-197)       | 283 MB  | 129 MB |
| CPU, nothing moving  | 0.1%                   | 0.1%    | 0.5%   |

(A and B with 100 threads.)

- **Blood does not start faster than Electron itself.** Warm, an empty page and the Blood sidebar take the same time. The other 650 ms is loading and running A's script.
- **That script is 7.6 MB, because the component imports Orca's shared app store.** Orca needs most of it anyway. A sidebar written alone in React would start faster than A does here.
- **In Orca the engine is paid for once.** The sidebar itself adds about 86 MB after start and roughly 250 MB after use, not the full 285 to 469 MB. Part of that growth is garbage the browser had not cleaned up yet; I did not force a clean-up.

## What carries over to a normal computer

**Should carry over in direction, not in exact milliseconds**

- Logic and layout time. It runs on the processor on every machine.
- Memory of A's script and page, and size on disk.
- The gap in warm start.
- Blood waking 60 times a second with nothing to do, which gives the 0.5%.
- Blood redrawing everything for the spinner, about 120 times a second. The graphics card would do the drawing, but it would be kept awake, which matters for battery.

**Does not carry over**

- "All CPU" and the 260%. About nine tenths of Blood's CPU time here is a graphics card being imitated in software. React's software drawing repaints only the part that changed; Blood always repaints the window.
- Blood's cold start time. It includes loading a 160 MB software graphics driver from disk, that a normal computer does not use.
- Blood's 130 MB. About 62 MB of it is that driver. A real driver takes memory too, so I cannot say what remains.
- Input to first redraw. A real screen adds its own waiting time to both.

## What A does that B does not

This favours B in every row above.

- A fades hover and turns the folding arrow over about 160 ms, so one hover is about 11 redraws. B switches at once. **Per redraw, hover costs about the same:** 1.2 ms in A, 1.4 ms in B.
- A glides after a wheel click, about 20 redraws over 0.3 s. B jumps.
- A has menus on every row, hover cards, tooltips, project dialogs, keyboard steps between threads, working search and filters, translations and light mode.
- A tracks projects on several computers, project groups, pull request state and the workspace you are in.
- Neither has a live backend here. In Orca, A also works out its threads from agent status first; that step is left out on both sides.

A's spinner is deliberately cheap: it moves in 12 steps a second. B's turns smoothly. Giving B the same 12 steps would close most of that gap, if Blood can redraw at that pace; I did not try it.

## Method

- Each program ran as a real window, 280 x 560 at 2x, dark, on a private virtual display. A small [driver](tools/speed/driver.c) started it, sent mouse, wheel and key events, and timed when the screen changed. Neither program was asked for its own timings.
- **Same data:** 10, 100, 1,000 or 5,000 made-up threads in 2, 5, 20 or 50 projects, from the same formula. I compared pictures of both in the same state. Start and idle use the list as it opens; actions use it with every "Show more" opened.
- **Start:** 20 runs for each size, cold and warm. "Complete" is the last change of the picture. For cold starts both programs' files left the disk cache, all but 2 MB of 1.2 GB, and both programs' own caches were deleted. System libraries other programs use stay loaded.
- **Actions:** 5 fresh starts for each size, 30 times each, so 150 samples (75 for fold; unfolding is in the full tables). Steady scrolling is 1,500 steps.
- **Scrolling:** one wheel click moves A 120 points and B 24, so B got five clicks for each of A's.
- **CPU** is the kernel's count for every thread of every process. "Own thread" is the page's main thread in A and the main thread in B. In B that includes handing the drawing to the graphics library.
- **Memory** is PSS over the whole process tree, so shared memory counts once.
- A and B took turns. Before each run the rest of the machine used at most 0.5 core, usually 0.1.
- No tuning on either side. Electron runs with the settings Orca itself uses on a machine without a graphics card.

Server: 8 virtual cores of an AMD EPYC 9645, Debian 13, no graphics card, 28 December 2026.

## Limits

- One machine, one window size, dark mode, compact rows. Not tested on a Mac, on Windows or with a graphics card.
- With 10 threads the list does not scroll, so scrolling starts at 100.
- Electron ran without its sandbox.
- Size on disk for A includes every script Orca's build splits off, 88 MB, though the sidebar loads only about 9 MB at start. B's leaves out the 160 MB software driver.
- Memory of the empty page was steady in the real runs (195 to 197 MB), and a separate check gave 187 to 190 MB. One later trial, while other work ran on the server, read 126 MB; I do not know why, and it is not in the results.
- The status test switches between "failed" and "unread", which does not move the row or start a spinner.

## Run it again

```sh
. ~/.cache/orca-blood/env.sh                      # from tools/setup-linux.sh, see FEASIBILITY.md
blood/tools/speed/setup.sh ~/.cache/orca-speed    # no root, 1 GB
node blood/tools/speed/run.mjs ~/.cache/orca-speed ~/.cache/orca-speed/raw.jsonl    # about an hour; leave the machine alone
node blood/tools/speed/report.mjs ~/.cache/orca-speed/raw.jsonl
```

### On an Apple Silicon Mac

**First run on 28 December 2026** on an M5 Pro with macOS 27: `start`, `idle`, `check` and `actions` work; `gpu` has not run there yet. It needs macOS 15 or newer.

- Both sides open in the same kind of window, with macOS's opening animation off. A plain black window hides what is behind them.
- "99%" and "complete" leave out the window's three buttons and macOS's faint tint of an active window.
- Input is sent only while the test window is in front and uncovered; otherwise the test stops.
- `check` tries each kind of input once. `gpu`, on its own, samples the graphics card without watching the screen.

```sh
xcode-select --install                                  # once; also needs node and pnpm
pnpm install
blood/tools/speed/setup-mac.sh ~/.cache/orca-speed      # Electron, Blood, both programs and the driver; no sudo
node blood/tools/speed/run.mjs ~/.cache/orca-speed ~/.cache/orca-speed/raw-mac.jsonl
node blood/tools/speed/report.mjs ~/.cache/orca-speed/raw-mac.jsonl
```

- It uses the real screen, mouse and keyboard for about an hour. Plug the Mac in, turn off notifications and touch nothing.
- The first run asks for two permissions for your terminal: screen recording and accessibility. Restart the terminal after allowing them.
- **Try it briefly first:** put `start` or `idle` after the output file to run one part.
- Cold starts are skipped, because emptying the disk cache needs an administrator. To include them, run `sudo -v` first and put `ORCA_SPEED_PURGE=1` before `node`. If the password expires halfway, the test stops.

The Mac numbers mean slightly different things, so compare A with B on the Mac, not the Mac with this server:

|          | Server                               | Mac                                                                  |
| -------- | ------------------------------------ | -------------------------------------------------------------------- |
| Memory   | PSS                                  | Activity Monitor's "Memory", including the program's graphics memory |
| A redraw | any redraw, even of the same picture | only a changed picture                                               |
| Wheel    | clicks; A glides, B jumps            | 120 points for both; A still glides, B jumps                         |
| CPU      | everything, drawing included         | without work the graphics card or macOS's own window drawing does    |

The last row matters for the spinner: a low CPU number does not show what the graphics card is doing. Look at Activity Monitor's GPU History while it spins.

Raw numbers: [speed-raw.jsonl](speed-raw.jsonl), one line per measurement.

## Later: the spinner and idle problem is fixed

The results above are unchanged and describe the first version. Blood could do both things that were asked: the spinner now moves in 12 steps a second, and the app sleeps when nothing changes.

| B only, median (middle half)                            | Before                      | After              |
| ------------------------------------------------------- | --------------------------- | ------------------ |
| Nothing moving, 100 threads                             | 0.50% of a core (0.50-0.56) | **0.004%**         |
| Nothing moving, 5,000 threads                           | 0.54% (0.53-0.59)           | **0.004%**         |
| One spinner, its own thread, 100 threads                | 7.8% (7.8-8.2)              | **1.1%** (1.1-1.1) |
| One spinner, its own thread, 5,000 threads              | 7.9% (7.6-8.0)              | **1.2%** (1.2-1.2) |
| One spinner, all CPU with software drawing, 100 threads | 248% (245-256)              | **28%** (27-28)    |
| Redraws a second with one spinner                       | 112                         | 12                 |

- **Idle is now lower than A's 0.1%.** With a spinner B's own thread still uses about ten times A's 0.1%, and with software drawing all of B uses about seven times A's 4%.
- **What Blood cannot do is redraw only the spinner.** Every step repaints the whole window; I found no way in Blood 0.0.25 to repaint a part. That is the rest of the difference.
- **Cause:** Blood's ready-made loop wakes every 16 ms, and it counts a turning spinner as motion that needs 120 ticks a second. The app now has its own loop, [`sidebar/pace.blood`](sidebar/pace.blood). Scrolling still gets every frame.
- **The live app uses the same loop.** With one spinner and a blinking cursor it redrew 14 times a second and its own thread used 1.2 to 1.4% of a core (two single measurements of 5 s).

Same server and method as the idle test above, 4 or 5 runs each of 5 s; my time limit cut off the last run of two rows. "Before" is commit `b4f42027c9`, built again the same day. A was not measured again. Start and actions were not measured again either. Raw numbers: [speed-idle-raw.jsonl](speed-idle-raw.jsonl).

```sh
ORCA_SPEED_SIDES=B node blood/tools/speed/run.mjs ~/.cache/orca-speed idle.jsonl idle
```
