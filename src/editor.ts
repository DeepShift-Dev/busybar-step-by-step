// The editor: a routine is changed on the BUSY Bar itself, with steps taken only from the designed library.
// It holds no display or storage of its own: main.ts draws its view and saves what it hands back, so it can be
// tested outside the bar (tests/editor.test.ts).
//
//   The list     wheel: along the steps     OK: this step's options, or add a step     Start: move this step
//   Options      wheel: Minutes, Change, Move, Remove                                OK: do it
//   Group        wheel: through the groups of steps                                  OK: open the group
//   Step         wheel: through the group's steps                                    OK: on to its minutes
//   Minutes      wheel: more or less; 0 is a step without a timer                    OK: save
//   Move         wheel: earlier or later                                             Start or OK: put it down
//   Confirm      Start: yes                                                          Back: no
//   Naming       how to name a routine of one's own in the bar's web page            Back: back
//
// Back goes one screen back, undoing what that screen was changing; from the list it leaves the editor. A turn
// that goes no further (the fewest or most minutes, a step moved to an end) and a press that does nothing on the
// confirm are reported through `limit`, so the view can show it. A held button counts as a press: the editor has
// no holds.
import { DESIGNS, GROUPS, MAX_MINUTES, MAX_STEPS, libraryStep, type LibraryStep, type Plan } from "./library.ts";
import type { Control } from "./input.ts";
import { minutesText } from "./words.ts";

export type EditStage = "list" | "options" | "group" | "pick" | "minutes" | "move" | "confirm" | "naming";

/** What can be done with a step, in the order the wheel offers it. */
export const STEP_OPTIONS = ["Minutes", "Change", "Move", "Remove"] as const;

/** Up to this many minutes the wheel sets a step's time a minute at a time; past it, five at a time. */
const FINE_MINUTES = 10;
const COARSE_STEP = 5;

/** A row of the editor's list: a step, "Add a step", "Name routine", or "Reset routine" or "Delete routine". */
export interface EditRow {
  readonly kind: "step" | "add" | "name" | "reset" | "delete";
  readonly icon: string;
  readonly name: string;
  /** The step's time in words; empty for the other rows. */
  readonly side: string;
}

/** The editor, as the views need it. */
export interface EditView {
  readonly title: string;
  readonly rows: readonly EditRow[];
  readonly cursor: number;
  /** How many of the rows are steps. */
  readonly steps: number;
  readonly stage: EditStage;
  /** While a step's options are open: which of STEP_OPTIONS the wheel is on. */
  readonly option: number;
  /** While picking a group or a step, or setting minutes: what is offered now, and its place among how many. */
  readonly offer: { readonly icon: string; readonly name: string; readonly count: number; readonly at: number };
  /** What the confirm screen asks. */
  readonly question: string;
  /** For a routine of the person's own: its place among them (1 for My routine 1), which is its place in the names. */
  readonly place: number;
  /** The screen Back goes to: "menu" from the list, which leaves the editor. */
  readonly backTo: EditStage | "menu";
}

export interface Editor {
  open(slot: number, plan: Plan): void;
  /** Takes a control (a hold counts as a press: see asPress in input.ts); false once the editor has been left. */
  input(control: Control): boolean;
  view(): EditView;
}

type Entry = [id: string, minutes: number];

/** `at` moved by `delta` around a ring of `count` places. */
export function wrap(at: number, delta: number, count: number): number {
  return (((at + delta) % count) + count) % count;
}

/** A step's minutes one click of the wheel on: a minute at a time up to 10, then five at a time. */
export function nextMinutes(minutes: number, delta: number): number {
  const step = delta > 0 ? (minutes < FINE_MINUTES ? 1 : COARSE_STEP) : minutes <= FINE_MINUTES ? 1 : COARSE_STEP;
  return Math.max(0, Math.min(MAX_MINUTES, minutes + Math.sign(delta) * step));
}

function copy(plan: Plan): Entry[] {
  return plan.map(([id, minutes]): Entry => [id, minutes]);
}

/** Where a step is in the library: its group, and its place in the group. */
function locate(id: string): { group: number; at: number } {
  for (let group = 0; group < GROUPS.length; group += 1) {
    const at = GROUPS[group].steps.findIndex((step) => step.id === id);
    if (at >= 0) return { group, at };
  }
  return { group: 0, at: 0 };
}

/** The person's own routines, in order: a name typed in the web page goes to the one at its place. */
const CUSTOM_SLOTS = DESIGNS.map((design, slot) => (design.custom ? slot : -1)).filter((slot) => slot >= 0);

export function createEditor(
  save: (slot: number, plan: Plan) => void,
  nameOf: (slot: number) => string,
  limit: (delta: number) => void = () => undefined,
): Editor {
  let slot = 0;
  let plan: Entry[] = [];
  let cursor = 0;
  let stage: EditStage = "list";
  /** Whether the step being picked is a new one; else the one under the cursor is changed. */
  let adding = false;
  /** Which of the step's options the wheel is on. */
  let option = 0;
  /** Which group of the library is open or offered, and which of its steps is offered. */
  let group = 0;
  let choice = 0;
  let minutes = 0;
  /** The plan as it was when a step was picked up, and where that step was, to put back if the move is undone. */
  let before: Entry[] = [];
  let beforeAt = 0;
  /** The screens that led to this one, nearest last: where Back goes, one at a time. */
  let trail: EditStage[] = [];
  /** True once the routine was deleted: the editor has nothing left to show. */
  let gone = false;

  const offered = (): LibraryStep => {
    const steps = GROUPS[group].steps;
    return steps[Math.min(choice, steps.length - 1)];
  };

  /** Goes a screen deeper, remembering the way back. */
  const enter = (next: EditStage): void => {
    trail.push(stage);
    stage = next;
  };
  const back = (): void => {
    stage = trail.pop() ?? "list";
  };

  const rows = (): EditRow[] => {
    const list: EditRow[] = plan.map(([id, mins]) => {
      const step = libraryStep(id);
      return { kind: "step", icon: step?.icon ?? "dot", name: step?.name ?? id, side: minutesText(mins) };
    });
    if (plan.length < MAX_STEPS) list.push({ kind: "add", icon: "plus", name: "Add a step", side: "" });
    if (DESIGNS[slot].custom) {
      // A routine of the person's own is named in the bar's web page; it can be deleted once it has steps.
      list.push({ kind: "name", icon: "pencil", name: "Name routine", side: "" });
      if (plan.length > 0) list.push({ kind: "delete", icon: "cross", name: "Delete routine", side: "" });
    } else if (JSON.stringify(plan) !== JSON.stringify(DESIGNS[slot].plan)) {
      list.push({ kind: "reset", icon: "arrow", name: "Reset routine", side: "" });
    }
    return list;
  };

  const commit = (): void => save(slot, copy(plan));

  const toList = (at: number): void => {
    trail = [];
    stage = "list";
    cursor = Math.max(0, Math.min(at, rows().length - 1));
  };

  const pickUp = (): void => {
    before = copy(plan);
    beforeAt = cursor;
    enter("move");
  };

  const turn = (delta: number): void => {
    switch (stage) {
      case "list":
        cursor = wrap(cursor, delta, rows().length);
        break;
      case "options":
        option = wrap(option, delta, STEP_OPTIONS.length);
        break;
      case "group":
        group = wrap(group, delta, GROUPS.length);
        choice = 0;
        break;
      case "pick":
        choice = wrap(choice, delta, GROUPS[group].steps.length);
        break;
      case "minutes": {
        const next = nextMinutes(minutes, delta);
        if (next === minutes) limit(delta);
        minutes = next;
        break;
      }
      case "move": {
        const to = cursor + delta;
        if (to < 0 || to >= plan.length) {
          limit(delta);
          return;
        }
        [plan[cursor], plan[to]] = [plan[to], plan[cursor]];
        cursor = to;
        break;
      }
      case "confirm":
        // Only Start says yes and only Back says no: a turn changes nothing, and shows it.
        limit(delta);
        break;
      case "naming":
        limit(delta);
        break;
    }
  };

  const ok = (): void => {
    switch (stage) {
      case "list": {
        const row = rows()[cursor];
        if (row.kind === "reset" || row.kind === "delete") {
          enter("confirm");
        } else if (row.kind === "name") {
          enter("naming");
        } else if (row.kind === "add") {
          adding = true;
          // A new step is offered from the group of the last one, as the routine goes.
          group = plan.length > 0 ? locate(plan[plan.length - 1][0]).group : 0;
          choice = 0;
          enter("group");
        } else {
          adding = false;
          option = 0;
          enter("options");
        }
        break;
      }
      case "options": {
        const here = locate(plan[cursor][0]);
        group = here.group;
        choice = here.at;
        const chosen = STEP_OPTIONS[option];
        if (chosen === "Minutes") {
          minutes = plan[cursor][1];
          enter("minutes");
        } else if (chosen === "Change") {
          enter("group");
        } else if (chosen === "Move") {
          pickUp();
        } else {
          plan.splice(cursor, 1);
          commit();
          toList(cursor);
        }
        break;
      }
      case "group": {
        // The step being changed is where its own group opens; any other group opens at its first step.
        const here = adding ? null : locate(plan[cursor][0]);
        choice = here !== null && here.group === group ? here.at : 0;
        enter("pick");
        break;
      }
      case "pick":
        // The same step keeps its minutes; another one comes with its own.
        minutes = !adding && plan[cursor][0] === offered().id ? plan[cursor][1] : offered().minutes;
        enter("minutes");
        break;
      case "minutes": {
        const entry: Entry = [offered().id, minutes];
        if (adding) plan.push(entry);
        else plan[cursor] = entry;
        commit();
        toList(adding ? plan.length - 1 : cursor);
        break;
      }
      case "move":
        commit();
        toList(cursor);
        break;
      case "confirm":
      case "naming":
        // OK says neither yes nor no on the confirm, and there is nothing to choose on the naming page.
        limit(0);
        break;
    }
  };

  /** Yes on the confirm: the routine of the person's own is deleted, a designed one goes back to how it came. */
  const confirmed = (): void => {
    if (DESIGNS[slot].custom) {
      plan = [];
      commit();
      gone = true;
    } else {
      plan = copy(DESIGNS[slot].plan);
      commit();
      toList(0);
    }
  };

  return {
    open(which: number, from: Plan): void {
      slot = which;
      plan = copy(from);
      trail = [];
      stage = "list";
      cursor = 0;
      group = 0;
      choice = 0;
      gone = false;
    },

    input(control: Control): boolean {
      if (control.kind === "turn") {
        turn(control.delta);
      } else if (control.button === "ok") {
        ok();
      } else if (control.button === "start") {
        // Start/Pause picks a step up to move it, says yes on the confirm card, and everywhere else does OK's job.
        if (stage === "list" && rows()[cursor].kind === "step") pickUp();
        else if (stage === "confirm") confirmed();
        else ok();
      } else if (stage === "list") {
        return false;
      } else {
        // Back: one screen back, and what this screen was changing is as it was.
        if (stage === "move") {
          plan = before;
          cursor = beforeAt;
        }
        back();
      }
      return !gone;
    },

    view(): EditView {
      const list = rows();
      const at = Math.min(cursor, list.length - 1);
      const step = offered();
      return {
        title: nameOf(slot),
        rows: list,
        cursor: at,
        steps: plan.length,
        stage,
        option,
        offer:
          stage === "group"
            ? { icon: GROUPS[group].icon, name: GROUPS[group].name, count: GROUPS.length, at: group }
            : stage === "minutes"
              ? { icon: step.icon, name: minutesText(minutes), count: 0, at: 0 }
              : { icon: step.icon, name: step.name, count: GROUPS[group].steps.length, at: choice },
        question: list[at].kind === "delete" ? "Delete it?" : "Reset it?",
        place: CUSTOM_SLOTS.indexOf(slot) + 1,
        backTo: stage === "list" ? "menu" : (trail[trail.length - 1] ?? "list"),
      };
    },
  };
}
