// What the menu lists (src/menu.ts) and how a control is read (src/input.ts).
import assert from "node:assert/strict";
import { test } from "node:test";
import { readControl } from "../src/input.ts";
import { DESIGNS, type Plan } from "../src/library.ts";
import { freeSlot, menuEntries, menuIndex } from "../src/menu.ts";
import { routineOf } from "../src/routines.ts";

const routinesWith = (own: Record<number, Plan>) => DESIGNS.map((design, slot) => routineOf(slot, own[slot] ?? design.plan));
const FIRST_OWN = DESIGNS.findIndex((design) => design.custom);

test("the menu lists the designed routines, then New routine while there is room", () => {
  const menu = menuEntries(routinesWith({}));
  assert.equal(menu.length, FIRST_OWN + 1);
  assert.equal(menu.at(-1), null);
  assert.equal(freeSlot(routinesWith({})), FIRST_OWN);
});

test("a routine of your own shows once it has a step, and the next free slot moves on", () => {
  const routines = routinesWith({ [FIRST_OWN]: [["read", 15]] });
  const menu = menuEntries(routines);
  assert.equal(menuIndex(menu, FIRST_OWN), FIRST_OWN);
  assert.equal(freeSlot(routines), FIRST_OWN + 1);
});

test("with every slot of your own taken, New routine is gone", () => {
  const own: Record<number, Plan> = {};
  DESIGNS.forEach((design, slot) => {
    if (design.custom) own[slot] = [["read", 15]];
  });
  const menu = menuEntries(routinesWith(own));
  assert.equal(freeSlot(routinesWith(own)), -1);
  assert.equal(menu.includes(null), false);
});

test("whole presses and holds are read; the edges of a press are not", () => {
  assert.deepEqual(readControl({ key: "start", action: "short" } as BusyInputEvent), { kind: "press", button: "start" });
  assert.deepEqual(readControl({ key: "ok", action: "long" } as BusyInputEvent), { kind: "hold", button: "ok" });
  assert.deepEqual(readControl({ key: "encoder", action: "clockwise", delta: 1 } as BusyInputEvent), { kind: "turn", delta: 1 });
  assert.equal(readControl({ key: "ok", action: "press" } as BusyInputEvent), null);
});
