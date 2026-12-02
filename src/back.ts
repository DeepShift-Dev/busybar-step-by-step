// The back display (160x80, grey): the whole list the front shows one at a time. Every screen has a header with a
// rule under it, up to five rows, and two help lines naming every control that does something there, in the
// format all the apps share: Start/Pause first, then OK, then the wheel; holds and Back on the second line.
import type { EditRow, EditStage, EditView } from "./editor.ts";
import { DIM, FAINT, WHITE, rectangle, text } from "./elements.ts";
import type { MenuEntry, StepView } from "./front.ts";
import type { Routine } from "./routines.ts";
import type { Element } from "./screen.ts";
import { clock, minutesText, plural } from "./words.ts";

/** The right 12 px of the back display are the BUSY Bar's own status bar. */
const RIGHT = 144;
const LEFT = 4;
const HEADER_Y = 3;
const RULE_Y = 14;
/** The bottoms of the two help lines. */
const HELP_Y = [70, 79] as const;
const ROWS = 5;
const ROW_Y = 17;
const ROW_HEIGHT = 9;
/** Where a row's name starts, after its mark (">" the one in hand, "x" a step done). */
const NAME_X = 14;

/** A screen's two help lines: `CONTROL: ACTION` pairs, three spaces apart (tests/help.test.ts checks the widths). */
export type Help = readonly [string, string];

function header(name: string, side: string, help: Help): Element[] {
  return [
    text("b_title", name, "small", WHITE, LEFT, HEADER_Y, "top_left", "back"),
    text("b_side", side, "small", DIM, RIGHT, HEADER_Y, "top_right", "back"),
    rectangle("b_rule", LEFT, RULE_Y, RIGHT - LEFT, 1, FAINT, "back"),
    text("b_help0", help[0], "small", DIM, LEFT, HELP_Y[0], "bottom_left", "back"),
    text("b_help1", help[1], "small", DIM, LEFT, HELP_Y[1], "bottom_left", "back"),
  ];
}

/** Every help line of the app, by screen. */
export const HELP = {
  menu: ["START: GO   OK: GO   TURN: PICK", "HOLD OK: EDIT   BACK: LEAVE"],
  menuNew: ["START: NEW   OK: NEW   TURN: PICK", "HOLD OK: NEW   BACK: LEAVE"],
  menuEmpty: ["START: EDIT   OK: EDIT   TURN: PICK", "HOLD OK: EDIT   BACK: LEAVE"],
  tips: ["START: NEXT   OK: NEXT   TURN: NEXT", "BACK: END TIPS"],
  step: ["START: DONE   OK: PAUSE", "TURN: MINUTES   BACK: UNDO"],
  firstStep: ["START: DONE   OK: PAUSE", "TURN: MINUTES   BACK: CANCEL"],
  stepNoTimer: ["START: DONE   OK: PAUSE", "BACK: UNDO"],
  firstStepNoTimer: ["START: DONE   OK: PAUSE", "BACK: CANCEL"],
  paused: ["START: DONE   OK: GO ON", "TURN: MINUTES   BACK: LEAVE"],
  pausedNoTimer: ["START: DONE   OK: GO ON", "BACK: LEAVE"],
  ticked: ["START: NEXT   OK: NEXT   TURN: NEXT", "BACK: UNDO"],
  resume: ["START: GO ON   OK: GO ON", "BACK: FORGET IT"],
  end: ["START: ROUTINES   OK: ROUTINES", "BACK: ROUTINES"],
  // In the editor, "BACK: BACK" stands for one screen up: editBack names the screen (BACK_WORDS).
  editStep: ["START: MOVE   OK: OPTIONS", "TURN: STEP   BACK: BACK"],
  editAdd: ["START: ADD   OK: ADD", "TURN: STEP   BACK: BACK"],
  editName: ["START: NAME IT   OK: NAME IT", "TURN: STEP   BACK: BACK"],
  editReset: ["START: RESET   OK: RESET", "TURN: STEP   BACK: BACK"],
  editDelete: ["START: DELETE   OK: DELETE", "TURN: STEP   BACK: BACK"],
  options: ["START: DO IT   OK: DO IT", "TURN: OPTION   BACK: BACK"],
  group: ["START: OPEN   OK: OPEN", "TURN: GROUP   BACK: BACK"],
  pick: ["START: CHOOSE   OK: CHOOSE", "TURN: STEP   BACK: BACK"],
  minutes: ["START: SAVE   OK: SAVE", "TURN: MINUTES   BACK: CANCEL"],
  move: ["START: DROP   OK: DROP   TURN: MOVE", "BACK: CANCEL"],
  confirm: ["START: YES", "BACK: NO"],
  naming: ["", "BACK: BACK"],
} as const satisfies Record<string, Help>;

/** Where Back goes in the editor, in the help line's words ("BACK: LIST"). */
export const BACK_WORDS: Record<EditStage | "menu", string> = {
  menu: "ROUTINES",
  list: "LIST",
  options: "OPTIONS",
  group: "GROUPS",
  pick: "STEPS",
  minutes: "MINUTES",
  move: "LIST",
  confirm: "LIST",
  naming: "LIST",
};

/** The first of the rows shown, so that row `at` of `count` is in sight with what follows it. */
function firstRow(at: number, count: number): number {
  return Math.max(0, Math.min(at - 2, count - ROWS));
}

function row(place: number, mark: string, name: string, side: string, lit: boolean): Element[] {
  const y = ROW_Y + place * ROW_HEIGHT;
  const color = lit ? WHITE : DIM;
  return [
    text(`b_k${place}`, mark, "small", color, LEFT, y, "top_left", "back"),
    text(`b_n${place}`, name, "small", color, NAME_X, y, "top_left", "back"),
    text(`b_t${place}`, side, "small", color, RIGHT, y, "top_right", "back"),
  ];
}

/** The rows in sight around `at`, each laid out by `each`. */
function rows<T>(items: readonly T[], at: number, each: (item: T, index: number, place: number) => Element[]): Element[] {
  const first = firstRow(at, items.length);
  const out: Element[] = [];
  items.slice(first, first + ROWS).forEach((item, place) => out.push(...each(item, first + place, place)));
  return out;
}

/** A routine's length in words: its minutes, or its steps when none has a timer. */
function length(routine: Routine): string {
  return routine.total > 0 ? minutesText(Math.round(routine.total / 60)) : plural(routine.steps.length, "step");
}

/** The menu: every routine with its length, the chosen one lit. While the first-launch tips show, their help. */
export function menuBack(entries: readonly MenuEntry[], chosen: number, tips = false): Element[] {
  const count = entries.filter((entry) => entry !== null).length;
  const entry = entries[chosen];
  const help = tips ? HELP.tips : entry === null ? HELP.menuNew : entry.steps.length === 0 ? HELP.menuEmpty : HELP.menu;
  return [
    ...header("Step by Step", plural(count, "routine"), help),
    ...rows(entries, chosen, (routine, at, place) =>
      routine === null
        ? row(place, at === chosen ? ">" : "", "+ New routine", "", at === chosen)
        : row(place, at === chosen ? ">" : "", routine.name, length(routine), at === chosen),
    ),
  ];
}

/** A routine being run: its steps, the done ones with the time they took, the others with their planned time. */
export function runBack(step: StepView, help: Help): Element[] {
  const steps = step.routine.steps;
  return [
    ...header(step.routine.name, `step ${step.index + 1} of ${steps.length}`, help),
    ...rows(steps, step.index, (item, at, place) => {
      const done = at < step.index;
      const time = done ? clock(step.spent[at] ?? 0) : step.budgets[at] > 0 ? minutesText(step.budgets[at] / 60) : "-";
      return row(place, done ? "x" : at === step.index ? ">" : "", item.name, time, at === step.index);
    }),
  ];
}

/** The finished routine: how long it took, against the plan, and the streak. */
export function endBack(routine: Routine, took: number, streak: number): Element[] {
  const lines: [string, string][] = [["Took", clock(took)]];
  if (routine.total > 0) lines.push(["Planned", clock(routine.total)]);
  lines.push(["Streak", plural(streak, "day")]);
  return [
    ...header(routine.name, "done", HELP.end),
    ...rows(lines, 0, ([name, value], _at, place) => row(place, "", name, value, place === 0)),
  ];
}

const LIST_HELP: Record<EditRow["kind"], Help> = {
  step: HELP.editStep,
  add: HELP.editAdd,
  name: HELP.editName,
  reset: HELP.editReset,
  delete: HELP.editDelete,
};

const STAGE_HELP: Record<Exclude<EditStage, "list">, Help> = {
  options: HELP.options,
  group: HELP.group,
  pick: HELP.pick,
  minutes: HELP.minutes,
  move: HELP.move,
  confirm: HELP.confirm,
  naming: HELP.naming,
};

/** About this many letters of the small font fit across the back display. */
const WRAP = 28;

/** Words broken into lines of up to `room` letters. The back display does not wrap text by itself. */
export function wrapWords(words: string, room = WRAP): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of words.split(" ")) {
    if (line !== "" && line.length + 1 + word.length > room) {
      lines.push(line);
      line = word;
    } else {
      line = line === "" ? word : `${line} ${word}`;
    }
  }
  if (line !== "") lines.push(line);
  return lines;
}

/**
 * How to name a routine of one's own: the bar cannot type, so names are typed in its web page, at the bar's own
 * address when it is known. `place` is the routine's place among the person's own (1 for My routine 1).
 */
export function namingWords(address: string | null, place: number): string {
  const where = address === null ? "the BUSY Bar's web page" : address;
  return `In a browser, open ${where}, then Apps > Step by Step > Routine names. Names go in order, with commas: this routine's is name ${place}.`;
}

/** The editor: the routine as a list, with the row being edited lit. */
export function editBack(view: EditView, address: string | null): Element[] {
  const named = (help: Help): Help => [help[0], help[1].replace("BACK: BACK", `BACK: ${BACK_WORDS[view.backTo]}`)];
  if (view.stage === "naming") {
    const lines = wrapWords(namingWords(address, view.place)).slice(0, ROWS + 1);
    return [
      ...header(`Name ${view.title}`, "", named(HELP.naming)),
      ...lines.map((words, place) => text(`b_n${place}`, words, "small", place === 0 ? WHITE : DIM, LEFT, ROW_Y + place * ROW_HEIGHT, "top_left", "back")),
    ];
  }
  const help = view.stage === "list" ? LIST_HELP[view.rows[view.cursor].kind] : STAGE_HELP[view.stage];
  return [
    ...header(`Edit ${view.title}`, plural(view.steps, "step"), named(help)),
    ...rows(view.rows, view.cursor, (entry, at, place) =>
      row(place, at === view.cursor ? ">" : "", entry.kind === "add" ? `+ ${entry.name}` : entry.name, entry.side, at === view.cursor),
    ),
  ];
}
