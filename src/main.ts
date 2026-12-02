// Step by Step: routines with a timer and an animated picture for each step.
//
// This file wires the parts together and routes each control to the screen that is showing:
//
//   Menu      wheel: pick a routine          Start or OK: begin          Back: leave the app
//             hold OK: edit the routine (a held Start or Back counts as a press)
//   Tips      any control: the next card     Back: put the tips away (hints.ts)
//   Editor    editor.ts                      A routine in hand   runner.ts
//
// Shared by every screen: a turn or press that goes no further nudges the front display's words one pixel that way
// and back, with a soft low note, so it shows with sounds off; the settings are read again every 4 s.
//
// The rules of a run are in run.ts, the screens in front.ts, edit-front.ts and back.ts, what is saved in store.ts.
import manifest from "./appmeta/manifest.json";
import { editBack, menuBack } from "./back.ts";
import { DEFAULTS, loadConfig, sameConfig } from "./config.ts";
import { editFront } from "./edit-front.ts";
import { createEditor, wrap } from "./editor.ts";
import { hintFront, menuFront } from "./front.ts";
import { createHints } from "./hints.ts";
import { asPress, readControl, type Control } from "./input.ts";
import { DESIGNS, type Plan } from "./library.ts";
import { freeSlot, menuEntries, menuIndex } from "./menu.ts";
import { routineOf, type Routine } from "./routines.ts";
import { createRunner } from "./runner.ts";
import { createScreen, type Element } from "./screen.ts";
import { device } from "@shared/device";
import { createBarClock } from "./skew.ts";
import { createPlayer, type Sound } from "./sound.ts";
import { forgetStreak, hintSeen, loadPlans, loadRun, markHintSeen, reportSaveErrors, savePlans } from "./store.ts";
import { createTimer } from "./timer.ts";

const APP = manifest.id;

type Mode = "menu" | "edit" | "run";

/** How long the front display's words stay nudged when a turn goes no further. */
const NUDGE_MS = 180;
/** How often the settings are read again, so that a change in the web page shows within 5 s. */
const SETTINGS_EVERY_MS = 4000;

/** The frame with the front display's bottom line (or, without one, its top line) moved `dx` pixels, all its parts. */
function nudged(frame: Element[], dx: number): Element[] {
  if (dx === 0) return frame;
  const front = (element: Element): boolean => element.display !== "back";
  const partOf = (line: string) => (element: Element): boolean =>
    front(element) && (element.id === line || element.id.startsWith(`${line}_`));
  const line = frame.some(partOf("note")) ? "note" : "name";
  return frame.map((element) => (partOf(line)(element) ? { ...element, x: (element.x ?? 0) + dx } : element));
}

function main(): void {
  const report = (err: unknown): void => console.error(`${APP}: ${err instanceof Error ? err.message : String(err)}`);
  reportSaveErrors(report);

  const screen = createScreen(device, APP, report);
  const player = createPlayer(APP, report);
  const clock = createBarClock();
  let config = DEFAULTS;
  const plans: Plan[] = loadPlans();
  const routines: Routine[] = plans.map((plan, slot) => routineOf(slot, plan, config.names[slot]));

  let mode: Mode = "menu";
  /** Which entry of the menu is chosen. */
  let chosen = 0;
  /** The slot of the routine open in the editor. */
  let editing = 0;
  let stopped = false;
  /** Whether any control was used yet, and whether the settings were read yet. */
  let touched = false;
  let configRead = false;
  /** The bar's address on the home network, for "name it in the web page"; null until known. */
  let address: string | null = null;
  /** -1 or 1 while the front display's words are nudged that way. */
  let nudge = 0;
  const nudgeTimer = createTimer();
  const settingsTimer = createTimer();

  const play = (sound: Sound): void => {
    if (config.sounds) player.play(sound);
  };

  /** A turn or press that goes no further: a nudge the eye can see, and the soft low note. */
  const limit = (delta: number): void => {
    play("edge");
    nudge = delta < 0 ? -1 : 1;
    draw();
    nudgeTimer.start(NUDGE_MS, () => {
      nudge = 0;
      if (!stopped) draw();
    });
  };

  const editor = createEditor(
    (slot, plan) => {
      plans[slot] = plan;
      routines[slot] = routineOf(slot, plan, config.names[slot]);
      savePlans(plans);
      // A deleted routine of the person's own takes its streak with it.
      if (DESIGNS[slot].custom && plan.length === 0) forgetStreak(slot);
    },
    (slot) => config.names[slot],
    limit,
  );
  const runner = createRunner({
    clock,
    play,
    redraw: () => draw(),
    limit,
    home: () => {
      mode = "menu";
      draw();
    },
    reminders: () => config.lateReminder,
  });
  const hints = createHints(() => draw(), markHintSeen);

  const draw = (): void => {
    if (hints.card >= 0) {
      screen.show([...hintFront(hints.card), ...menuBack(menuEntries(routines), chosen, true)]);
    } else if (mode === "run") {
      const { elements, led } = runner.frame();
      screen.show(nudged(elements, nudge), led);
    } else if (mode === "edit") {
      const view = editor.view();
      screen.show(nudged([...editFront(view, address), ...editBack(view, address)], nudge));
    } else {
      const menu = menuEntries(routines);
      chosen = Math.min(chosen, menu.length - 1);
      screen.show([...menuFront(menu[chosen]), ...menuBack(menu, chosen)]);
    }
  };

  const toMenu = (): void => {
    mode = "menu";
    draw();
  };

  const edit = (slot: number): void => {
    editing = slot;
    editor.open(slot, plans[slot]);
    mode = "edit";
    draw();
  };

  const leave = (): void => {
    stopped = true;
    hints.stop();
    nudgeTimer.cancel();
    settingsTimer.cancel();
    runner.stop();
    player.stop();
    screen.close();
    // Not from inside the handler: with nothing else left, the unbind ends the app while this still runs.
    setTimeout(unbind, 0);
  };

  const onMenu = (used: Control): void => {
    const menu = menuEntries(routines);
    const entry = menu[Math.min(chosen, menu.length - 1)];
    // Hold OK edits; a held Start or Back is a slow press.
    const held = used.kind === "hold" && used.button === "ok";
    const control = held ? used : asPress(used);
    const pressed = control.kind === "press";
    if (control.kind === "turn") {
      chosen = wrap(chosen, control.delta, menu.length);
      draw();
    } else if (pressed && control.button === "back") {
      leave();
    } else if (entry === null) {
      // "New routine": the first free one of the person's own opens to be filled.
      if (pressed || held) edit(freeSlot(routines));
    } else if (held || (pressed && entry.steps.length === 0)) {
      // A routine with no steps left opens to be filled again.
      edit(entry.slot);
    } else if (pressed) {
      mode = "run";
      // A routine left while paused is offered again; any other begins anew.
      const saved = loadRun();
      if (saved !== null && saved.slot === entry.slot && runner.offer(saved, routines)) draw();
      else runner.begin(entry);
    }
  };

  const onEdit = (control: Control): void => {
    if (!editor.input(asPress(control))) {
      // Back to the routine that was edited, if it is still in the menu.
      const at = menuIndex(menuEntries(routines), editing);
      if (at >= 0) chosen = at;
      mode = "menu";
    }
    draw();
  };

  const unbind = listen("input", (event) => {
    if (stopped) return;
    const control = readControl(event);
    if (control === null) return;
    touched = true;
    // Firmware 1.3.1 clears the app's elements on a short Back: start from a clean display.
    if (control.kind === "press" && control.button === "back") screen.reset();
    if (hints.card >= 0) {
      // While the tips show, a control moves on one card and does nothing else; Back puts them away.
      if (control.kind !== "turn" && control.button === "back") hints.end();
      else hints.step(control.kind === "turn");
      return;
    }

    if (mode === "edit") onEdit(control);
    else if (mode === "run") {
      if (!runner.control(control)) toMenu();
    } else onMenu(control);
  });

  // The menu opens on the routine last run; a routine left partway, not long ago, is offered again.
  const saved = loadRun();
  if (saved !== null) {
    const at = menuIndex(menuEntries(routines), saved.slot);
    if (at >= 0) chosen = at;
    if (runner.offer(saved, routines)) mode = "run";
  }
  // The tips show on the menu, the first screen where controls matter; with "Show tips: Always", once the settings
  // say so (below).
  if (mode !== "run" && !hintSeen()) hints.start();
  draw();

  /** The settings as read: names, sounds and tips take effect at once, on whatever screen shows. */
  const apply = (loaded: Awaited<ReturnType<typeof loadConfig>>): void => {
    if (stopped || loaded === null) return;
    const first = !configRead;
    configRead = true;
    if (!sameConfig(config, loaded)) {
      config = loaded;
      plans.forEach((plan, slot) => {
        routines[slot] = routineOf(slot, plan, config.names[slot]);
      });
      runner.renamed(routines);
      runner.resettled();
      draw();
    }
    if (first && config.tipsAlways && hintSeen() && !touched && mode === "menu" && hints.card < 0) hints.start();
  };
  const readSettings = (): void => {
    void loadConfig()
      .then(apply)
      .catch(report)
      .then(() => {
        if (!stopped) settingsTimer.start(SETTINGS_EVERY_MS, readSettings);
      });
  };
  readSettings();

  void device
    .WifiStatusGet()
    .then((wifi) => {
      const ip = wifi.ip_config?.address;
      address = typeof ip === "string" && ip !== "" ? ip : null;
      if (!stopped && mode === "edit") draw();
    })
    .catch(() => undefined);

  void clock
    .measure()
    .then(() => {
      if (!stopped) runner.realigned();
    })
    .catch(report);
}

main();
