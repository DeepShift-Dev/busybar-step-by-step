// The front display (72x16) while routines are chosen and run. It always reads the same way: an animated icon on
// the left, what it is about on the top line, how it stands on the bottom line.
import {
  AMBER,
  BOTTOM_Y,
  FAINT,
  GOLD,
  GREEN,
  RED,
  SOFT,
  TEXT_X,
  TOP_Y,
  WHITE,
  WIDTH,
  heading,
  icon,
  note,
  rectangle,
  squares,
  text,
  title,
} from "./elements.ts";
import { buttonLine, buttonPicture, type Button } from "./buttons.ts";
import type { Routine } from "./routines.ts";
import type { Level } from "./run.ts";
import type { Element } from "./screen.ts";
import { clock, plural, stillClock } from "./words.ts";

/** Width of the "+" before a clock that counts time over. */
const PLUS_WIDTH = 6;
/** The gold of "All done!" while the stars fall over it. */
const GOLD_DIMMED = "#FFD04058";

/** A row of the menu: a routine, or null for "New routine". */
export type MenuEntry = Routine | null;

/** A running step, as the views need it. Times are ms since 1970 on the BUSY Bar's own clock. */
export interface StepView {
  readonly routine: Routine;
  readonly index: number;
  /** Each step's time in seconds, as changed with the wheel. */
  readonly budgets: readonly number[];
  /** Seconds spent on each finished step. */
  readonly spent: readonly number[];
  readonly began: number;
  /** 0 for a step without a timer. */
  readonly due: number;
  readonly level: Level;
  /** Seconds left on the clock while paused (below 0 when over); null while running. */
  readonly pausedLeft: number | null;
  /** Goes up whenever the clock is set anew: a step begins, goes on after a pause, or gets a minute more or less. */
  readonly clock: number;
}

/** The menu: one routine at a time, with how long it is; after the last one, the way to make another. */
export function menuFront(routine: MenuEntry): Element[] {
  if (routine === null) return [icon("plus"), title("New routine", GREEN), ...buttonLine("note", "Press Start", SOFT, TEXT_X, BOTTOM_Y, "bottom_left")];
  // A designed routine whose steps were all removed: Start opens the editor instead.
  if (routine.steps.length === 0) return [icon(routine.icon), title(routine.name, WHITE), ...buttonLine("note", "Start to edit", AMBER, TEXT_X, BOTTOM_Y, "bottom_left")];
  const minutes = Math.round(routine.total / 60);
  const length = plural(routine.steps.length, "step");
  return [icon(routine.icon), title(routine.name, WHITE), note(minutes > 0 ? `${length}  ${minutes} min` : length)];
}

/** A step being done: its icon and name, its clock, and where it stands in the routine. */
export function stepFront(step: StepView): Element[] {
  const current = step.routine.steps[step.index];
  const frame: Element[] = [icon(current.icon), heading(current.name)];
  if (step.pausedLeft !== null) {
    // The whole line is the pause's: the squares come back with the clock.
    if (step.due === 0) frame.push(note("Paused", AMBER));
    else if (step.pausedLeft < 0) frame.push(note(`Paused +${stillClock(-step.pausedLeft)}`, RED));
    else frame.push(note(`Paused ${stillClock(step.pausedLeft)}`, AMBER));
    return frame;
  }
  frame.push(...stepClock(step));
  const done = (i: number): string => (i < step.index ? GREEN : i === step.index ? WHITE : FAINT);
  return [...frame, ...squares(step.routine.steps.length, done)];
}

/**
 * The step's clock, counted by the BUSY Bar itself: down to the end, then up from it in red after a "+"; a step
 * without a timer counts up from its start. The BUSY Bar repaints a countdown only on its own tick, so a clock set
 * anew goes under the other of two ids: a new element is drawn at once.
 */
function stepClock(step: StepView): Element[] {
  const id = `time${step.clock % 2}`;
  const base = { id, type: "countdown", show_hours: "when_non_zero", y: BOTTOM_Y, align: "bottom_left" } as const;
  if (step.due === 0) {
    return [{ ...base, timestamp: String(Math.round(step.began / 1000)), direction: "time_since", color: SOFT, x: TEXT_X }];
  }
  const timestamp = String(Math.round(step.due / 1000));
  if (step.level === "late") {
    return [
      text("plus", "+", "small", RED, TEXT_X, BOTTOM_Y, "bottom_left"),
      { ...base, timestamp, direction: "time_since", color: RED, x: TEXT_X + PLUS_WIDTH },
    ];
  }
  return [{ ...base, timestamp, direction: "time_left", color: step.level === "soon" ? AMBER : GREEN, x: TEXT_X }];
}

/** A step just ticked off, and what comes next. */
export function tickedFront(next: string): Element[] {
  return [icon("check"), title("Done!", GREEN), note(`Next: ${next}`)];
}

/**
 * The routine finished: how long it took, and in turn with it a streak of two days or more. With `burst`, a shower
 * of stars plays once over the whole display as it begins.
 */
export function endFront(took: number, streak: number, showStreak: boolean, burst: boolean): Element[] {
  const line = showStreak && streak >= 2 ? `${streak} days in a row` : `Took ${clock(took)}`;
  // A one-time moment: the stars fall over everything, dimmed under them, then it comes back to full strength.
  // Text draws over rectangles on the BUSY Bar, so the words are dimmed by their own colour, the star by a veil.
  const frame = [icon("star"), title("All done!", burst ? GOLD_DIMMED : GOLD), note(line, burst ? FAINT : SOFT)];
  if (burst) {
    frame.push({ ...rectangle("dim", 0, 0, WIDTH, 16, "#000000B0"), z_index: 1 });
    frame.push({
      id: "burst",
      type: "animation",
      path: "animations/burst.anim",
      loop: false,
      section: "default",
      x: 0,
      y: 0,
      align: "top_left",
      z_index: 2,
    });
  }
  return frame;
}

/** A routine left partway, offered again when the app starts; the back display lists where it stands. */
export function resumeFront(routine: Routine, index: number): Element[] {
  return [icon(routine.icon), title(routine.name, WHITE), note(`Resume step ${index + 1}`, GREEN)];
}

/** The first-launch cards: the button's picture on the left, then the control and what it does beside it. */
export const HINTS: readonly { readonly button: Button; readonly control: string; readonly effect: string }[] = [
  { button: "turn", control: "Turn", effect: "pick a routine" },
  { button: "start", control: "Start", effect: "to begin" },
  { button: "start", control: "Step done?", effect: "Start ticks it" },
  { button: "ok", control: "Press OK", effect: "to pause" },
  { button: "back", control: "Back", effect: "undo a tick" },
  { button: "hold", control: "Hold OK", effect: "to edit" },
];

/** The cards' words, two lines each: the tests measure them against the room beside the picture. */
export const HINT_TEXTS: readonly (readonly [string, string])[] = HINTS.map((hint) => [hint.control, hint.effect]);

export const HINT_CARDS = HINTS.length;

export function hintFront(card: number): Element[] {
  const hint = HINTS[card] ?? HINTS[0];
  return [
    buttonPicture(hint.button),
    ...buttonLine("h0", hint.control, WHITE, TEXT_X, TOP_Y, "top_left"),
    ...buttonLine("h1", hint.effect, SOFT, TEXT_X, BOTTOM_Y, "bottom_left"),
  ];
}
