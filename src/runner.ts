// A routine in hand, from "Resume?" or its first step to "All done!": its screens, its timers and its saves. The
// rules themselves are in run.ts; main.ts hands this module the controls while a routine is in hand.
//
//   Resume    Start or OK: go on with a routine left partway          Back: to the menu
//   A step    Start: the step is done        OK: pause or go on       Back: undo the last tick; on the first
//                                                                     step, cancel the routine (to the menu);
//                                                                     paused, the menu (the run is kept)
//             wheel: a minute more or less on this step
//   Done!     Back: undo the tick            anything else: the next step now
//   The end   any button: back to the menu; untouched for two minutes, it goes back by itself
//
// No screen here has a hold of its own: a held button counts as a press.
import { HELP, endBack, runBack, type Help } from "./back.ts";
import { AMBER, GREEN } from "./elements.ts";
import { endFront, resumeFront, stepFront, tickedFront, type StepView } from "./front.ts";
import { asPress, type Control } from "./input.ts";
import type { Routine } from "./routines.ts";
import * as rules from "./run.ts";
import type { Element } from "./screen.ts";
import type { BarClock } from "./skew.ts";
import type { Sound } from "./sound.ts";
import { finished, saveRun } from "./store.ts";
import { createTimer } from "./timer.ts";

/** How long "Done!" stays before the next step starts, unless a control is used sooner. */
const TICKED_MS = 1400;
/** How long Start is not taken after a step starts, so that quick presses tick off one step only. */
const STEP_QUIET_MS = 600;
/** How long the buttons are not taken after the routine ends, so that quick presses do not start it again. */
const END_QUIET_MS = 1000;
/** How long the shower of stars over "All done!" lasts (animations/burst.anim plays it once). */
const BURST_MS = 2000;
/** How often the end alternates between the time taken and the streak. */
const END_SWAP_MS = 3000;
/** While the wheel keeps changing a step's time, it is saved at most this often: each save rewrites the flash. */
const SAVE_EVERY_MS = 2000;
/** The end goes back to the routines by itself after this long untouched. */
const END_IDLE_MS = 2 * 60 * 1000;
/** With "Late reminder" on, a step that runs over gets a soft chime this often after its time is up. */
export const REMIND_MS = 3 * 60 * 1000;
/** A routine left partway is offered again for this long after it was last saved. */
const RESUME_WITHIN_MS = 2 * 60 * 60 * 1000;

export type RunScreen = "resume" | "step" | "ticked" | "end";

export interface Runner {
  /** The screen showing; null when no routine is in hand. */
  readonly screen: RunScreen | null;
  /** Offers to go on with a routine left partway, when it is recent and still fits. Says whether it did. */
  offer(saved: rules.SavedRun, routines: readonly Routine[]): boolean;
  begin(routine: Routine): void;
  /** Takes a control on one of its screens. False once the routine is put down: back to the menu. */
  control(control: Control): boolean;
  /** What the displays show, and the status lights' colour when they should blink. */
  frame(): { elements: Element[]; led?: string };
  /** The routines were renamed (the settings arrived): the one offered takes its new name. */
  renamed(routines: readonly Routine[]): void;
  /** The bar's clock was measured: a clock already running is put on its whole second. */
  realigned(): void;
  /** The settings were read again: a step already over its time starts or stops its reminders at once. */
  resettled(): void;
  stop(): void;
}

export interface RunnerParts {
  clock: BarClock;
  play(sound: Sound): void;
  /** Asks for the displays to be drawn again (frame() says what with). */
  redraw(): void;
  /** The wheel was turned and the step's time goes no further that way: the view shows it. */
  limit(delta: number): void;
  /** The routine was put down by itself (the end, left untouched): back to the routines. */
  home(): void;
  /** Whether a step that runs over gets a soft chime every 3 minutes (the "Late reminder" setting). */
  reminders(): boolean;
}

export function createRunner({ clock, play, redraw, limit, home, reminders }: RunnerParts): Runner {
  let screen: RunScreen | null = null;
  let run: rules.Run | null = null;
  let took = 0;
  let streak = 0;
  /** Whether the end shows the streak now (else the time taken), and whether the stars still fall. */
  let showStreak = false;
  let burst = false;
  /** Goes up whenever a step's clock is set anew, so that the views draw it under a fresh id. */
  let clockSet = 0;
  /** Until when Start (during a step) or every button (at the end) is not taken. */
  let quietUntil = 0;
  /** The blink that goes out with the next frame. */
  let led: string | undefined;

  const levelTimer = createTimer();
  const cardTimer = createTimer();
  const burstTimer = createTimer();
  const swapTimer = createTimer();
  const saveTimer = createTimer();
  const idleTimer = createTimer();
  const remindTimer = createTimer();
  /** When the run was last saved, so that a quick run of changes is saved at once, then at most every 2 s. */
  let savedAt = 0;

  const clearTimers = (): void => {
    for (const timer of [levelTimer, cardTimer, burstTimer, swapTimer, idleTimer, remindTimer]) timer.cancel();
  };

  const show = (blink?: string): void => {
    led = blink;
    redraw();
  };

  /** Saves the run, so that one cut short can be picked up; `done` keeps only which routine was last. */
  const persist = (done = false): void => {
    saveTimer.cancel();
    savedAt = Date.now();
    if (run !== null) saveRun(rules.toSaved(run, savedAt, done));
  };

  /** Saves a change at once, or, if the last save was under 2 s ago, once those 2 s are up. */
  const persistSoon = (): void => {
    const wait = savedAt + SAVE_EVERY_MS - Date.now();
    if (wait <= 0) persist();
    else if (!saveTimer.running) saveTimer.start(wait, () => persist());
  };

  /**
   * While a running step is over its time and reminders are on: a soft chime every 3 minutes after the time was up,
   * counted from that moment, so that a pause, a restart or a resumed run keeps the same rhythm.
   */
  const watchLate = (): void => {
    remindTimer.cancel();
    if (run === null || run.due === 0 || run.pausedAt !== null || !reminders()) return;
    const over = Date.now() - run.due;
    if (over < 0) return;
    remindTimer.start(REMIND_MS - (over % REMIND_MS), () => {
      if (run === null || screen !== "step") return;
      play("remind");
      watchLate();
    });
  };

  /** Sets the one timer that wakes the app when the running step's clock changes colour. */
  const watchClock = (): void => {
    levelTimer.cancel();
    watchLate();
    if (run === null) return;
    const { changesIn } = rules.levelAt(run, Date.now());
    if (changesIn === null) return;
    levelTimer.start(changesIn, () => {
      if (run === null) return;
      watchClock();
      if (rules.levelAt(run, Date.now()).level === "late") {
        play("late");
        show(AMBER);
      } else {
        show();
      }
    });
  };

  /** The run's step in hand is on the display now, its clock set. */
  const showStep = (): void => {
    clockSet += 1;
    screen = "step";
    quietUntil = Date.now() + STEP_QUIET_MS;
    watchClock();
    persist();
    show();
  };

  const startStep = (r: rules.Run, index: number): void => {
    clearTimers();
    rules.startStep(r, index, Date.now(), clock.align);
    showStep();
  };

  /** Back: the step at `index` comes back as if it had never been ticked off. */
  const untick = (r: rules.Run, index: number): void => {
    clearTimers();
    if (rules.untick(r, index)) showStep();
    else startStep(r, index);
  };

  /**
   * Puts the routine down; `left` when it was left before its end, which then is not offered again. A routine put
   * down while paused is not `left`: it is saved as it stands, to be picked up again.
   */
  const putDown = (left: boolean): false => {
    clearTimers();
    if (left) persist(true);
    else if (screen === "step") persist();
    run = null;
    screen = null;
    return false;
  };

  const swap = (): void => {
    showStreak = !showStreak;
    swapTimer.start(END_SWAP_MS, swap);
    show();
  };

  const finish = (r: rules.Run): void => {
    took = rules.took(r);
    streak = finished(r.routine.slot);
    persist(true);
    screen = "end";
    showStreak = false;
    burst = true;
    quietUntil = Date.now() + END_QUIET_MS;
    burstTimer.start(BURST_MS, () => {
      burst = false;
      show();
    });
    if (streak >= 2) swapTimer.start(END_SWAP_MS, swap);
    idleTimer.start(END_IDLE_MS, () => {
      putDown(false);
      home();
    });
    play("done");
    show(GREEN);
  };

  /** The step in hand is done: "Done!" for a moment, then the next step; after the last one, the end. */
  const tick = (r: rules.Run): void => {
    clearTimers();
    if (rules.tick(r, Date.now()) === "end") {
      finish(r);
      return;
    }
    screen = "ticked";
    play("tick");
    cardTimer.start(TICKED_MS, () => startStep(r, r.index + 1));
    show();
  };

  const pause = (r: rules.Run): void => {
    rules.togglePause(r, Date.now(), clock.align);
    if (r.pausedAt === null) clockSet += 1;
    watchClock();
    persist();
    show();
  };

  const adjust = (r: rules.Run, minutes: number): void => {
    if (!rules.adjust(r, minutes)) {
      limit(minutes);
      return;
    }
    clockSet += 1;
    watchClock();
    persistSoon();
    show();
  };

  const view = (r: rules.Run, index = r.index): StepView => ({
    routine: r.routine,
    index,
    budgets: r.budgets,
    spent: r.spent,
    // The display's clocks are counted by the BUSY Bar on its own clock.
    began: clock.toBar(r.began),
    due: r.due > 0 ? clock.toBar(r.due) : 0,
    level: rules.levelAt(r, Date.now()).level,
    pausedLeft: r.pausedAt === null ? null : r.due > 0 ? (r.due - r.pausedAt) / 1000 : 0,
    clock: clockSet,
  });

  /** The help line of a step: the wheel is named only where it changes the time, Back by what it does here. */
  const stepHelp = (r: rules.Run): Help => {
    const timed = r.due > 0;
    if (r.pausedAt !== null) return timed ? HELP.paused : HELP.pausedNoTimer;
    if (r.index === 0) return timed ? HELP.firstStep : HELP.firstStepNoTimer;
    return timed ? HELP.step : HELP.stepNoTimer;
  };

  /** One handler per screen: true while the routine stays in hand. */
  const onStep = (r: rules.Run, c: Control, quiet: boolean): boolean => {
    if (c.kind === "turn") adjust(r, c.delta);
    else if (c.button === "start" && !quiet) tick(r);
    else if (c.button === "ok") pause(r);
    else if (c.button === "back") {
      // Paused: back to the routines at once. The run is kept, offered again when this routine is picked.
      if (r.pausedAt !== null) return putDown(false);
      if (r.index === 0) return putDown(true);
      untick(r, r.index - 1);
    }
    return true;
  };

  const onTicked = (r: rules.Run, c: Control): boolean => {
    if (c.kind === "press" && c.button === "back") untick(r, r.index);
    else startStep(r, r.index + 1);
    return true;
  };

  const onResume = (r: rules.Run, c: Control): boolean => {
    if (c.kind !== "press") return true;
    // Back: not offered again, and the saved run keeps only which routine was last.
    if (c.button === "back") return putDown(true);
    // Its clock where it would be had the app stayed open.
    if (r.due > 0 && r.pausedAt === null) r.due = clock.align(r.due);
    showStep();
    return true;
  };

  return {
    get screen() {
      return screen;
    },

    offer(saved, routines) {
      const routine = routines.find((r) => r.slot === saved.slot);
      run = rules.fromSaved(saved, routine, Date.now(), RESUME_WITHIN_MS);
      screen = run === null ? null : "resume";
      return run !== null;
    },

    begin(routine) {
      run = rules.newRun(routine);
      startStep(run, 0);
    },

    control(held) {
      if (run === null) return false;
      const c = asPress(held);
      const quiet = Date.now() < quietUntil;
      switch (screen) {
        case "resume":
          return onResume(run, c);
        case "step":
          return onStep(run, c, quiet);
        case "ticked":
          return onTicked(run, c);
        case "end":
          return c.kind === "press" && !quiet ? putDown(false) : true;
        default:
          return false;
      }
    },

    frame() {
      const blink = led;
      led = undefined;
      if (run === null) return { elements: [] };
      let elements: Element[];
      if (screen === "resume") {
        elements = [...resumeFront(run.routine, run.index), ...runBack(view(run), HELP.resume)];
      } else if (screen === "end") {
        elements = [...endFront(took, streak, showStreak, burst), ...endBack(run.routine, took, streak)];
      } else if (screen === "ticked") {
        // The list already shows the next step as the one in hand.
        const next = run.routine.steps[run.index + 1];
        elements = [...tickedFront(next.name), ...runBack(view(run, run.index + 1), HELP.ticked)];
      } else {
        elements = [...stepFront(view(run)), ...runBack(view(run), stepHelp(run))];
      }
      return { elements, led: blink };
    },

    renamed(routines) {
      if (run === null) return;
      const slot = run.routine.slot;
      run.routine = routines.find((r) => r.slot === slot) ?? run.routine;
    },

    realigned() {
      if (run === null || screen !== "step" || run.due === 0 || run.pausedAt !== null) return;
      run.due = clock.align(run.due);
      clockSet += 1;
      watchClock();
      show();
    },

    resettled() {
      if (screen === "step") watchLate();
    },

    stop() {
      clearTimers();
      // A change still waiting to be saved is saved now.
      if (saveTimer.running) persist();
      saveTimer.cancel();
    },
  };
}
