// The rules of a run (src/run.ts): clock colours, ticking off and undoing, pausing, minutes, picking a run up again.
import assert from "node:assert/strict";
import { test } from "node:test";
import { routineOf } from "../src/routines.ts";
import * as rules from "../src/run.ts";

const exact: rules.Align = (at) => at;
// Morning as designed: Get dressed 5, Breakfast 15, Brush teeth 2, Pack bag 3, Shoes on 2 (minutes).
const morning = routineOf(0, [["dress", 5], ["bfast", 15], ["teeth", 2], ["bag", 3], ["shoes", 2]]);
const started = (now = 0): rules.Run => {
  const run = rules.newRun(morning);
  rules.startStep(run, 0, now, exact);
  return run;
};

test("the clock turns amber a fifth of the step before its end, between 10 s and a minute", () => {
  assert.equal(rules.warningSeconds(30), 10);
  assert.equal(rules.warningSeconds(300), 60);
  assert.equal(rules.warningSeconds(120), 24);
  assert.equal(rules.warningSeconds(3600), 60);
});

test("a step is ok, then soon, then late, and says when that changes", () => {
  const run = started(); // five minutes, amber for the last 60 s
  assert.deepEqual(rules.levelAt(run, 0), { level: "ok", changesIn: 240_000 });
  assert.deepEqual(rules.levelAt(run, 250_000), { level: "soon", changesIn: 50_000 });
  assert.deepEqual(rules.levelAt(run, 300_000), { level: "late", changesIn: null });
});

test("a paused step keeps its level and wakes nobody", () => {
  const run = started();
  rules.togglePause(run, 250_000, exact);
  assert.deepEqual(rules.levelAt(run, 999_000), { level: "soon", changesIn: null });
});

test("going on after a pause moves the step's end by the time away", () => {
  const run = started();
  rules.togglePause(run, 100_000, exact);
  rules.togglePause(run, 160_000, exact);
  assert.equal(run.due, 360_000);
  assert.equal(run.began, 60_000);
});

test("ticking off records the time spent and says what comes next", () => {
  const run = started();
  assert.equal(rules.tick(run, 90_000), "next");
  assert.deepEqual(run.spent, [90]);
  rules.startStep(run, 4, 100_000, exact);
  assert.equal(rules.tick(run, 160_000), "end");
});

test("undo puts a ticked step back as if it had never been ticked", () => {
  const run = started();
  rules.tick(run, 90_000);
  rules.startStep(run, 1, 91_000, exact);
  assert.equal(rules.untick(run, 0), true);
  assert.equal(run.index, 0);
  assert.equal(run.due, 300_000); // its clock kept running
  assert.deepEqual(run.spent, []);
  assert.deepEqual(run.undo, []);
  assert.equal(rules.untick(run, 0), false); // never ticked now: the caller starts it afresh
});

test("a minute more or less, never under a minute, and not on a step without a timer", () => {
  const run = started();
  assert.equal(rules.adjust(run, 1), true);
  assert.equal(run.budgets[0], 360);
  assert.equal(run.due, 360_000);
  run.budgets[0] = 60;
  assert.equal(rules.adjust(run, -1), false);
  const out = rules.newRun(routineOf(1, [["keys", 0]]));
  rules.startStep(out, 0, 0, exact);
  assert.equal(out.due, 0);
  assert.equal(rules.adjust(out, 1), false);
});

test("the time taken is the sum of the steps", () => {
  const run = started();
  run.spent = [61, 300, 120.5];
  assert.equal(rules.took(run), 481.5);
});

test("a run left partway is offered again only while it is recent and still fits its routine", () => {
  const run = started();
  rules.tick(run, 30_000);
  rules.startStep(run, 1, 31_000, exact);
  const saved = rules.toSaved(run, 40_000, false);
  const hour = 3_600_000;
  assert.equal(rules.fromSaved(saved, morning, 40_000 + hour, 2 * hour)?.index, 1);
  assert.equal(rules.fromSaved(saved, morning, 40_000 + 3 * hour, 2 * hour), null);
  assert.equal(rules.fromSaved(saved, undefined, 40_000, 2 * hour), null);
  const shorter = routineOf(0, [["dress", 5]]);
  assert.equal(rules.fromSaved(saved, shorter, 40_000, 2 * hour), null);
  assert.equal(rules.fromSaved(rules.toSaved(run, 40_000, true), morning, 40_000, 2 * hour), null);
});
