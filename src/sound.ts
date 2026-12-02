// The app's sounds: three from the BUSY Bar's own set, and two soft ones of its own (tools/make_sounds.py): a low
// note at a limit and a two-note reminder while a step runs over.
import { device } from "@shared/device";

export type Sound = "tick" | "late" | "done" | "edge" | "remind";

const STOCK: Record<Exclude<Sound, "edge" | "remind">, string> = {
  /** A step ticked off. */
  tick: "shared/sounds/volume_change.snd",
  /** A step's time is up. */
  late: "shared/sounds/calendar_reminder_ends.snd",
  /** The whole routine is finished. */
  done: "shared/sounds/calendar_event_starts.snd",
};

/** How long each sound lasts, in ms, with a little to spare. */
const LASTS: Record<Sound, number> = { tick: 700, late: 2500, done: 2000, edge: 120, remind: 900 };

export function createPlayer(app: string, report: (err: unknown) => void): { play(sound: Sound): void; stop(): void } {
  /** When the sound that plays now ends, in ms since 1970. */
  let until = 0;
  return {
    play(sound: Sound): void {
      // The soft note at a limit never cuts into a longer sound still playing.
      if (sound === "edge") {
        if (Date.now() < until) return;
        until = Date.now() + LASTS.edge;
        void device.AudioPlay({ application_name: app, path: "sounds/edge.snd" }).catch(report);
        return;
      }
      until = Date.now() + LASTS[sound];
      if (sound === "remind") {
        void device.AudioPlay({ application_name: app, path: "sounds/remind.snd" }).catch(report);
        return;
      }
      void device.AudioPlay({ application_name: app, stock_path: STOCK[sound] }).catch(report);
    },
    /** Stops the sound, if one is still playing: the BUSY Bar refuses a stop when none is. */
    stop(): void {
      if (Date.now() >= until) return;
      until = 0;
      void device.AudioStop().catch(() => undefined);
    },
  };
}
