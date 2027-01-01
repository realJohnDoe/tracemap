import type { ColorName, Panel, Theme, TraceMapSpec } from "@tracemap/core";

/** One panel's controls; a null highlight means the whole trace. */
export interface Side {
  trace: string;
  title: string;
  color: ColorName;
  highlight: [number, number] | null;
}

/** Everything the page edits: single mode uses `single`, compare mode uses `sides`. */
export interface View {
  mode: "single" | "compare";
  /** The image's own theme; null while it still follows the page's. */
  theme: Theme | null;
  single: Side;
  sides: [Side, Side];
}

export const toSide = (p: Panel): Side => ({
  trace: p.trace,
  title: p.title ?? "",
  color: p.color ?? "blue",
  highlight: p.highlight ?? null,
});

export const toPanel = (s: Side): Panel => ({
  trace: s.trace,
  title: s.title || undefined,
  color: s.color,
  highlight: s.highlight ?? undefined,
});

/** The spec the view draws. */
export const toSpec = (v: View, pageTheme: Theme): TraceMapSpec => ({
  panels: v.mode === "compare" ? [toPanel(v.sides[0]), toPanel(v.sides[1])] : [toPanel(v.single)],
  theme: v.theme ?? pageTheme,
});

/** Shows a spec, keeping the other mode's edits from `prev`. */
export function fromSpec(spec: TraceMapSpec, prev: View): View {
  const theme = spec.theme ?? "light";
  const [a, b] = spec.panels as Panel[];
  return b
    ? { ...prev, theme, mode: "compare", sides: [toSide(a), toSide(b)] }
    : { ...prev, theme, mode: "single", single: toSide(a) };
}

/** Clamps a step number to the trace's `n` steps. */
export const clampStep = (k: number, n: number) => Math.min(Math.max(k, 1), Math.max(n, 1));

/** The highlighted steps, clamped; a null highlight is the whole trace. */
export const highlightRange = (highlight: Side["highlight"], n: number): [number, number] => [
  highlight ? clampStep(highlight[0], n) : 1,
  highlight ? clampStep(highlight[1], n) : Math.max(n, 1),
];
