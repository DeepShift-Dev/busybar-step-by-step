// The first-launch tips (src/hints.ts): each control moves on one card and does nothing else, a turn counts once in
// 0.6 s, Back puts them away, and they count as seen only once shown to the end or put away.
import assert from "node:assert/strict";
import { test } from "node:test";
import { HINT_CARDS } from "../src/front.ts";
import { TURN_GUARD_MS, createHints } from "../src/hints.ts";

function tips() {
  let clock = 0;
  let seen = 0;
  const hints = createHints(() => undefined, () => (seen += 1), () => clock);
  return { hints, seen: () => seen, later: (ms: number) => (clock += ms) };
}

test("a press moves on one card; a turn counts once in 0.6 s", () => {
  const { hints, later } = tips();
  hints.start();
  hints.step(false);
  assert.equal(hints.card, 1);
  hints.step(true);
  assert.equal(hints.card, 1);
  later(TURN_GUARD_MS);
  hints.step(true);
  assert.equal(hints.card, 2);
  hints.stop();
});

test("the tips count as seen after the last card, or when Back puts them away, not when the app is left", () => {
  const shown = tips();
  shown.hints.start();
  for (let i = 0; i < HINT_CARDS; i += 1) shown.hints.step(false);
  assert.equal(shown.hints.card, -1);
  assert.equal(shown.seen(), 1);

  const putAway = tips();
  putAway.hints.start();
  putAway.hints.end();
  assert.equal(putAway.seen(), 1);

  const left = tips();
  left.hints.start();
  left.hints.stop();
  assert.equal(left.seen(), 0);
});
