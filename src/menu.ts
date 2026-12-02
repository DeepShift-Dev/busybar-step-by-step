// What the menu lists: the designed routines, the person's own that have steps, and "New routine" while there is
// room for another. Pure functions, tested in tests/menu.test.ts.
import type { MenuEntry } from "./front.ts";
import { DESIGNS } from "./library.ts";
import type { Routine } from "./routines.ts";

/** The slot of the first routine of the person's own that is still empty; -1 when all are taken. */
export function freeSlot(routines: readonly Routine[]): number {
  return routines.findIndex((routine) => DESIGNS[routine.slot].custom && routine.steps.length === 0);
}

export function menuEntries(routines: readonly Routine[]): MenuEntry[] {
  const list: MenuEntry[] = routines.filter((routine) => !DESIGNS[routine.slot].custom || routine.steps.length > 0);
  if (freeSlot(routines) >= 0) list.push(null);
  return list;
}

/** Where a routine is in the menu; -1 when it is not there. */
export function menuIndex(entries: readonly MenuEntry[], slot: number): number {
  return entries.findIndex((entry) => entry !== null && entry.slot === slot);
}
