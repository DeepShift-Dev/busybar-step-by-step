// What is saved and read back (src/store.ts and src/library.ts), and how it is written (src/words.ts).
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { cleanPlan, DESIGNS } from "../src/library.ts";
import { finished, forgetStreak, loadPlans, loadRun, nextStreak } from "../src/store.ts";
import { clock, minutesText, ordinal, plural, stillClock } from "../src/words.ts";

// The BUSY Bar's localStorage, as a plain map.
const kept = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  },
});
beforeEach(() => kept.clear());

test("a streak grows on the next day, holds on the same day and starts again after a gap", () => {
  assert.deepEqual(nextStreak(undefined, 100), { d: 100, n: 1 });
  assert.deepEqual(nextStreak({ d: 99, n: 4 }, 100), { d: 100, n: 5 });
  assert.deepEqual(nextStreak({ d: 100, n: 4 }, 100), { d: 100, n: 4 });
  assert.deepEqual(nextStreak({ d: 97, n: 4 }, 100), { d: 100, n: 1 });
});

test("a deleted routine's streak is forgotten; a broken saved streak is ignored", () => {
  kept.set("streaks", JSON.stringify({ 6: { d: 1, n: 9 }, 7: "nonsense" }));
  assert.equal(finished(7), 1);
  forgetStreak(6);
  assert.deepEqual(Object.keys(JSON.parse(kept.get("streaks") ?? "{}") as object), ["7"]);
});

test("plans keep only library steps and sane minutes; anything unreadable gives the design", () => {
  assert.deepEqual(cleanPlan([["teeth", 2.4], ["nope", 3], ["read", 999], "x"]), [["teeth", 2], ["read", 180]]);
  assert.equal(cleanPlan("nonsense"), null);
  kept.set("plans", "{not json");
  assert.deepEqual(loadPlans()[0], DESIGNS[0].plan);
});

test("a saved run that does not read right is not offered", () => {
  kept.set("run", JSON.stringify({ slot: 0, index: "two" }));
  assert.equal(loadRun(), null);
});

test("times and counts in words", () => {
  assert.equal(clock(75), "1:15");
  assert.equal(clock(3725), "1:02:05");
  assert.equal(stillClock(75), "01:15");
  assert.equal(minutesText(0), "no timer");
  assert.equal(plural(1, "step"), "1 step");
  assert.equal(plural(3, "day"), "3 days");
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21].map(ordinal), ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st"]);
});
