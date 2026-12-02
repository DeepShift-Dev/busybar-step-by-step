// The app's one way to the displays. It keeps a single request in flight, sends only the elements that changed,
// and takes away the ones a new frame no longer has.
//
// A screen changes in one draw request: the new and changed elements, and every element the new frame no longer has,
// drawn again far off the display under its own id. The bar applies a request whole, so old and new never show
// together and the display is never empty. The elements sent away are then cleared, which shows nothing. A clear can
// be refused (firmware 1.5.1 answers 409 while a BUSY or custom timer runs): they simply stay off the display. A frame
// that fails is sent again after a pause that grows from half a second to eight while it keeps failing, or at once
// when a newer frame comes. Only the first failure in a row is reported: 1.5.1 refuses every draw during a timer.
import type { DisplayClearParams, DisplayDrawParams } from "@busy-app/busy-lib";
import { createTimer } from "./timer.ts";

export type Element = NonNullable<DisplayDrawParams["elements"]>[number];

/** The two calls the screen makes (shared/device.ts on the bar; a stand-in in the tests). */
export interface DisplayClient {
  DisplayDraw(params: DisplayDrawParams): Promise<void>;
  DisplayClear(params: DisplayClearParams): Promise<void>;
}

export interface Screen {
  /**
   * Shows this frame. Frames asked for while one is being sent are skipped, except the newest.
   * With `led`, the status lights blink in that color (#RRGGBBAA) as the frame goes out.
   */
  show(frame: Element[], led?: string): void;
  /** After a short Back: the next frame is sent whole, as the bar may have cleared the app's elements. */
  reset(): void;
  /** Stops sending. */
  close(): void;
}

/** Where an element the new frame no longer has is drawn on its way out: well off both displays. */
export const AWAY_X = -1000;
/** The most elements in one draw: big frames run out of memory on the bar. */
const PER_DRAW = 20;
/** The pause before a failed frame is sent again: it doubles while failures go on, up to the most. */
const RETRY_FIRST_MS = 500;
const RETRY_MOST_MS = 8000;

export function createScreen(client: DisplayClient, app: string, report: (err: unknown) => void): Screen {
  /** What the displays show, as far as the app knows: element id to the JSON last sent. */
  let shown = new Map<string, string>();
  /** Elements drawn away from the displays that the bar would not clear. */
  const hidden = new Set<string>();
  let wanted: Element[] | null = null;
  let busy = false;
  let closed = false;
  /** After a failed request the displays are in an unknown state: the next frame starts from a clear display. */
  let clearFirst = false;
  /** After a short Back (firmware 1.3.1 clears the app's elements then): the next frame is sent whole. */
  let whole = false;
  let blink: string | undefined;
  /** The pause before the next try after a failure; 0 while requests go through. */
  let pause = 0;
  /** Whether the last draw or clear failed: the next failures in a row are expected, and not reported again. */
  let failing = false;
  let refusingClear = false;
  const retry = createTimer();

  function failed(err: unknown): void {
    if (!failing) report(err);
    failing = true;
  }

  async function draw(elements: Element[], led?: string): Promise<void> {
    for (let i = 0; i < elements.length; i += PER_DRAW) {
      const part = elements.slice(i, i + PER_DRAW);
      if (led !== undefined && i === 0) await client.DisplayDraw({ application_name: app, priority: 50, led_notification_color: led, elements: part });
      else await client.DisplayDraw({ application_name: app, priority: 50, elements: part });
    }
  }

  /** Clears elements already drawn off the displays; any the bar will not clear just stay there. */
  async function remove(gone: string[]): Promise<void> {
    try {
      await client.DisplayClear({ application_name: app, element_ids: gone });
      refusingClear = false;
    } catch (err) {
      if (!refusingClear) report(err);
      refusingClear = true;
      gone.forEach((id) => hidden.add(id));
    }
  }

  async function send(frame: Element[]): Promise<void> {
    let was = shown;
    if (clearFirst) {
      // Only after a failure, when the app cannot know what the displays show.
      clearFirst = false;
      shown = new Map();
      try {
        await client.DisplayClear({ application_name: app });
        was = shown;
        hidden.clear();
        refusingClear = false;
      } catch (err) {
        // Not cleared: the frame is sent whole, and what it no longer has is sent away as usual.
        if (!refusingClear) report(err);
        refusingClear = true;
      }
    }
    const sendAll = whole;
    whole = false;
    const next = new Map<string, string>();
    const changed: Element[] = [];
    for (const element of frame) {
      const json = JSON.stringify(element);
      next.set(element.id, json);
      hidden.delete(element.id);
      if (sendAll || shown.get(element.id) !== json) changed.push(element);
    }
    const gone: string[] = [];
    const away: Element[] = [];
    was.forEach((json, id) => {
      if (next.has(id) || hidden.has(id)) return;
      gone.push(id);
      away.push({ ...(JSON.parse(json) as Element), x: AWAY_X });
    });
    // One request: the old elements go off the display as the new ones come (away first, so that a frame too big
    // for one request still loses the old screen at once).
    const out = [...away, ...changed];
    const led = blink;
    blink = undefined;
    if (led !== undefined && frame.length > 0) {
      // The blink rides on a draw: send one even when nothing changed.
      await draw(out.length > 0 ? out : [frame[0]], led);
    } else if (out.length > 0) {
      await draw(out);
    }
    if (gone.length > 0) await remove(gone);
    shown = next;
  }

  async function pump(): Promise<void> {
    if (busy) return;
    busy = true;
    while (wanted !== null && !closed) {
      const frame = wanted;
      wanted = null;
      try {
        await send(frame);
        pause = 0;
        failing = false;
      } catch (err) {
        // The displays are in an unknown state now: start clean, and try this frame again unless a newer one comes.
        clearFirst = true;
        failed(err);
        pause = Math.min(RETRY_MOST_MS, pause === 0 ? RETRY_FIRST_MS : pause * 2);
        retry.start(pause, () => {
          if (wanted === null && !closed) {
            wanted = frame;
            void pump();
          }
        });
      }
    }
    busy = false;
  }

  return {
    show(frame: Element[], led?: string): void {
      if (led !== undefined) blink = led;
      wanted = frame;
      retry.cancel();
      void pump();
    },
    reset(): void {
      whole = true;
    },
    close(): void {
      closed = true;
      retry.cancel();
    },
  };
}
