// The designed steps and routines. A routine is built only from these steps, so every step has its own animated
// icon (the .anim files under src/animations, drawn by tools/make_art.py).

/** A step a routine can hold. Its id is what is saved, so it must never change. */
export interface LibraryStep {
  readonly id: string;
  readonly name: string;
  readonly icon: string;
  /** The minutes it gets when it is added; 0 for a step that is only ticked off. */
  readonly minutes: number;
}

/** A group of steps: the editor offers the groups first, then the steps of the one chosen. */
export interface Group {
  readonly name: string;
  readonly icon: string;
  readonly steps: readonly LibraryStep[];
}

export const GROUPS: readonly Group[] = [
  {
    name: "Get ready",
    icon: "shirt",
    steps: [
      { id: "wake", name: "Wake up", icon: "sun", minutes: 0 },
      { id: "bed", name: "Make bed", icon: "bed", minutes: 2 },
      { id: "dress", name: "Get dressed", icon: "shirt", minutes: 5 },
      { id: "teeth", name: "Brush teeth", icon: "brush", minutes: 2 },
      { id: "wash", name: "Wash up", icon: "drop", minutes: 5 },
      { id: "bath", name: "Bath", icon: "tub", minutes: 15 },
      { id: "pjs", name: "Pyjamas", icon: "shirt", minutes: 3 },
      { id: "shoes", name: "Shoes on", icon: "shoe", minutes: 2 },
    ],
  },
  {
    name: "Food",
    icon: "bowl",
    steps: [
      { id: "bfast", name: "Breakfast", icon: "bowl", minutes: 15 },
      { id: "snack", name: "Snack", icon: "apple", minutes: 10 },
      { id: "lunch", name: "Lunch", icon: "bowl", minutes: 20 },
      { id: "dinner", name: "Dinner", icon: "bowl", minutes: 30 },
      { id: "water", name: "Water", icon: "drop", minutes: 0 },
      { id: "pet", name: "Feed pet", icon: "paw", minutes: 3 },
    ],
  },
  {
    name: "Take along",
    icon: "key",
    steps: [
      { id: "keys", name: "Keys", icon: "key", minutes: 0 },
      { id: "wallet", name: "Wallet", icon: "wallet", minutes: 0 },
      { id: "phone", name: "Phone", icon: "phone", minutes: 0 },
      { id: "meds", name: "Meds", icon: "pill", minutes: 0 },
      { id: "bag", name: "Pack bag", icon: "bag", minutes: 3 },
      { id: "packup", name: "Pack up", icon: "bag", minutes: 2 },
    ],
  },
  {
    name: "Work",
    icon: "pencil",
    steps: [
      { id: "desk", name: "Clear desk", icon: "broom", minutes: 2 },
      { id: "task", name: "Read task", icon: "book", minutes: 2 },
      { id: "work", name: "Work", icon: "pencil", minutes: 20 },
      { id: "music", name: "Practice", icon: "note", minutes: 20 },
      { id: "read", name: "Read", icon: "book", minutes: 15 },
      { id: "plan", name: "Plan tomorrow", icon: "pencil", minutes: 5 },
    ],
  },
  {
    name: "Refocus",
    icon: "breath",
    steps: [
      { id: "break", name: "Break", icon: "cup", minutes: 5 },
      { id: "stand", name: "Stand up", icon: "person", minutes: 1 },
      { id: "stretch", name: "Stretch", icon: "person", minutes: 2 },
      { id: "breathe", name: "Breathe", icon: "breath", minutes: 1 },
      { id: "next", name: "Next step", icon: "arrow", minutes: 1 },
    ],
  },
  {
    name: "Evening",
    icon: "moon",
    steps: [
      { id: "tidy", name: "Tidy up", icon: "broom", minutes: 5 },
      { id: "screens", name: "Screens off", icon: "phone", minutes: 0 },
      { id: "story", name: "Story", icon: "book", minutes: 10 },
      { id: "lights", name: "Lights out", icon: "moon", minutes: 0 },
    ],
  },
];

/** Every step, group after group. */
export const LIBRARY: readonly LibraryStep[] = GROUPS.reduce<LibraryStep[]>((all, group) => all.concat(group.steps), []);

/** A routine as it is saved and edited: its steps' ids with their minutes, in order. */
export type Plan = readonly (readonly [id: string, minutes: number])[];

/** A routine as designed: its name and icon, and the plan editing starts from. */
export interface Design {
  readonly name: string;
  readonly icon: string;
  readonly plan: Plan;
  /** True for the person's own routines: empty until built, shown only once they have a step. */
  readonly custom: boolean;
}

/** How many routines of their own a person can add. Each has a name field in the settings. */
export const CUSTOM_ROUTINES = 6;

const DESIGNED: readonly Design[] = [
  { name: "Morning", icon: "sun", custom: false, plan: [["dress", 5], ["bfast", 15], ["teeth", 2], ["bag", 3], ["shoes", 2]] },
  { name: "Heading Out", icon: "door", custom: false, plan: [["keys", 0], ["wallet", 0], ["phone", 0], ["meds", 0], ["water", 0], ["bag", 0]] },
  { name: "Homework", icon: "pencil", custom: false, plan: [["desk", 2], ["task", 2], ["work", 20], ["break", 5], ["work", 20], ["packup", 2]] },
  { name: "Bedtime", icon: "moon", custom: false, plan: [["tidy", 5], ["bath", 15], ["pjs", 3], ["teeth", 2], ["story", 10], ["lights", 0]] },
  { name: "Wind Down", icon: "cup", custom: false, plan: [["screens", 0], ["plan", 5], ["tidy", 5], ["wash", 5], ["read", 15]] },
  { name: "Reset", icon: "arrow", custom: false, plan: [["stand", 1], ["water", 1], ["breathe", 1], ["next", 1]] },
];

/** The app's routines: the designed ones, then the slots for the person's own. */
export const DESIGNS: readonly Design[] = DESIGNED.concat(
  Array.from({ length: CUSTOM_ROUTINES }, (_unused, i) => ({ name: `My routine ${i + 1}`, icon: "dot", custom: true, plan: [] })),
);

export const MAX_STEPS = 12;
export const MAX_MINUTES = 180;

export function libraryStep(id: string): LibraryStep | undefined {
  return LIBRARY.find((step) => step.id === id);
}

/** A plan as read from storage, with whatever is not a library step or a sane time left out. */
export function cleanPlan(saved: unknown): Plan | null {
  if (!Array.isArray(saved)) return null;
  const plan: [string, number][] = [];
  for (const entry of saved) {
    if (!Array.isArray(entry) || plan.length >= MAX_STEPS) continue;
    const id: unknown = entry[0];
    const minutes = Number(entry[1]);
    if (typeof id !== "string" || libraryStep(id) === undefined || !Number.isFinite(minutes)) continue;
    plan.push([id, Math.min(MAX_MINUTES, Math.max(0, Math.round(minutes)))]);
  }
  return plan;
}
