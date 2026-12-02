// Every help line and first-launch card fits its room, measured with the BUSY Bar's own font widths (busy-lib's font
// maps): the back display has 140 px between its margin and the status bar, a card has 56 px beside its button picture.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BACK_WORDS, HELP, namingWords, wrapWords } from "../src/back.ts";
import { BUTTON_BLUE, advance } from "../src/buttons.ts";
import { editFront } from "../src/edit-front.ts";
import { HINTS, HINT_TEXTS, hintFront, menuFront } from "../src/front.ts";
import type { Element } from "../src/screen.ts";

/** Advance of each printable letter in a font, from busy-lib's font map. */
function widths(font: string): Map<string, number> {
  const path = new URL(`../node_modules/@busy-app/busy-lib/dist/Utils/font/maps/${font}.json`, import.meta.url);
  const raw = JSON.parse(readFileSync(path, "utf8")).fonts[font] as { runs: number[]; firstCode: number; fallback: number[] };
  const table = new Map<string, number>();
  let prev = raw.firstCode;
  const ranges: [number, number, number][] = [];
  for (let i = 0; i < raw.runs.length; i += 5) {
    const first = prev + raw.runs[i];
    const last = first + raw.runs[i + 1];
    ranges.push([first, last, raw.runs[i + 2]]);
    prev = last;
  }
  for (let code = 32; code < 127; code += 1) {
    const hit = ranges.find(([a, b]) => a <= code && code <= b);
    table.set(String.fromCharCode(code), hit ? hit[2] : raw.fallback[0]);
  }
  return table;
}

const SMALL = widths("small");
const width = (text: string): number => (text === "" ? 0 : [...text].reduce((sum, letter) => sum + (SMALL.get(letter) ?? 0), 0) - 1);

test("every help line fits the back display, in the shared format", () => {
  for (const [screen, lines] of Object.entries(HELP)) {
    for (const line of lines) {
      assert.ok(width(line) <= 140, `${screen}: "${line}" is ${width(line)} px`);
      if (line !== "") assert.match(line, /^[A-Z ]+: [A-Z ]+(   [A-Z ]+: [A-Z ]+)*$/, `${screen}: "${line}"`);
    }
    assert.match(lines[1], /BACK: /, `${screen} names Back`);
  }
});

test("in the editor, Back's line names the screen it goes to, and still fits", () => {
  for (const [screen, lines] of Object.entries(HELP)) {
    if (!lines[1].includes("BACK: BACK")) continue;
    for (const where of Object.values(BACK_WORDS)) {
      const line = lines[1].replace("BACK: BACK", `BACK: ${where}`);
      assert.ok(width(line) <= 140, `${screen}: "${line}" is ${width(line)} px`);
    }
  }
});

test("the naming page's lines fit, with a long address too", () => {
  for (const line of wrapWords(namingWords("192.168.100.200", 6))) assert.ok(width(line) <= 140, `"${line}" is ${width(line)} px`);
  assert.ok(wrapWords(namingWords("192.168.100.200", 6)).length <= 6);
  assert.ok(wrapWords(namingWords(null, 6)).length <= 6);
});

test("every first-launch card fits beside its button picture", () => {
  // From the words' column (TEXT_X, 15) to 1 px before the right edge.
  for (const [control, effect] of HINT_TEXTS) {
    assert.ok(width(control) <= 56 && width(effect) <= 56, `"${control}" ${width(control)} / "${effect}" ${width(effect)}`);
  }
});

test("the button words' advance table matches the font map", () => {
  for (let code = 32; code < 127; code += 1) {
    const letter = String.fromCharCode(code);
    assert.equal(advance(letter), SMALL.get(letter), `"${letter}"`);
  }
});

/** The text parts of a frame on one line (ids `id`, `id_1`...), left to right. */
const partsOf = (frame: Element[], id: string) =>
  frame
    .filter((element) => element.type === "text" && (element.id === id || element.id.startsWith(`${id}_`)))
    .map((element) => element as Element & { text: string; color: string; x: number })
    .sort((a, b) => a.x - b.x);

/** Checks a line drawn by buttonLine: control names in blue, the rest in `color`, the parts end to end, and its width. */
function checkLine(frame: Element[], id: string, value: string, color: string, room: number): void {
  const parts = partsOf(frame, id);
  assert.equal(parts.map((part) => part.text).join("").replace(/ /g, ""), value.replace(/ /g, ""), `"${value}"`);
  for (const part of parts) {
    const control = /^(Hold Start|Hold OK|Start\/Pause|Start|OK|Back|Turn)$/.test(part.text);
    assert.equal(part.color, control ? BUTTON_BLUE : color, `"${part.text}" in "${value}"`);
  }
  // Each part starts where the line's text before it ends, spaces included: no gap and no overlap.
  const start = parts[0].x - advance(value.match(/^ */)?.[0] ?? "");
  for (const part of parts) assert.equal(part.x, start + advance(value.slice(0, value.indexOf(part.text))), `"${part.text}" in "${value}"`);
  assert.ok(width(value) <= room, `"${value}" is ${width(value)} px`);
}

test("every tip card names its control in button blue, beside its picture", () => {
  assert.ok(HINTS.some((hint) => /Start/.test(hint.effect)));
  HINTS.forEach((hint, card) => {
    const frame = hintFront(card);
    checkLine(frame, "h0", hint.control, "#FFFFFFFF", 56);
    checkLine(frame, "h1", hint.effect, "#FFFFFFB0", 56);
  });
});

test("the menu's and the editor's hints and the confirm card name their controls in button blue", () => {
  checkLine(menuFront(null), "note", "Press Start", "#FFFFFFB0", 56);
  const confirm = editFront({ stage: "confirm", question: "Delete it?", cursor: 0, rows: [{ kind: "delete", icon: "dot", name: "Delete" }] } as never, null);
  checkLine(confirm, "note", "Start: yes  Back: no", "#FFFFFFB0", 70);
});
