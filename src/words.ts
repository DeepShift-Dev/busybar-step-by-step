// How times and counts are written on the displays. Pure functions, tested in tests/store.test.ts.

/** Seconds as M:SS, or H:MM:SS from an hour on. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

/** A time that stands still, written as the BUSY Bar writes a running countdown ("01:58"), so nothing jumps. */
export function stillClock(seconds: number): string {
  const text = clock(seconds);
  return text.length === 4 ? `0${text}` : text;
}

/** A step's or a routine's planned time: "5 min", or "no timer". */
export function minutesText(minutes: number): string {
  return minutes > 0 ? `${minutes} min` : "no timer";
}

export function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

/** 1st, 2nd, 3rd, 4th ... 11th, 12th, 13th ... 21st. */
export function ordinal(n: number): string {
  const ends = n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${ends}`;
}

function two(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}
