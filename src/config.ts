// The app's settings: whether sounds play, whether a step that runs over is chimed again, what the person calls the routines of their own, and whether the
// first-launch tips show every time. The routines themselves are edited in the app, not in the settings. The app
// reads them again every few seconds, so a change in the web page shows within 5 s (main.ts).
import { loadValues } from "@shared/settings";
import { DESIGNS } from "./library.ts";

export interface Config {
  readonly sounds: boolean;
  /** The names of the routines, by slot: the designed ones, then the person's names for their own. */
  readonly names: readonly string[];
  /** Whether the tips show at every launch ("Always"), not only the first time ("Once"). */
  readonly tipsAlways: boolean;
  /** Whether a step that runs over gets a soft chime every 3 minutes, not only the one when its time is up. */
  readonly lateReminder: boolean;
}

const MAX_NAME = 16;

export const DEFAULTS: Config = { sounds: true, names: DESIGNS.map((design) => design.name), tipsAlways: false, lateReminder: false };

/** A name as the BUSY Bar's fonts can draw it: printable ASCII only; nothing left gives the designed name. */
function nameFrom(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  let out = "";
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code >= 32 && code <= 126) out += value[i];
  }
  out = out.trim().slice(0, MAX_NAME).trim();
  return out === "" ? fallback : out;
}

/** The settings as saved; null when the BUSY Bar did not answer. */
export async function loadConfig(): Promise<Config | null> {
  const values = await loadValues();
  if (values === null) return null;
  // One setting holds the names of the person's own routines, separated by commas: the first for My routine 1, and so
  // on. On the BUSY Bar it is a single row that tells where to type them.
  const typed = typeof values.names === "string" ? values.names.split(",") : [];
  const custom = DESIGNS.filter((design) => design.custom);
  return {
    sounds: values.sounds !== false,
    names: DESIGNS.map((design) => (design.custom ? nameFrom(typed[custom.indexOf(design)], design.name) : design.name)),
    tipsAlways: values.tips === "always",
    lateReminder: values.reminder === true,
  };
}

/** Whether two readings of the settings say the same. */
export function sameConfig(a: Config, b: Config): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
