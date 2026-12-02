// How far the BUSY Bar's own clock is ahead of the app's.
//
// A countdown element is counted by the BUSY Bar on its own clock; the app's timers, and with them its beeps, run
// on the clock behind Date.now(). The two normally agree, but nothing makes them: when they do not, a clock on the
// display runs out seconds before or after its beeps. So the app measures the difference once, when it starts,
// and shifts what it asks the display to count to.
//
// The BUSY Bar tells its time in whole seconds, so the app asks again and again until the second changes: at that
// moment the BUSY Bar's clock stands at a whole second, and the difference is known to about the time between
// two answers.

import { device } from "@shared/device";

const ASK_EVERY_MS = 100;
/** A second has changed by then, with room to spare; the measuring gives up after this many answers. */
const MOST_ANSWERS = 16;

async function barSeconds(): Promise<number | null> {
  let body: { timestamp?: unknown };
  try {
    body = await device.TimeGet();
  } catch {
    return null;
  }
  const at = typeof body.timestamp === "string" ? Date.parse(body.timestamp) : NaN;
  return Number.isFinite(at) ? Math.round(at / 1000) : null;
}

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/** The BUSY Bar's clock minus the app's, in ms; 0 when it cannot be measured. */
async function measureSkew(): Promise<number> {
  let last = await barSeconds();
  if (last === null) return 0;
  let before = Date.now();
  for (let i = 0; i < MOST_ANSWERS; i += 1) {
    await wait(ASK_EVERY_MS);
    const now = await barSeconds();
    const after = Date.now();
    if (now === null) return 0;
    if (now !== last) {
      // The second changed between the last two answers: take the middle of them for that moment.
      return now * 1000 - (before + after) / 2;
    }
    last = now;
    before = after;
  }
  return 0;
}

/** The BUSY Bar's clock as the app sees it: the gap to the app's clock, measured once at launch. */
export interface BarClock {
  /** A moment on the app's clock, as the BUSY Bar's clock tells it: what a countdown element is given. */
  toBar(at: number): number;
  /**
   * The moment `at`, moved back to where the BUSY Bar's clock stands at a whole second. The display counts in whole
   * seconds of that clock, so a clock that runs out on one starts on the time it was given and shows each number
   * for its full second.
   */
  align(at: number): number;
  /** Measures the gap; until it is known, the two clocks are taken to agree. */
  measure(): Promise<void>;
}

export function createBarClock(): BarClock {
  let skew = 0;
  return {
    toBar: (at) => at + skew,
    align: (at) => Math.floor((at + skew) / 1000) * 1000 - skew,
    async measure() {
      skew = await measureSkew();
    },
  };
}
