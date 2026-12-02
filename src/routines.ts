// A routine ready to run: the design's name and icon, and the steps of its plan with their times.
import { DESIGNS, libraryStep, type Plan } from "./library.ts";

export interface Step {
  readonly name: string;
  /** The step's time in seconds; 0 for a step without a timer. */
  readonly seconds: number;
  readonly icon: string;
}

export interface Routine {
  /** Which of the app's routines this is, from 0. */
  readonly slot: number;
  readonly name: string;
  readonly icon: string;
  readonly steps: readonly Step[];
  /** The time of all timed steps together, in seconds. */
  readonly total: number;
}

/** The routine of a slot, from its plan; `name` is the person's own name for it, where it has one. */
export function routineOf(slot: number, plan: Plan, name?: string): Routine {
  const design = DESIGNS[slot];
  const steps: Step[] = [];
  for (const [id, minutes] of plan) {
    const step = libraryStep(id);
    if (step !== undefined) steps.push({ name: step.name, icon: step.icon, seconds: minutes * 60 });
  }
  return {
    slot,
    name: name ?? design.name,
    // An empty routine of the person's own takes its first step's icon once it has one.
    icon: design.icon === "dot" && steps.length > 0 ? steps[0].icon : design.icon,
    steps,
    total: steps.reduce((sum, step) => sum + step.seconds, 0),
  };
}
