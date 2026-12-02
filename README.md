# Step by Step

Step by Step walks you through any routine, one step at a time, on the BUSY Bar: mornings, getting out the door, homework, bedtime, or one you build yourself. Every step has its own animated picture and its own clock, so the next thing to do is always in front of you. It is made for children, and for adults whose attention wanders. Press Start to begin; Back undoes a tick, and each routine keeps a streak of days. Routines are built and edited on the bar itself from 35 drawn steps, with no typing. It works offline and sends nothing anywhere.

<img src="screenshots/front-7@8x.png" width="576" alt="The menu: Morning, five steps, 27 minutes">
<img src="screenshots/front-2@8x.png" width="576" alt="A step running: Brush teeth, a green clock and the progress squares">
<img src="screenshots/front-3@8x.png" width="576" alt="A step ticked off: Done, and the next step">
<img src="screenshots/front-4@8x.png" width="576" alt="A step over time: the clock counts up in red">
<img src="screenshots/front-6@8x.png" width="576" alt="The routine finished: All done, three days in a row">
<img src="screenshots/back-5@8x.png" width="480" alt="The back display: the whole routine, with the time each finished step took">

## How it works

- Pick a routine with the wheel and press **Start**. The display shows one step: its picture, its name and its clock.
- The clock is green, turns amber near the end, then red, and counts up once the time is over.
- Press **Start** when the step is done. A tick appears and the next step begins. **OK** pauses and goes on. Small squares show how far along you are.
- Ticked one off too soon? **Back** brings it back as if it had not been ticked. On the first step, Back cancels the routine.
- Need to stop for now? Press **OK** to pause, then **Back**: straight back to the routines. Pick the routine again (or open Step by Step later) and it offers to pick up where you left off.
- At the end a shower of stars, how long it took, and a streak of days for that routine. Left alone, the end goes back to the routines after two minutes.
- Closed partway through? Next time Step by Step offers to pick up where you left off.
- The back display shows the whole routine: the steps done with the time they took, and the ones to come.

Six routines come with it (Morning, Heading Out, Homework, Bedtime, Wind Down and Reset), and there is room for six of your own. Hold **OK** on a routine to edit it: choose steps from six groups, set each one's minutes (or no timer), move, remove or add steps, reset a routine to how it came or delete one of your own. A routine of your own also has a **Name routine** row: the bar cannot type, so it shows the bar's own address and where to type the name in its web page.

## Controls

- **Wheel turn**: picks a routine; during a step, a minute more or less (even while paused); in the editor, moves along.
- **Start**: begins a routine, then ticks off each step when it is done. In the editor it picks a step up to move it, is the only yes when the editor asks "Delete it?" or "Reset it?", and everywhere else does what OK does.
- **OK** (pressing the wheel): pauses a step and goes on; also begins a routine from the menu, and goes on with a routine offered again. Held in the menu, it opens the editor for that routine. In the editor it opens and saves.
- **Back**: undoes the last tick or goes back one screen; on the first step, cancels the routine; while a step is paused, leaves the routine for now (it is kept); from the menu it leaves the app.

Only holding **OK** in the menu does something of its own; anywhere else a press held a moment too long counts as a press. A turn that goes no further (a step's time under a minute, the fewest or most minutes in the editor, a step moved to an end) nudges the words on the front display one pixel and back, with a soft low note, so it shows with the sound off.

The back display names every control that does something on the screen showing, in two lines: Start first, then OK and the wheel; holds and Back below.

A first launch shows six short cards, one control each, with a picture of that button as it looks from above: the wide Start/Pause plate, the round wheel (OK, and turning), the small Back button. On the front display, the name of a control (Start, OK, Back, Turn, Hold OK) is always drawn in blue, on the cards and in every hint. Each press moves on one card (and does nothing else), and **Back** puts them away. Closed partway, they show again next time.

## Settings

Set in the BUSY Bar's web page.

- **Sounds** (on): a soft blip for each finished step, a chime when a step's time is up and when the routine ends (the BUSY Bar's own sounds), and a soft low note when the wheel goes no further.
- **Late reminder** (off): when a step runs over its time, a soft two-note chime every 3 minutes until it is ticked off or paused, after the one chime when the time is up. It needs Sounds on.
- **Routine names**: names for the routines you build on the bar, separated by commas: the first goes to My routine 1, the next to My routine 2. Until it is named, a routine of your own is called My routine 1, My routine 2 and so on. Example: Saturday jobs, After school
- **Show tips** (Once): Once shows the first-launch cards the first time the app opens; Always shows them every time.

A change in the web page shows within a few seconds, on whatever screen is showing.

## How it is built

TypeScript, built with `busy-cli` into one script the BUSY Bar runs. `main.ts` only wires the parts together and hands each control to the screen that is showing; every other module has one job:

| File | What it does |
| --- | --- |
| `src/main.ts` | Wires the parts together: the menu, and which screen gets each control |
| `src/runner.ts` | A routine in hand, from "Resume?" to "All done!": its screens, timers and saves |
| `src/run.ts` | The rules of a run: clock colours, tick and undo, pause, minutes, picking a run up again. Pure functions |
| `src/editor.ts` | The on-bar editor as a small state machine, with no display or storage of its own |
| `src/menu.ts` | What the menu lists |
| `src/buttons.ts` | Pictures of the bar's buttons for the first-launch cards, one pixel picture each |
| `src/hints.ts` | The first launch's cards, one control each: a press moves on one card, Back puts them away |
| `src/input.ts` | Reads a control as a turn, a press or a hold |
| `src/library.ts` | The 35 designed steps in six groups, and the six designed routines |
| `src/routines.ts` | A routine ready to run, from its saved plan |
| `src/store.ts` | What is saved between launches. Nothing in it throws: a value that does not read right gives its default, a refused write is reported |
| `src/front.ts`, `src/edit-front.ts`, `src/back.ts` | The screens of the front and back displays |
| `src/elements.ts` | The palette, the layout, and the makers of display elements for both displays |
| `src/screen.ts` | The one way to the displays: one request in flight, only changed elements sent; an element the bar will not clear (firmware 1.5.1 refuses while a timer runs) is drawn off the display instead; a refused frame is tried again after a pause that grows to 8 seconds |
| `src/skew.ts` | The bar's own clock: measures its gap to the app's, so clocks and sounds agree |
| `src/timer.ts` | The one timer every wait goes through: it never clears a timer that already fired |
| `src/sound.ts`, `src/config.ts`, `src/words.ts` | The sounds, the settings (read again every 4 s), and how times and counts are written |
| `shared/device.ts` | The app's own client for the bar: only the seven calls it makes (draw, clear, play and stop a sound, read the settings, read its address for the Name routine page, read its clock) |

The BUSY Bar counts each step's clock itself (a countdown element), so the app sleeps between controls and wakes only when a clock changes colour. Saved data is written when a step starts, on a pause and at the end, and never in a loop.

Memory: the app asks for the BUSY Bar's default 128 KiB. It talks to the bar through its own small client, `shared/device.ts`, instead of the device library's, which loads all 52 of the bar's API calls; the library is kept for its types only. Its heap peaked at 97 of those 128 KiB in the emulator on firmware 1.5.1 and 1.4.1, through a first launch, a twelve-step routine in the editor and run to the end, and a resume (146 KiB with the library's client).

## Tests

The rules of a run, a routine in hand, the editor, the menu, the first-launch tips, the saved data and the screen helper (against a stand-in bar that refuses to clear) have unit tests, and every help line and card is measured against the bar's own font widths. They run on Node 24 with no BUSY Bar, after `npm ci` (the width check reads busy-lib's font maps):

```sh
npm test
```

## Art

Every picture is drawn by code, pixel by pixel. `tools/make_art.py` draws the 30 animated step icons and the shower of stars, and packs them with the BUSY Bar firmware's own encoder. It also draws the app's two icons, to BUSY's icon rules: a clipboard with a tick, in wood, metal, paper and green, each in three tones lit from the top right (8x8), and the same clipboard in one grey (11x11); `python3 tools/make_art.py --app-icons` redraws only those. It needs Python 3 with Pillow. `tools/make_sounds.py` draws the app's two sounds of its own, the soft low note (`src/sounds/edge.snd`) and the late reminder (`src/sounds/remind.snd`), with Python 3 alone. The build uses the finished files and needs none of these scripts. To redraw the animations, point the script at the `scripts` folder of [busybar-firmware](https://github.com/busy-app/busybar-firmware):

```sh
BUSY_FIRMWARE_SCRIPTS=<path to busybar-firmware/scripts> python3 tools/make_art.py
```

## Build and install

```sh
npm ci
npm run build         # dist/io.github.deepshift-dev.routine.tgz
npm run app:install   # on a BUSY Bar connected over USB
```

Or open the folder in BUSY Bar Emulator and press Refresh. Emulator-tested on firmware 1.5.1 and 1.4.1.

## Support

Questions, bugs and ideas are welcome: open an issue in this repository on GitHub.

## License

MIT: see [LICENSE](LICENSE).

Made for [BUSY Bar](https://busy.app).
