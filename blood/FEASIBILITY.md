# Can Orca be rebuilt in Blood?

**Not all of it, not today.** Blood 0.0.25 has no embedded browser, no rich text editor and no SSH, and its makers say not to use its encryption in production. Those are parts of Orca, not extras.

**The visible part can be done.** The unified sidebar now runs in Blood and looks almost the same as the original. A Blood program also drove a real Orca server built from this branch, so a Blood front end on Orca's existing TypeScript backend is possible. Live updates were the one gap; they work now (see "Live threads and terminal").

**Recommendation: a gradual move, as a separate small Blood app next to Orca.** Keep the TypeScript app as the product. Do not start a full rewrite.

Checked on 28 December 2026 with Blood 0.0.25 on Debian 13 x86-64 without a screen. Orca is 1.4.214, unified-sidebar branch, commit `ca29e57d6`.

## What was built and checked (measured)

| Check                                                    | Result                                                        |
| -------------------------------------------------------- | ------------------------------------------------------------- |
| `blood check`                                            | `ok: check`                                                   |
| `blood lint`                                             | `ok: 0 lint findings`                                         |
| `blood test`                                             | `executed=9 passed=9 failed=0`                                |
| Do the tests catch mistakes?                             | Yes. Three deliberate breakages gave 1, 3 and 4 failures      |
| Rebuild from an empty folder with `tools/setup-linux.sh` | Works; the compact picture is byte-identical                  |
| First build of the sidebar                               | 32 s; the program is 2.7 MB, plus the shared graphics library |

The prototype has search, bots (open and folded), project headings that stay pinned, compact and detailed rows, hover, selection, the unread dot, the spinner, "Show more", Done, archiving with the check mark, folding and scrolling. It uses the same example data as the original component. Search, New, filters and the project buttons are drawn but do nothing.

### Pictures: original left, Blood right

Both sides are real renders at the same size, 2x. The left side is the React component in Chromium. The right side is the Blood program drawing through Vulkan in software.

| State                       | Picture                                                       | Pixels that differ clearly (more than 32 of 255) |
| --------------------------- | ------------------------------------------------------------- | ------------------------------------------------ |
| Compact                     | [compact-dark.png](pictures/compact-dark.png)                 | 4.92%                                            |
| Row hovered                 | [compact-dark-hover.png](pictures/compact-dark-hover.png)     | 4.88%                                            |
| Bots open                   | [bots-dark.png](pictures/bots-dark.png)                       | 4.41%                                            |
| Threads folded              | [folded-dark.png](pictures/folded-dark.png)                   | 0.46%                                            |
| Projects folded             | [projects-folded-dark.png](pictures/projects-folded-dark.png) | 1.65%                                            |
| Scrolled 100 px, all opened | [scrolled-dark.png](pictures/scrolled-dark.png)               | 6.42%                                            |
| Detailed, one selected      | [detailed-dark.png](pictures/detailed-dark.png)               | 4.67%                                            |

The tests compare seven compact rows, the search box and one detailed card with the boxes Chromium measured, and they match exactly. In the pictures, text and icons sit up to about 1 px away. What still differs:

- **Letter spacing.** Orca adds 0.16 px between letters. Blood applies letter spacing only on Android, so text is slightly narrower and long titles are cut a little later.
- **Line height.** The 20 px line height had no effect in the Linux render, so two-line titles sit closer together.
- **Thin lines.** Icon strokes look slightly heavier.
- **Scrollbar.** Blood draws it; the headless browser hides it in the original picture.

Not checked: light mode, macOS and Windows. Clicks, hover and scrolling were first tested by sending events through Blood's own input handling. The later speed test also ran it as a real window on a virtual display with mouse and keyboard events; see [SPEED.md](SPEED.md).

Each group of values names its source in [`sidebar/theme.blood`](sidebar/theme.blood) and [`sidebar/sidebar.blood`](sidebar/sidebar.blood).

## Risk test: can Blood use the existing Orca backend?

I built Orca's server (`orcad`) from this branch and ran it with its own home, data folder and port. The running Orca was not touched.

| Question                                  | Result                                                                                                                                                                                                      |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Can Blood talk to it as the CLI does?     | **Yes.** [`probe/runtime.blood`](probe/runtime.blood) read the status and workspaces, opened a terminal, typed a command, read `from-blood-42` back and closed the terminal. Three of three runs passed.    |
| How fast?                                 | 509 ms from sending to reading. The server itself waits a fixed 500 ms before pressing Enter.                                                                                                               |
| Does live output work on that connection? | **Not at the time of this test.** The server answered `Method terminal.subscribe requires a streaming transport`. It does now; see the next section.                                                        |
| Can Blood show a real terminal?           | **Yes.** [terminal-pty.png](pictures/terminal-pty.png) is Blood's own terminal app running a shell script in a real PTY. `vi` also opened. Chinese characters are boxes because no such font was installed. |

Before, live output existed only over Orca's WebSocket, which adds device pairing and its own encryption. Rebuilding that in Blood would rest on encryption its makers call unaudited, so the private local socket now streams a few more methods instead.

The server's interface is broad: its catalogue lists 1,395 methods. The Electron window uses 1,165 separate internal messages. I did not check how many of those have an equivalent.

## Live threads and terminal

After the risk test, Orca's private socket learned to stream (commit `ccdfaf5965`, described in [LOCAL-STREAMING.md](LOCAL-STREAMING.md)). The app now has a live mode next to the sample mode: `sidebar --live DATA_DIR`. The window title says "sample data" in sample mode.

|                | Live                                                                                                                            | Not live                                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| **Threads**    | Projects, names, agents, status, order and time come from the server. New, changed and closed threads appear by themselves      | A thread's agent that has quit leaves the list; the original can keep it                                   |
| **Unread dot** | Set when a thread finishes while another is open                                                                                | Only this app knows it. It does not read or change Orca's own unread marks                                 |
| **Terminal**   | One at a time: output, typing and resizing. Click a thread to switch. Pasting, selecting and scrolling are built but not tested | Chats show a note instead; there is no chat view                                                           |
| **Buttons**    | Folding, "Show more", compact rows                                                                                              | Search, New, filter, bell and project buttons do nothing. Bots, Done and archiving are hidden in live mode |
| **Connection** | Connects again by itself after a server restart; the terminal went on                                                           | Only a server on the same computer. Windows is not supported: there the server uses a named pipe           |

Proof, against a test server built from this branch. The first five pictures come from one run of [`tools/live/prove.mjs`](tools/live/prove.mjs): the app took them of itself without a window, and the changes came from outside the app. The last two are a real window on a virtual display, with real mouse and key events.

| Picture                                                     | What it shows                                                               |
| ----------------------------------------------------------- | --------------------------------------------------------------------------- |
| [live-before.png](pictures/live-before.png)                 | Five threads and the terminal of "Update the guide"                         |
| [live-after.png](pictures/live-after.png)                   | After another client changed two threads, opened a third and printed a line |
| [live-typed.png](pictures/live-typed.png)                   | A command typed in Blood, with the shell's answer; the terminal is 28 by 89 |
| [live-resized.png](pictures/live-resized.png)               | A smaller window; the shell now reports 20 by 50                            |
| [live-closed.png](pictures/live-closed.png)                 | The new thread was closed from outside                                      |
| [live-window-typed.png](pictures/live-window-typed.png)     | Real window: a thread clicked and a command typed                           |
| [live-window-resized.png](pictures/live-window-resized.png) | Real window made smaller; the shell reports 23 by 40                        |

**The threads are test content.** Their agents are a small script, [`agent.sh`](tools/live/agent.sh), that reports a state the way real agents do; no model ran. The server, the terminals and every status on its way to the app are real.

What Blood made hard:

- **The terminal package asks for a lot.** It needs rights to start processes, use the network and call C code, for an HTTP client and a PTY this app never uses. Those rights had to be granted in `package.blood`.
- **The ready-made window loop does not fit.** It cannot wait for sockets and a terminal together, and it wakes all the time. The app has its own loop, in [`live/run.blood`](live/run.blood) and [`sidebar/pace.blood`](sidebar/pace.blood).
- **A socket cannot be kept in app state** as Blood's own safe type, only as a plain number that the code has to close itself.
- **A snapshot of a terminal can contain old questions to the terminal.** Blood answers them, which would type into the shell, so those answers are dropped.

Checks: `blood check` and `blood lint` clean, `blood test` 19 of 19. Three deliberate mistakes in the live code made 1, 1 and 2 tests fail. **Not checked:** macOS, Windows, a graphics card, real agents, and typing in languages that need an input method.

## Part by part

Lines are hand-written code without blanks, comments, tests, fixtures and generated files. The whole repository has **4,921,018**. The rows below cover about 3.4 million; the rest is mostly shared code and app state. Verdicts are my judgement from Blood's source and documentation, except where the table above says it was tested.

- **Portable now:** Blood has the needed building blocks. It is still a full rewrite of those lines.
- **Needs a piece:** something named is missing.
- **Not feasible now:** no realistic route inside Blood today.

| Part                                                      |                              Lines | Depends on                         | Verdict                                                                                                                                |
| --------------------------------------------------------- | ---------------------------------: | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Sidebar                                                   |                            105,731 | React, Tailwind                    | **Portable now** (tested). Letter spacing missing on desktop                                                                           |
| App shell: tabs, right side, status bar, basic controls   |                            172,980 | React, Electron windows            | **Portable now** on Mac. Linux needs a screen reader bridge, Wayland text input for Asian languages, and file dialogs                  |
| Terminal                                                  | 93,040, plus 35,848 vendored xterm | xterm.js                           | **Portable now** (tested separately). Orca's own additions must be redone                                                              |
| Native agent chat                                         |                            507,314 | Claude SDK, Codex, ACP             | **Needs a piece:** the Claude SDK is TypeScript only; keep it in the backend. The view is portable                                     |
| Code editor and diff                                      |                             61,580 | Monaco                             | **Needs a piece:** a full code editor. Blood has text editing, syntax colours and diffs, but no language services or Monaco equivalent |
| Rich markdown editor                                      |                             20,240 | TipTap                             | **Not feasible now:** I found no rich text editor                                                                                      |
| Embedded browser                                          |                            168,812 | Electron's Chromium                | **Not feasible now:** no webview. Would need a separate Chromium process                                                               |
| Git and worktrees                                         |                            113,909 | the `git` program                  | **Portable now** by running `git`                                                                                                      |
| PTY and agent processes                                   |                            119,006 | node-pty, Rust host                | **Portable now** on Mac and Linux. Windows is experimental                                                                             |
| SSH and remote servers                                    |                            136,901 | ssh2, WebSocket, own encryption    | **Needs a piece:** an SSH library and audited encryption                                                                               |
| Orca runtime (server core)                                |                            467,555 | Node, SQLite                       | **Needs a piece:** nothing single blocks it, but it holds Orca's behaviour. Keep it in TypeScript                                      |
| Integrations: GitHub, GitLab, Linear, Jira, chat services |                            136,604 | HTTPS, `gh`                        | **Needs a piece:** production-safe TLS. Blood has no TLS 1.2 and does not check revoked certificates. Slack was not counted separately |
| Bots and automations                                      |                            250,929 | runtime, chat services             | **Needs a piece:** same TLS gap                                                                                                        |
| Settings and storage                                      |                            213,358 | SQLite, React                      | **Needs a piece:** stored credentials on Linux and Windows. Forms and SQLite are available                                             |
| Updates, signing, packaging, build scripts                |                            135,410 | electron-builder, electron-updater | **Needs a piece:** an updater and installers for each system. I found none in Blood's packages                                         |
| Mobile app                                                |                            482,945 | Expo, React Native                 | **Not feasible now** as a whole. iOS and Android are build targets, but this is a second full app                                      |
| Plugins                                                   |                             64,777 | HTML panels, Node workers          | **Not feasible now:** plugin panels are web pages and plugin code is JavaScript                                                        |
| CLI                                                       |                             77,548 | runtime connection                 | **Portable now** on Mac and Linux (tested for six calls)                                                                               |
| Computer control                                          |                             14,309 | Swift and system APIs              | **Portable now** only by keeping it as a separate program                                                                              |

## What stands in the way

1. **Blood is very young.** Its README says "early pre-alpha" with no backward compatibility before 1.0. Versions 0.0.21 to 0.0.25 came out within four days.
2. **Missing parts:** browser, rich text editor, SSH, updater.
3. **Security.** Encryption and TLS are unaudited, and the memory safety checker has known gaps.
4. **Platforms Orca supports.** Windows is experimental. Intel Mac is cross-compile only and not tested by Blood. Linux has no screen reader support.
5. **No outside fixes.** Blood does not accept outside pull requests, so gaps have to wait for Anomaly or be kept in a fork.

On this server I also met smaller problems: there is no code formatter yet, and Blood refuses system headers from a private folder unless they sit under the compiler's own folder. The setup script handles that.

## Options

|                       | Full rewrite                                 | Gradual move                                         | Stay on TypeScript              |
| --------------------- | -------------------------------------------- | ---------------------------------------------------- | ------------------------------- |
| What it means         | Redo about 4.9 million lines                 | Blood app for the screen, existing server behind it  | Keep building the Electron fork |
| Works today?          | No, parts are missing                        | Partly; shown for sidebar, terminal and server calls | Yes                             |
| Main risk             | Orca stands still while Blood keeps changing | Two front ends to maintain                           | Keeps Electron's weight         |
| Can you stop halfway? | No                                           | Yes, at any point                                    | Not needed                      |

**Choose the gradual move**, with these limits: the unified sidebar fork stays the app you use, the Blood app stays separate, and nothing in Orca depends on it. I have no sound basis for a time estimate.

**Fallback: Rune.** This is Anomaly's Rust framework. Their OpenCode desktop app uses it, with builds for Windows and Intel Mac and a separate Chromium for its browser pane. If a native Orca matters more than using Blood, Rune covers more of Orca's needs today. It is also pre-release, and I only read its documentation.

## First three steps

1. **Let the local connection stream.** Done.
2. **Make the Blood app live.** Done on Linux. Still to do: try it on an Apple Silicon Mac.
3. **Set a go or stop point.** With each Blood release, move the pinned version and rerun the tests and pictures. Continue past the sidebar and terminal only when Windows is no longer experimental, the encryption has been audited, and there is an answer for the browser.

## Run it again

```sh
blood/tools/setup-linux.sh ~/.cache/orca-blood && . ~/.cache/orca-blood/env.sh   # no root, 1.2 GB
cd blood
blood pkg fetch                                         # the locked packages; blood check fails without them
blood check && blood test
blood build orca.main -o ~/.cache/orca-blood/sidebar
~/.cache/orca-blood/sidebar --shot out.png              # a picture; every option is listed in main.blood
~/.cache/orca-blood/sidebar                             # a window, on a machine with a screen
~/.cache/orca-blood/sidebar --live DATA_DIR             # live, next to a terminal; only a test server's data folder
node tools/live/prove.mjs ~/.cache/orca-blood/sidebar WORK_DIR PICTURES   # needs out/orcad-bun: pnpm run build:orcad:bun
blood build orca.probe.main -o ~/.cache/orca-blood/probe
~/.cache/orca-blood/probe DATA_DIR                      # only a test server's data folder
```

[`tools/render-original.mjs`](tools/render-original.mjs) renders the React side, [`tools/compare.mjs`](tools/compare.mjs) makes and measures the comparisons, and [`tools/count-lines.py`](tools/count-lines.py) counts lines. With root, install the packages in [`tools/linux-packages.txt`](tools/linux-packages.txt) instead; wgpu-native v29 is still a separate download.

The Blood version is pinned in `package.blood` (`toolchain: "0.0.25"`), with exact package hashes in `package.lock`.
