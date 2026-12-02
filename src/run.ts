// The rules of running a routine: when a step's clock turns amber and red, ticking a step off and undoing it,
// pausing, a minute more or less, and picking a run up again after the app was closed.
//
// No timers, no displays, no storage: every function takes the time `now` (ms since 1970 on the app's clock) and
// changes the run it is given, so the rules can be tested outside the BUSY Bar (tests/run.test.ts).
import type { Routine } from "./routines.ts";

const MINUTE = 60;
/** The clock turns amber a fifth of the step before its end, at least this many seconds before it ... */
const WARNING_MIN_S = 10;
/** ... and at most this many. */
const WARNING_MAX_S = 60;

/** How a step's time stands: plenty left, nearly up, or over. */
export type Level = "ok" | "soon" | "late";

/** A step as it stood when it was ticked off, so that Back can put it back as if it never had been. */
export interface StepState {
  began: number;
  /** 0 for a step without a timer. */
  due: number;
  pausedAt: number | null;
  /** The step's time in seconds, as changed with the wheel. */
  budget: number;
}

/** A routine being run. */
export interface Run {
  routine: Routine;
  index: number;
  /** Each step's time in seconds, as changed with the wheel. */
  budgets: number[];
  /** Seconds spent on each finished step. */
  spent: number[];
  /** Each finished step as it stood when it was ticked off. */
  undo: StepState[];
  /** When the running step began, moved on by every pause. */
  began: number;
  /** When its time is up; 0 for a step without a timer. */
  due: number;
  /** When it was paused; null while it runs. */
  pausedAt: number | null;
}

/** The run as it is saved: the routine by its slot, and when it was saved. */
export interface SavedRun extends Omit<Run, "routine"> {
  slot: number;
  at: number;
  /** True once the routine was finished or left: then it only says which routine was last. */
  done: boolean;
}

/**
 * Moves a moment to a whole second of the BUSY Bar's clock. The display counts its clocks in whole seconds of that
 * clock, so a clock that runs out on one shows each number for its full second (see skew.ts).
 */
export type Align = (at: number) => number;

export function newRun(routine: Routine): Run {
  return {
    routine,
    index: 0,
    budgets: routine.steps.map((step) => step.seconds),
    spent: [],
    undo: [],
    began: 0,
    due: 0,
    pausedAt: null,
  };
}

/** How many seconds before the end the clock turns amber: a fifth of the step, between 10 s and a minute. */
export function warningSeconds(budget: number): number {
  return Math.min(WARNING_MAX_S, Math.max(WARNING_MIN_S, Math.round(budget / 5)));
}

/** The running step's level now, and in how many ms it changes next (null when it will not by itself). */
export function levelAt(run: Run, now: number): { level: Level; changesIn: number | null } {
  if (run.due === 0) return { level: "ok", changesIn: null };
  const at = run.pausedAt ?? now;
  const left = run.due - at;
  const warn = warningSeconds(run.budgets[run.index]) * 1000;
  const paused = run.pausedAt !== null;
  if (left <= 0) return { level: "late", changesIn: null };
  if (left <= warn) return { level: "soon", changesIn: paused ? null : left };
  return { level: "ok", changesIn: paused ? null : left - warn };
}

/** Starts the step at `index` afresh, with its whole time. */
export function startStep(run: Run, index: number, now: number, align: Align): void {
  run.index = index;
  run.began = now;
  run.due = run.budgets[index] > 0 ? align(now + run.budgets[index] * 1000) : 0;
  run.pausedAt = null;
}

/** Ticks the running step off. Says whether there is a next step; the caller starts it. */
export function tick(run: Run, now: number): "next" | "end" {
  run.undo[run.index] = { began: run.began, due: run.due, pausedAt: run.pausedAt, budget: run.budgets[run.index] };
  run.spent[run.index] = Math.max(0, ((run.pausedAt ?? now) - run.began) / 1000);
  return run.index + 1 < run.routine.steps.length ? "next" : "end";
}

/**
 * Puts the step at `index` back as it stood when it was ticked off. Its clock kept running meanwhile, as if it had
 * never been ticked. False when it was never ticked (the caller starts it afresh).
 */
export function untick(run: Run, index: number): boolean {
  const was = run.undo[index];
  if (was === undefined) return false;
  run.index = index;
  run.began = was.began;
  run.due = was.due;
  run.pausedAt = was.pausedAt;
  run.budgets[index] = was.budget;
  run.spent.length = index;
  run.undo.length = index;
  return true;
}

/** Pauses the running step, or goes on with it: a pause moves its start and its end on by the time away. */
export function togglePause(run: Run, now: number, align: Align): void {
  if (run.pausedAt === null) {
    run.pausedAt = now;
    return;
  }
  const away = now - run.pausedAt;
  run.began += away;
  if (run.due > 0) run.due = align(run.due + away);
  run.pausedAt = null;
}

/** A minute more or less on the running step, never under a minute in all. False when nothing changed. */
export function adjust(run: Run, minutes: number): boolean {
  if (run.due === 0) return false;
  const budget = run.budgets[run.index] + minutes * MINUTE;
  if (budget < MINUTE) return false;
  run.budgets[run.index] = budget;
  run.due += minutes * MINUTE * 1000;
  return true;
}

/** Seconds spent on the whole routine. */
export function took(run: Run): number {
  return run.spent.reduce((sum, seconds) => sum + seconds, 0);
}

export function toSaved(run: Run, now: number, done: boolean): SavedRun {
  const { routine, ...rest } = run;
  // A run that is over only says which routine was last: nothing else of it is needed again.
  return done
    ? { ...rest, slot: routine.slot, at: now, done, budgets: [], spent: [], undo: [] }
    : { ...rest, slot: routine.slot, at: now, done };
}

/**
 * The saved run, ready to go on with, when it was left partway less than `within` ms ago and the routine still has
 * the same steps; otherwise null.
 */
export function fromSaved(saved: SavedRun, routine: Routine | undefined, now: number, within: number): Run | null {
  if (saved.done || routine === undefined || now - saved.at >= within) return null;
  const fits =
    saved.budgets.length === routine.steps.length &&
    saved.index >= 0 &&
    saved.index < routine.steps.length &&
    saved.undo.length <= saved.index;
  if (!fits) return null;
  return {
    routine,
    index: saved.index,
    budgets: saved.budgets.slice(),
    spent: saved.spent.slice(0, saved.index),
    undo: saved.undo.slice(),
    began: saved.began,
    due: saved.due,
    pausedAt: saved.pausedAt,
  };
}
