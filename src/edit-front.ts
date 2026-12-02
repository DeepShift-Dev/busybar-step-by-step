// The editor on the front display: the step or choice the wheel is on, and what pressing will do.
import { buttonLine } from "./buttons.ts";
import { STEP_OPTIONS, type EditView } from "./editor.ts";
import { AMBER, BOTTOM_Y, DIM, FAINT, GREEN, RED, SOFT, TEXT_X, TOP_Y, WHITE, heading, icon, note, squares, text } from "./elements.ts";
import type { Element } from "./screen.ts";
import { ordinal } from "./words.ts";

/** Room for the bottom line when the progress squares sit beside it. */
const ROOM_BESIDE_FOUR = 38;
const ROOM_BESIDE_TWELVE = 30;
/** While a group or a step is picked, the squares sit on the top line: the name below may need the whole width. */
const SQUARES_ON_TOP = 2;
/** The bottom of the small caption above a value. */
const CAPTION_Y = 6;

/** One square per choice, the one the wheel is on lit in `color`. */
function choices(count: number, at: number, color: string, y?: number): Element[] {
  return squares(count, (i) => (i === at ? color : FAINT), y);
}

/** A small word over a value: what the wheel is changing now. */
function setting(word: string, value: string): Element[] {
  return [text("cap", word, "tiny", DIM, TEXT_X, CAPTION_Y, "bottom_left"), note(value, AMBER)];
}

export function editFront(view: EditView, address: string | null): Element[] {
  const row = view.rows[view.cursor];
  switch (view.stage) {
    case "options": {
      const option = STEP_OPTIONS[view.option];
      const color = option === "Remove" ? RED : AMBER;
      return [icon(row.icon), heading(row.name), note(option, color, ROOM_BESIDE_FOUR), ...choices(STEP_OPTIONS.length, view.option, color)];
    }
    case "group":
      return [icon(view.offer.icon), ...setting("GROUP", view.offer.name), ...choices(view.offer.count, view.offer.at, AMBER, SQUARES_ON_TOP)];
    case "pick":
      return [icon(view.offer.icon), ...setting("STEP", view.offer.name), ...choices(view.offer.count, view.offer.at, AMBER, SQUARES_ON_TOP)];
    case "minutes":
      return [icon(view.offer.icon), ...setting("MINUTES", view.offer.name)];
    case "move":
      return [icon(row.icon), ...setting("MOVE", `${ordinal(view.cursor + 1)} of ${view.steps}`), ...choices(view.steps, view.cursor, AMBER)];
    case "confirm":
      // The whole width, with no picture: the answer needs the room.
      return [
        text("name", view.question, "small", row.kind === "delete" ? RED : AMBER, 1, TOP_Y),
        ...buttonLine("note", "Start: yes  Back: no", SOFT, 1, BOTTOM_Y, "bottom_left"),
      ];
    case "naming":
      // The bar cannot type: the name is typed in its web page, at its own address when it is known.
      return address === null
        ? [icon(row.icon), heading("Name it in"), note("the web page", AMBER)]
        : [icon(row.icon), heading("Name it at"), note(address, AMBER)];
    case "list":
      if (row.kind === "step") {
        return [icon(row.icon), heading(row.name), note(row.side, SOFT, ROOM_BESIDE_TWELVE), ...choices(view.steps, view.cursor, WHITE)];
      }
      return [icon(row.icon), heading(row.name, row.kind === "add" ? GREEN : row.kind === "delete" ? RED : AMBER), ...buttonLine("note", "Press OK", SOFT, TEXT_X, BOTTOM_Y, "bottom_left")];
  }
}
