// The first-launch tips: a few cards, one control each, that turn over by themselves. A control used while a card
// shows moves on to the next card and does nothing else, so no card is skipped and nothing happens by accident; a
// wheel turn counts once in 0.6 s, since one turn sends several steps. Back puts the tips away and stays in the app.
// The tips count as seen once the last card has shown or Back put them away: closed partway, they show again.
import { HINT_CARDS } from "./front.ts";
import { createTimer } from "./timer.ts";

/** How long each card stays when no control moves it on. */
export const CARD_MS = 2600;
/** A wheel turn this soon after a card came up does not move it on: the rest of one turn must not skip the next. */
export const TURN_GUARD_MS = 600;

export interface Hints {
  /** The card showing; -1 when none is. */
  readonly card: number;
  /** Shows the cards from the first. */
  start(): void;
  /** A control used while a card shows: the next card, or the end after the last. A turn too soon counts for nothing. */
  step(turn: boolean): void;
  /** Puts them away for good: Back. */
  end(): void;
  /** Stops them without counting them seen: the app is left. */
  stop(): void;
}

/** `changed` runs whenever another card (or none) should be drawn; `seen` once the cards have shown or Back ended them. */
export function createHints(changed: () => void, seen: () => void, now: () => number = Date.now): Hints {
  let card = -1;
  let shownAt = 0;
  const timer = createTimer();

  const finish = (): void => {
    card = -1;
    timer.cancel();
    seen();
  };

  const next = (): void => {
    if (card + 1 < HINT_CARDS) {
      card += 1;
      shownAt = now();
      timer.start(CARD_MS, next);
    } else {
      finish();
    }
    changed();
  };

  return {
    get card() {
      return card;
    },
    start() {
      card = -1;
      next();
    },
    step(turn) {
      if (card < 0) return;
      if (turn && now() - shownAt < TURN_GUARD_MS) return;
      next();
    },
    end() {
      if (card < 0) return;
      finish();
      changed();
    },
    stop() {
      card = -1;
      timer.cancel();
    },
  };
}
