// A routine in hand (src/runner.ts): Back undoes a tick while a step runs, and leaves at once while it is paused.
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { DESIGNS } from "../src/library.ts";
import type { Control } from "../src/input.ts";
import { routineOf } from "../src/routines.ts";
import { HELP } from "../src/back.ts";
import { REMIND_MS, createRunner, type Runner } from "../src/runner.ts";
import { loadRun } from "../src/store.ts";

// The BUSY Bar's localStorage, as a plain map.
const kept = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  },
});

const morning = routineOf(0, DESIGNS[0].plan);
const press = (button: "start" | "ok" | "back"): Control => ({ kind: "press", button });
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

let runner: Runner;
const limits: number[] = [];
const played: string[] = [];
let homes = 0;
let remindersOn = false;
beforeEach(() => {
  kept.clear();
  limits.length = 0;
  played.length = 0;
  homes = 0;
  remindersOn = false;
  runner = createRunner({
    clock: { toBar: (at) => at, align: (at) => at },
    play: (sound) => played.push(sound),
    redraw: () => undefined,
    limit: (delta) => limits.push(delta),
    home: () => (homes += 1),
    reminders: () => remindersOn,
  });
});
afterEach(() => runner.stop());

/** Begins Morning and ticks off its first step, so that the second is in hand. */
async function secondStep(): Promise<void> {
  runner.begin(morning);
  await wait(650); // past the moment Start is not taken after a step starts
  runner.control(press("start"));
  runner.control(press("ok")); // on "Done!": the next step now
  assert.equal(runner.screen, "step");
}

test("while a step runs, Back undoes the last tick", async () => {
  await secondStep();
  assert.equal(runner.control(press("back")), true);
  assert.equal(runner.screen, "step");
  assert.equal(loadRun()?.index, 0);
});

test("while a step is paused, Back leaves at once and the run is kept to be picked up", async () => {
  await secondStep();
  runner.control(press("ok"));
  assert.equal(runner.control(press("back")), false);
  assert.equal(runner.screen, null);
  const saved = loadRun();
  assert.ok(saved !== null);
  assert.equal(saved.done, false);
  assert.equal(saved.index, 1);
  assert.notEqual(saved.pausedAt, null);
  // Picked again, it is offered where it was left, still paused.
  assert.equal(runner.offer(saved, [morning]), true);
  assert.equal(runner.screen, "resume");
  runner.control(press("start"));
  assert.equal(runner.screen, "step");
  assert.deepEqual(help(), HELP.paused);
});

/** The two help lines on the back display now. */
const help = (): string[] =>
  ["b_help0", "b_help1"].map((id) => {
    const line = runner.frame().elements.find((element) => element.id === id);
    return line?.type === "text" ? line.text : "";
  });

test("the help lines name the wheel's minutes, and Back by what it does on the step", async () => {
  runner.begin(morning);
  assert.deepEqual(help(), HELP.firstStep);
  await secondStep();
  assert.deepEqual(help(), HELP.step);
});

test("a held button counts as a press on a step", async () => {
  runner.begin(morning);
  await wait(650);
  runner.control({ kind: "hold", button: "start" });
  assert.equal(runner.screen, "ticked");
});

test("a turn that would take a step under a minute is reported as a limit", () => {
  runner.begin(morning);
  for (let i = 0; i < 30; i += 1) runner.control({ kind: "turn", delta: -1 });
  assert.ok(limits.length > 0 && limits.every((delta) => delta < 0));
});

test("the resume card names OK as well as Start", async () => {
  await secondStep();
  runner.control(press("ok"));
  runner.control(press("back"));
  const saved = loadRun();
  assert.ok(saved !== null && runner.offer(saved, [morning]));
  assert.deepEqual(help(), HELP.resume);
});

test("the end goes back to the routines by itself after two minutes untouched", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const once = routineOf(0, [DESIGNS[0].plan[0]]);
  runner.begin(once);
  t.mock.timers.tick(650);
  runner.control(press("start"));
  assert.equal(runner.screen, "end");
  t.mock.timers.tick(119_000);
  assert.equal(homes, 0);
  t.mock.timers.tick(1_000);
  assert.equal(homes, 1);
  assert.equal(runner.screen, null);
});

/** Morning's first step, run until its time is up and then `over` ms more. */
function runOver(t: { mock: { timers: { tick(ms: number): void } } }, over: number): void {
  const seconds = morning.steps[0].seconds;
  t.mock.timers.tick(seconds * 1000 + over);
}

test("with Late reminder off, a step that runs over chimes once", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  runner.begin(morning);
  runOver(t, 3 * REMIND_MS + 1000);
  assert.deepEqual(played, ["late"]);
});

test("with Late reminder on, a step that runs over chimes softly every 3 minutes, and not while paused", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  remindersOn = true;
  runner.begin(morning);
  runOver(t, 1000);
  assert.deepEqual(played, ["late"]);
  t.mock.timers.tick(REMIND_MS);
  assert.deepEqual(played, ["late", "remind"]);
  runner.control(press("ok")); // paused: no reminders
  t.mock.timers.tick(2 * REMIND_MS);
  assert.deepEqual(played, ["late", "remind"]);
  runner.control(press("ok")); // going on: the next one comes on the same 3-minute rhythm
  t.mock.timers.tick(REMIND_MS);
  assert.deepEqual(played, ["late", "remind", "remind"]);
  runner.control(press("start")); // ticked off: they stop
  t.mock.timers.tick(2 * REMIND_MS);
  assert.equal(played.filter((sound) => sound === "remind").length, 2);
});

test("turning Late reminder on while a step is already over starts the reminders", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  runner.begin(morning);
  runOver(t, 1000);
  remindersOn = true;
  runner.resettled();
  t.mock.timers.tick(REMIND_MS);
  assert.deepEqual(played, ["late", "remind"]);
});
