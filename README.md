# Bloom

Bloom is a personal, independent copy of [Orca](https://github.com/stablyai/orca), the app for working with coding agents, with its own Studio design and a sidebar drawn by [Blood](https://github.com/anomalyco/blood).

<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/bloom/window-dark.png">
  <img src="docs/bloom/window-light.png" alt="The Bloom window in Studio: sidebar on the left, a chat with a Plan and an Execution card in the middle, and panels for bots and workers, files and the terminal on the right" width="100%">
</picture>
</p>

Bloom is not made or supported by the makers of Orca. There is nothing to download here: you build it yourself, on a Mac with an Apple chip.

The pictures on this page show made-up projects. A small stand-in program plays the agent in them, so no AI model wrote those answers.

## What is different from Orca

The rest is Orca: how it runs agents, terminals, worktrees and source control. Some of Orca's own files have small changes to make room for the parts below. It holds Orca 1.4.328 (commit [`4f816346`](https://github.com/stablyai/orca/commit/4f816346f01766765b7f5898dac160e3fed0160a)); it began from commit [`ca29e57d`](https://github.com/stablyai/orca/commit/ca29e57d62ad4ac470577784a5315ece5840b32c).

### The Studio design

Studio changes the whole window. A bar at the top shows the computer, the project and the open session, with search, Split View and New. On the right are two panels: Orca's own side panel with files and changes, and the terminal. It has a light and a dark version.

Studio is the only look. If the sidebar cannot be drawn, or you turn it off in **Settings > Experimental > Unified sidebar**, Orca's own sidebar takes its place.

### A sidebar drawn by Blood

Blood is a programming language with its own drawing code. Here it draws the list of bots, projects and threads on a canvas inside the window. Orca's code still decides which rows there are and what a click does. In Studio, the parts above and below that list, such as Computers and Recent sessions, are ordinary Orca interface code.

<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/bloom/sidebar-dark.png">
  <img src="docs/bloom/sidebar-light.png" alt="The sidebar in Studio with computers, search, three bots, projects with their threads, and recent sessions" width="284">
</picture>
</p>

### A chat in cards

In Studio, an agent's turn is shown as cards:

- **Plan**: the agent's task list, with what is done and what comes next.
- **Execution**: what the agent did, in order, with the time each step started.
- **Key changes**: the files the turn changed, with the lines added and removed.

<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/bloom/turn-dark.png">
  <img src="docs/bloom/turn-light.png" alt="A finished turn with a Plan card, an Execution card and a Key changes card that shows the changed lines of one file" width="749">
</picture>
</p>

A card only appears when there is something to put in it. Without a task list there is no Plan card.

While a command runs, its step shows a turning ring and counts the seconds.

<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/bloom/running-dark.png">
  <img src="docs/bloom/running-light.png" alt="A running command in the Execution card, with a turning ring, 13 seconds on the counter and the text No output yet" width="672">
</picture>
</p>

### Simple and Detailed steps

The button with the sliders on the Execution card switches between two views, for every chat at once. Simple, the default, sums up a group of steps in one line:

<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/bloom/steps-simple-dark.png">
  <img src="docs/bloom/steps-simple-light.png" alt="Simple: one line that says three commands ran, one file was read and one step failed" width="672">
</picture>
</p>

Detailed lists every step of the same turn, with its result:

<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/bloom/steps-detailed-dark.png">
  <img src="docs/bloom/steps-detailed-light.png" alt="Detailed: the same four steps, each on its own line with Done or Failed" width="672">
</picture>
</p>

### Folding

The Execution card folds to one line, by click or with Enter or Space, also while the agent works. That line still shows the number of steps, what failed and the time.

<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/bloom/folded-dark.png">
  <img src="docs/bloom/folded-light.png" alt="The same turn with the Execution card folded to one line" width="672">
</picture>
</p>

### The picture viewer

A picture in an agent's answer opens over the whole window. Its name and the buttons are together under it, so nothing lies over the picture, also when you zoom in.

<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/bloom/viewer-dark.png">
  <img src="docs/bloom/viewer-light.png" alt="A made-up web shop page in the picture viewer, with its name and the row of buttons centered under it" width="100%">
</picture>
</p>

### Smaller things

- Bloom does not ask for a GitHub star by itself. Orca's own button for it is still in Settings.
- Updates are off, for the app and for the agents it starts. Orca's usage data is off too.

## Install, update and remove

You need:

- a Mac with an Apple chip and macOS 14 or newer;
- Xcode or its command line tools (`xcode-select --install`);
- 15 GB of free space and an internet connection.

You do not need sudo. The folder keeps an older name, OrcaBlood, and so does the app ID, so that threads and sign-ins stay where they are.

### Install

```sh
git clone --depth 1 --branch dev/midego-main \
  https://github.com/DXTimer/bloom.git ~/Applications/OrcaBlood/code
~/Applications/OrcaBlood/code/blood/mac/build.sh
open ~/Applications/OrcaBlood/"Bloom.app"
```

The script checks the Mac, fetches Node and pnpm into its own folder, installs Orca's packages, builds Orca, makes the app and signs it for this Mac only. It works in seven steps. If one fails, it stops and shows the end of `~/Applications/OrcaBlood/build.log`. You can run it again.

The checkout has to stay where it is, because the app runs from it. Your agents ask you to sign in once, inside the copy.

### Update

Quit Bloom first. The script stops if it is still open. A copy from before the name Bloom, with the file `Orca Blood.app`, becomes `Bloom.app`.

```sh
cd ~/Applications/OrcaBlood/code
git pull --ff-only
blood/mac/build.sh
```

Only the app is made again. Your threads, settings, projects and sign-ins stay. Terminals and agents that kept running after you quit are ended.

### Remove

```sh
~/Applications/OrcaBlood/code/blood/mac/undo.sh
```

It asks you to type `yes`. Then it ends the copy's programs and removes `~/Applications/OrcaBlood`, together with the small files macOS keeps for the app. **Work that is only inside that folder is removed too.**

## Next to an installed Orca

Both can be installed and open at the same time.

|                  | Installed Orca                       | Bloom                                                        |
| ---------------- | ------------------------------------ | ------------------------------------------------------------ |
| App              | `/Applications/Orca.app`             | `~/Applications/OrcaBlood/Bloom.app`                         |
| App ID           | `com.stablyai.orca`                  | `blood.orca.private`                                         |
| Data             | `~/Library/Application Support/orca` | `~/Applications/OrcaBlood/data`                              |
| Home folder      | yours                                | `~/Applications/OrcaBlood/home`                              |
| Keychain         | yours                                | not used                                                     |
| `orca` command   | `/usr/local/bin/orca`                | its own, inside its folder, for its own agents and terminals |
| Port for a phone | 6768                                 | 6769                                                         |

Not everything is separate:

- Your `~/.gitconfig` is read, never written.
- `ssh` uses your own `~/.ssh`, and may add a host to `known_hosts`.
- A project of yours that you add gets branches and worktrees from Bloom, as it would from Orca.
- An agent does what you ask it, also outside Bloom's folder.

After each build the script compares 21 settings files and links of your own with how they were before the first build, and tells you if one changed. More details are in [`blood/mac/README.md`](blood/mac/README.md).

## Speed

**Bloom is about as fast as Orca. Scrolling a list without projects takes more of the graphics card; a long list in projects scrolls better than in Orca.** There were two tests, both of the same two versions.

In the first, both were built from source and measured in turn on one Mac, four rounds each, with a window of 1440 by 900 points on a 120 Hz screen. Measured were Bloom at commit `ec911843`, in Studio, and Orca at commit `ca29e57d`. The values are medians.

| Measured                              | Orca      | Bloom     | Result               |
| ------------------------------------- | --------- | --------- | -------------------- |
| Cold start until the list can be used | 1,327 ms  | 1,367 ms  | no clear difference  |
| Processor, nothing moving             | 5.22%     | 5.87%     | Bloom uses more      |
| Processor, five threads working       | 13.39%    | 13.88%    | no clear difference  |
| Processor while scrolling             | 54%       | 53%       | no clear difference  |
| Graphics card while scrolling         | 35.7 ms/s | 87.2 ms/s | Bloom uses more      |
| Scrolling the list, steps per second  | 119.8     | 119.8     | no clear difference  |
| Scrolling the list, frames put out    | 119.8/s   | 116.2/s   | Bloom puts out fewer |
| Opening a thread again                | 29.4 ms   | 30.8 ms   | no clear difference  |
| Click until the search field is ready | 72.9 ms   | 54.3 ms   | Bloom is faster      |
| Memory at rest                        | 728 MB    | 757 MB    | Bloom uses more      |
| Memory after use                      | 1,559 MB  | 1,289 MB  | Bloom uses less      |

Processor use is a share of one core. The two windows did not show the same amount: about 10 rows of the list in Studio, against 18 in Orca.

The graphics figure is the time the card worked in each second, and that depends on how fast the card runs at that moment. In separate runs with hidden windows, Bloom took about 70 to 87 ms and Orca 28 to 56 ms with the card at its lowest speed. With the card held at its highest speed, they took 14 to 17 ms and 16 to 21 ms. So compare these figures only within one test.

The second test used a larger window, 1800 by 1043 points, with projects, a bot, an open chat and a terminal. It also had four rounds each.

| Measured                                | Orca       | Bloom     | Result              |
| --------------------------------------- | ---------- | --------- | ------------------- |
| Scrolling 118 threads, processor        | 87%        | 59%       | Bloom uses less     |
| Scrolling 118 threads, graphics card    | 101.3 ms/s | 79.6 ms/s | Bloom uses less     |
| Scrolling 118 threads, slow frames      | 4.19%      | 0.00%     | Bloom has fewer     |
| Scrolling a long chat, processor        | 83%        | 86%       | no clear difference |
| Cold start until the open chat is there | 1,931 ms   | 1,961 ms  | no clear difference |
| Memory at rest, with a long chat open   | 1,559 MB   | 1,482 MB  | Bloom uses less     |

Bloom put out 115.8 frames a second while scrolling the threads, and Orca 120.0.

The processor figures at rest and with a chat at work are left out, because Bloom kept drawing in three of its four rounds. In repeated runs with hidden windows that happened only while Orca's own "Meet the App rail" card was open: its moving picture runs until the card is closed. Orca has the same card at the same cost, and shows it once per profile.

## How it is built

Bloom is Orca's code with these parts added:

| Part                           | Where                                                                                                                                         |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| The sidebar in Blood           | [`blood/sidebar`](blood/sidebar), with its version for the window in [`blood/web`](blood/web)                                                 |
| The sidebar's place in the app | [`src/renderer/src/components/sidebar/blood`](src/renderer/src/components/sidebar/blood), with the ready-made `sidebar.wasm`                  |
| The Studio design              | [`src/renderer/src/components/looks`](src/renderer/src/components/looks) and [`src/renderer/src/assets/looks`](src/renderer/src/assets/looks) |
| The chat cards                 | [`src/renderer/src/components/native-chat/turn-cards`](src/renderer/src/components/native-chat/turn-cards)                                    |
| The scripts for the Mac        | [`blood/mac`](blood/mac)                                                                                                                      |

The Blood code is compiled to WebAssembly and draws on a canvas in Orca's page. The compiled file is in the repository, so you do not need Blood to build Bloom. [`blood/tools/build-web.sh`](blood/tools/build-web.sh) makes it again.

For the bots, Orca's code works out what each row says, and Blood draws it. Orca's own row appears only where it is needed: one for a bot's menu, hover card or new name, and the list while you drag a bot. [`blood/FULL-APP.md`](blood/FULL-APP.md) says what React still does. [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) explains the rest of Orca.

## Not tested, or missing

- The new chat was tested with a stand-in agent, and only briefly with a signed-in Claude. It was not tested with a signed-in Codex.
- Bloom was not tested with remote computers or with Orca's phone app.
- There is no script for Windows, Linux or a Mac with an Intel chip.
- The sidebar cannot select several bots at once, and has no Collapse all button for bots.
- The sidebar cannot drag projects to another place, and does not show Orca's workspace cards.
- The viewer's previous and next buttons go through the pictures in the loaded part of a chat, and only when they come from more than one message.
- The translated pages in [`docs/readme`](docs/readme) are Orca's. They describe Orca, not Bloom.

## Credits and license

Bloom is built on [Orca](https://github.com/stablyai/orca) by its makers and contributors. The website and documentation at [orca.dev](https://orca.dev) are about Orca, not Bloom. Please do not report Bloom's problems to them.

The sidebar is written in [Blood](https://github.com/anomalyco/blood) by Anomaly.

Orca is under the [MIT License](LICENSE), copyright (c) 2026 Lovecast Inc. That notice stays with this copy. The compiled sidebar contains Blood code, which is under the MIT License too; its notices are in [`resources/licenses/blood`](resources/licenses/blood). The notices of other bundled parts are in [`resources/licenses`](resources/licenses).
