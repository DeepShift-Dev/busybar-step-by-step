// The screen helper (src/screen.ts) against a stand-in bar, including firmware 1.5.1's refused clear: it answers
// 409 to DELETE /api/display/draw while a BUSY or custom timer runs.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { DisplayClearParams, DisplayDrawParams } from "@busy-app/busy-lib";
import { AWAY_X, createScreen, type DisplayClient, type Element } from "../src/screen.ts";

/** A bar that keeps what is drawn, by id; with `refuseClear`, every clear fails as 1.5.1's does during a timer. */
function fakeBar(refuseClear: boolean) {
  const drawn = new Map<string, Element>();
  let draws = 0;
  const client: DisplayClient = {
    async DisplayDraw(params: DisplayDrawParams) {
      draws += 1;
      for (const element of params.elements ?? []) drawn.set(element.id, element);
    },
    async DisplayClear(params: DisplayClearParams) {
      if (refuseClear) throw new Error("HTTP 409");
      if (params.element_ids === undefined) drawn.clear();
      else params.element_ids.forEach((id) => drawn.delete(id));
    },
  };
  /** The ids that can be seen: drawn and on the display. */
  const visible = () => [...drawn.values()].filter((element) => element.x >= 0).map((element) => element.id).sort();
  return { client, visible, draws: () => draws };
}

const label = (id: string, value: string): Element => ({ id, type: "text", text: value, font: "small", color: "#FFFFFFFF", x: 1, y: 1, align: "top_left" });
const settle = () => new Promise((done) => setTimeout(done, 20));

test("only changed elements are sent, and gone ones taken away", async () => {
  const bar = fakeBar(false);
  const screen = createScreen(bar.client, "app", () => undefined);
  screen.show([label("a", "1"), label("b", "2")]);
  await settle();
  screen.show([label("a", "1")]);
  await settle();
  assert.deepEqual(bar.visible(), ["a"]);
  assert.equal(bar.draws(), 2); // the first frame, then "b" sent away
  screen.close();
});

/** A bar that records each request in order: "draw" with the elements' ids and x, or "clear" with the ids. */
function loggingBar() {
  const log: string[] = [];
  const client: DisplayClient = {
    async DisplayDraw(params) {
      log.push(`draw ${(params.elements ?? []).map((element) => `${element.id}@${element.x}`).join(" ")}`);
    },
    async DisplayClear(params) {
      log.push(`clear ${(params.element_ids ?? ["all"]).join(" ")}`);
    },
  };
  return { client, log };
}

test("a screen changes in one request: the gone elements are sent off the display with the new ones, then cleared", async () => {
  const bar = loggingBar();
  const screen = createScreen(bar.client, "app", () => undefined);
  screen.show([label("a", "1"), label("b", "2")]);
  await settle();
  bar.log.length = 0;
  screen.show([label("a", "1"), label("c", "3")]);
  await settle();
  assert.deepEqual(bar.log, [`draw b@${AWAY_X} c@1`, "clear b"]);
  screen.close();
});

test("after a short Back the next frame is sent whole, with nothing cleared before it", async () => {
  const bar = loggingBar();
  const screen = createScreen(bar.client, "app", () => undefined);
  screen.show([label("a", "1"), label("b", "2")]);
  await settle();
  bar.log.length = 0;
  screen.reset();
  screen.show([label("a", "1"), label("c", "3")]);
  await settle();
  assert.deepEqual(bar.log, [`draw b@${AWAY_X} a@1 c@1`, "clear b"]);
  screen.close();
});

test("an element the bar will not clear is drawn off the display, and the app goes on", async () => {
  const bar = fakeBar(true);
  const errors: unknown[] = [];
  const screen = createScreen(bar.client, "app", (err) => errors.push(err));
  screen.show([label("a", "1"), label("b", "2")]);
  await settle();
  screen.show([label("a", "3")]);
  await settle();
  assert.deepEqual(bar.visible(), ["a"]);
  assert.equal(errors.length, 1);
  // Once hidden it is not cleared again with every frame, and it comes back when a frame has it.
  screen.show([label("a", "4")]);
  await settle();
  assert.equal(errors.length, 1);
  screen.show([label("a", "4"), label("b", "5")]);
  await settle();
  assert.deepEqual(bar.visible(), ["a", "b"]);
  screen.close();
});

test("after Back, with every clear refused, only the new frame is in sight", async () => {
  const bar = fakeBar(true);
  const screen = createScreen(bar.client, "app", () => undefined);
  screen.show([label("a", "1"), label("b", "2"), label("c", "3")]);
  await settle();
  screen.reset();
  screen.show([label("d", "4")]);
  await settle();
  assert.deepEqual(bar.visible(), ["d"]);
  screen.close();
});

test("a frame that fails is sent again a second later", async () => {
  let fail = true;
  const drawn: string[] = [];
  const client: DisplayClient = {
    async DisplayDraw(params) {
      if (fail) {
        fail = false;
        throw new Error("HTTP 409");
      }
      (params.elements ?? []).forEach((element) => drawn.push(element.id));
    },
    async DisplayClear() {
      throw new Error("HTTP 409");
    },
  };
  const screen = createScreen(client, "app", () => undefined);
  screen.show([label("a", "1")]);
  await new Promise((done) => setTimeout(done, 1100));
  assert.deepEqual(drawn, ["a"]);
  screen.close();
});
