// The building blocks of every screen: the palette, where things sit on the front display, and the makers of
// display elements. front.ts, edit-front.ts and back.ts lay the screens out from these.
import type { Element } from "./screen.ts";

/** Which display an element is on: the front one unless it says "back". */
export type Display = "front" | "back";

/** The display field of an element: left out for the front display, as the BUSY Bar defaults to it. */
const on = (display: Display): { display?: "back" } => (display === "back" ? { display } : {});

// The palette: white for what is read, softer whites for what matters less, and a colour for each state.
export const WHITE = "#FFFFFFFF";
export const SOFT = "#FFFFFFB0";
export const DIM = "#FFFFFF70";
export const FAINT = "#FFFFFF38";
/** Plenty of time, a step done, something to add. */
export const GREEN = "#40E070FF";
/** Nearly up, paused, what the wheel is changing. */
export const AMBER = "#FFB020FF";
/** Over time, removing or deleting. */
export const RED = "#FF4040FF";
/** The routine finished. */
export const GOLD = "#FFD040FF";

/** The front display: 72x16, an icon on the left, two lines of text beside it. */
export const WIDTH = 72;
export const TEXT_X = 15;
/** The top line's y; the bottom line is aligned to its bottom at BOTTOM_Y. */
export const TOP_Y = -1;
export const BOTTOM_Y = 17;
/** The progress squares' top row, in the bottom right corner. */
export const SQUARES_Y = 11;
const SQUARE_HEIGHT = 3;

/** Long lines scroll by themselves on the BUSY Bar: this fast, after this long, and again after this long (ms). */
const SCROLL = { scroll_rate: 900, scroll_start_delay: 900, scroll_repeat_delay: 1500 } as const;

export function text(
  id: string,
  value: string,
  font: "tiny" | "small",
  color: string,
  x: number,
  y: number,
  align: "top_left" | "top_right" | "bottom_left" = "top_left",
  display: Display = "front",
): Element {
  return { id, type: "text", ...on(display), text: value, font, color, x, y, align };
}

/** A filled rectangle without a border. */
export function rectangle(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  color: string,
  display: Display = "front",
): Element {
  return { id, type: "rectangle", ...on(display), x, y, width, height, fill: "solid", fill_colors: [color], border_width: 0, align: "top_left" };
}

/** A text beside the icon that may be longer than its room: the BUSY Bar scrolls it by itself when it is. */
export function line(
  id: string,
  value: string,
  font: "small" | "normal",
  color: string,
  y: number,
  align: "top_left" | "bottom_left",
  room = WIDTH - TEXT_X - 1,
): Element {
  return { id, type: "text", text: value, font, color, x: TEXT_X, y, align, width: room, ...SCROLL };
}

/** An animated icon from src/animations, in the top left corner. */
export function icon(name: string): Element {
  return { id: "icon", type: "animation", path: `animations/${name}.anim`, loop: true, section: "default", x: 1, y: 1, align: "top_left" };
}

/** The top line as a title, a size up from the rest. The designed names all fit; a longer one of the person's own scrolls. */
export function title(value: string, color: string): Element {
  return line("name", value, "normal", color, TOP_Y - 1, "top_left", WIDTH - TEXT_X);
}

/** The top line in the small font: a step's name. */
export function heading(value: string, color = WHITE): Element {
  return line("name", value, "small", color, TOP_Y, "top_left");
}

/** The bottom line: how something stands. */
export function note(value: string, color = SOFT, room?: number): Element {
  return line("note", value, "small", color, BOTTOM_Y, "bottom_left", room);
}

/**
 * One square per place in the bottom right corner (or at `y`), coloured by `colorOf`. Smaller the more there are,
 * so twelve still fit beside a clock.
 */
export function squares(count: number, colorOf: (i: number) => string, y = SQUARES_Y): Element[] {
  const size = count <= 6 ? 3 : count <= 8 ? 2 : 1;
  const pitch = size + 1;
  const out: Element[] = [];
  for (let i = 0; i < count; i += 1) {
    out.push(rectangle(`sq${i}`, WIDTH - pitch * (count - i), y, size, SQUARE_HEIGHT, colorOf(i)));
  }
  return out;
}
