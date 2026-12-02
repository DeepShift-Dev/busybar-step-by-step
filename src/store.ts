// What the app remembers between launches: the routines as edited, each one's streak of days, the routine being
// run (to pick it up again), and whether the first launch's hint was shown.
//
// One rule for the whole file: nothing here throws. A value that is missing or does not read right gives its
// default; a write the flash refuses is reported (see reportSaveErrors) and the app goes on without it. Values are
// written only when they change: each write rewrites the bar's flash.
import { DESIGNS, cleanPlan, type Plan } from "./library.ts";
import type { SavedRun, StepState } from "./run.ts";

const PLANS = "plans";
const STREAKS = "streaks";
const HINT = "hint";
const RUN = "run";
const DAY_MS = 86_400_000;

/** A routine's streak: the last day it was finished, as days since 1970 in local time, and how many in a row. */
export interface Streak {
  d: number;
  n: number;
}

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const isTime = (value: unknown): value is number | null => value === null || isNumber(value);
const isNumbers = (value: unknown): value is number[] => Array.isArray(value) && value.every(isNumber);
const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object";

function isStreak(value: unknown): value is Streak {
  return isRecord(value) && isNumber(value.d) && isNumber(value.n) && value.n >= 1;
}

function isStepState(value: unknown): value is StepState {
  return isRecord(value) && isNumber(value.began) && isNumber(value.due) && isTime(value.pausedAt) && isNumber(value.budget);
}

function isSavedRun(value: unknown): value is SavedRun {
  return (
    isRecord(value) &&
    isNumber(value.slot) &&
    isNumber(value.index) &&
    isNumber(value.began) &&
    isNumber(value.due) &&
    isTime(value.pausedAt) &&
    isNumbers(value.budgets) &&
    isNumbers(value.spent) &&
    Array.isArray(value.undo) &&
    value.undo.every(isStepState) &&
    isNumber(value.at) &&
    typeof value.done === "boolean"
  );
}

let report: (err: unknown) => void = (err) => console.error(err);

/** Where refused writes are reported; the app's own reporter, with its prefix, once it starts. */
export function reportSaveErrors(to: (err: unknown) => void): void {
  report = to;
}

/** The value saved under `key`, parsed; null when there is none or it is not JSON. */
function read(key: string): unknown {
  try {
    const text = localStorage.getItem(key);
    return text === null ? null : (JSON.parse(text) as unknown);
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
  } catch (err) {
    report(err);
  }
}

/** Today as days since 1970, counted in local time. */
export function today(now = new Date()): number {
  return Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY_MS);
}

/** A routine finished on `day`: one more when the day before was the last, the same when that day already counted. */
export function nextStreak(before: Streak | undefined, day: number): Streak {
  if (before === undefined) return { d: day, n: 1 };
  if (before.d === day) return before;
  return { d: day, n: before.d === day - 1 ? before.n + 1 : 1 };
}

function loadStreaks(): Record<string, Streak> {
  const saved = read(STREAKS);
  const streaks: Record<string, Streak> = {};
  if (isRecord(saved)) {
    for (const slot of Object.keys(saved)) {
      const streak = saved[slot];
      if (isStreak(streak)) streaks[slot] = streak;
    }
  }
  return streaks;
}

/** Counts a finished routine, and gives its streak of days. */
export function finished(slot: number): number {
  const streaks = loadStreaks();
  const streak = nextStreak(streaks[String(slot)], today());
  streaks[String(slot)] = streak;
  write(STREAKS, streaks);
  return streak.n;
}

/** Forgets a routine's streak: a deleted routine's slot may hold another one later. */
export function forgetStreak(slot: number): void {
  const streaks = loadStreaks();
  if (streaks[String(slot)] === undefined) return;
  delete streaks[String(slot)];
  write(STREAKS, streaks);
}

export function hintSeen(): boolean {
  return read(HINT) !== null;
}

export function markHintSeen(): void {
  write(HINT, 1);
}

/** Every routine's plan: the edited one where there is one, else the designed one. */
export function loadPlans(): Plan[] {
  const saved = read(PLANS);
  const edited = isRecord(saved) ? saved : {};
  return DESIGNS.map((design, slot) => cleanPlan(edited[String(slot)]) ?? design.plan);
}

/** Saves the plans that differ from their design; a routine put back to its design takes no room. */
export function savePlans(plans: readonly Plan[]): void {
  const edited: Record<string, Plan> = {};
  plans.forEach((plan, slot) => {
    if (JSON.stringify(plan) !== JSON.stringify(DESIGNS[slot].plan)) edited[String(slot)] = plan;
  });
  write(PLANS, edited);
}

/** The routine being run or last run; null when there is none or it does not read right. */
export function loadRun(): SavedRun | null {
  const saved = read(RUN);
  return isSavedRun(saved) ? saved : null;
}

export function saveRun(run: SavedRun): void {
  write(RUN, run);
}
