// The on-bar editor (src/editor.ts), driven as a person would: wheel turns, presses and Back.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createEditor, nextMinutes, wrap } from "../src/editor.ts";
import { asPress, readControl } from "../src/input.ts";
import { DESIGNS, type Plan } from "../src/library.ts";
import { minutesText } from "../src/words.ts";

const BEDTIME = 3;
const CUSTOM = DESIGNS.findIndex((design) => design.custom);

function editing(slot: number) {
  const saved: Plan[] = [];
  const limits: number[] = [];
  const editor = createEditor((_slot, plan) => saved.push(plan), () => "Test", (delta) => limits.push(delta));
  editor.open(slot, DESIGNS[slot].plan);
  const press = (button: "ok" | "start" | "back") => editor.input({ kind: "press", button });
  const turn = (delta: 1 | -1, times = 1) => {
    for (let i = 0; i < times; i += 1) editor.input({ kind: "turn", delta });
  };
  return { editor, saved, limits, press, turn };
}

test("the wheel goes round, both ways", () => {
  assert.equal(wrap(0, -1, 4), 3);
  assert.equal(wrap(3, 1, 4), 0);
  assert.equal(wrap(1, -6, 4), 3);
});

test("minutes go one at a time up to 10, then five at a time", () => {
  assert.equal(nextMinutes(9, 1), 10);
  assert.equal(nextMinutes(10, 1), 15);
  assert.equal(nextMinutes(15, -1), 10);
  assert.equal(nextMinutes(10, -1), 9);
  assert.equal(nextMinutes(0, -1), 0);
  assert.equal(nextMinutes(180, 1), 180);
});

test("Back after changing a step to a small group's list does not lose the editor", () => {
  // Change Pyjamas (7th of its group), then add a step: Bedtime ends in a group of four steps.
  const { editor, press, turn } = editing(BEDTIME);
  turn(1, 2); // Pyjamas
  press("ok"); // its options
  turn(1); // Change
  press("ok"); // its group
  press("back");
  press("back"); // the list again
  turn(1, 4); // Add a step
  press("ok"); // the group of the last step: Evening
  press("back");
  assert.equal(editor.view().stage, "list");
  assert.equal(editor.view().rows[editor.view().cursor].kind, "add");
});

test("adding a step saves the routine with it at the end", () => {
  const { saved, press, turn } = editing(BEDTIME);
  turn(1, 6); // Add a step
  press("ok"); // the group of the last step: Evening
  press("ok"); // its first step: Tidy up
  press("ok"); // on to its minutes: 5
  press("ok"); // saved
  assert.deepEqual(saved.at(-1)?.at(-1), ["tidy", 5]);
});

test("a move can be undone with Back", () => {
  const { editor, saved, press, turn } = editing(BEDTIME);
  press("start"); // pick up the first step
  turn(1, 2);
  press("back");
  assert.equal(saved.length, 0);
  assert.equal(editor.view().rows[0].name, "Tidy up");
});

test("deleting a routine of your own asks first, then leaves the editor", () => {
  const { editor, saved, press, turn } = editing(CUSTOM);
  press("ok"); // the only row: Add a step
  press("ok"); // first group
  press("ok"); // first step
  press("ok"); // its minutes: saved
  turn(1, 3); // past Add a step and Name routine: Delete routine
  assert.equal(editor.view().rows[editor.view().cursor].kind, "delete");
  press("ok");
  assert.equal(editor.view().stage, "confirm");
  assert.equal(press("start"), false);
  assert.deepEqual(saved.at(-1), []);
});

test("on the confirm only Start says yes and only Back says no; OK and the wheel show they did nothing", () => {
  const { editor, saved, limits, press, turn } = editing(BEDTIME);
  press("ok"); // the first step's options
  turn(1, 3); // Remove
  press("ok");
  const rows = editor.view().rows;
  turn(-1); // the last row: Reset routine
  assert.equal(rows.at(-1)?.kind, "reset");
  press("ok");
  assert.equal(editor.view().stage, "confirm");
  press("ok");
  turn(1);
  assert.equal(editor.view().stage, "confirm");
  assert.equal(limits.length, 2);
  press("back");
  assert.equal(editor.view().stage, "list");
  const before = saved.length;
  press("ok");
  press("start");
  assert.equal(saved.length, before + 1);
  assert.deepEqual(saved.at(-1), DESIGNS[BEDTIME].plan);
});

test("a turn past the fewest or most minutes, or a step moved past an end, is reported as a limit", () => {
  const { editor, limits, press, turn } = editing(BEDTIME);
  press("ok"); // options: Minutes
  press("ok");
  assert.equal(editor.view().stage, "minutes");
  turn(-1, 40);
  assert.equal(editor.view().offer.name, minutesText(0));
  assert.ok(limits.length > 0 && limits.every((delta) => delta < 0));
  press("back");
  press("back");
  limits.length = 0;
  press("start"); // pick up the first step
  turn(-1);
  assert.deepEqual(limits, [-1]);
});

test("a held button counts as a press in the editor, and its repeats count for nothing", () => {
  const { editor } = editing(BEDTIME);
  // As main.ts feeds it: decoded by input.ts, a hold taken as a press.
  const feed = (action: string) => {
    const control = readControl({ key: "ok", action } as BusyInputEvent);
    if (control !== null) editor.input(asPress(control));
  };
  feed("long");
  assert.equal(editor.view().stage, "options");
  feed("repeat");
  assert.equal(editor.view().stage, "options");
});

test("Start/Pause does OK's job wherever it has none of its own, so every press shows", () => {
  const { editor, press, turn } = editing(BEDTIME);
  press("ok"); // the first step's options
  assert.equal(editor.view().stage, "options");
  const option = editor.view().option;
  press("start");
  assert.notEqual(editor.view().stage, "options", `Start did nothing on option ${option}`);
  press("back");
  press("back");
  assert.equal(editor.view().stage, "list");
  turn(-1); // from the first row round to the last: Add a step
  assert.equal(editor.view().rows[editor.view().cursor].kind, "add");
  press("start");
  assert.equal(editor.view().stage, "group");
});

test("a routine of your own has a Name row that tells where to type its name", () => {
  const { editor, press, turn } = editing(CUSTOM);
  turn(1); // Name routine
  assert.equal(editor.view().rows[editor.view().cursor].kind, "name");
  press("ok");
  assert.equal(editor.view().stage, "naming");
  assert.equal(editor.view().place, 1);
  press("back");
  assert.equal(editor.view().stage, "list");
});
