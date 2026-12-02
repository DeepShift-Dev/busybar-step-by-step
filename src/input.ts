// What a control means to the app: a turn of the wheel, a press, or a hold. The BUSY Bar also reports the edges
// of each press (down, up, repeat); the app acts on whole presses only, so those are dropped here. A press held past
// 0.3 s comes as a hold, and no short press follows it.

export type Button = "start" | "ok" | "back";

export type Control =
  | { readonly kind: "turn"; readonly delta: number }
  | { readonly kind: "press"; readonly button: Button }
  | { readonly kind: "hold"; readonly button: Button };

export function readControl(event: BusyInputEvent): Control | null {
  if (event.key === "encoder") return { kind: "turn", delta: event.delta };
  if (event.action === "short") return { kind: "press", button: event.key };
  if (event.action === "long") return { kind: "hold", button: event.key };
  return null;
}

/** A hold as a press: where a screen has no hold of its own, a slow press still does what a quick one does. */
export function asPress(control: Control): Control {
  return control.kind === "hold" ? { kind: "press", button: control.button } : control;
}
