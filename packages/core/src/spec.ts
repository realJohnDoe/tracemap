import { parseTrace } from "./trace";

/** The named colors a highlight can be drawn in (ADR-0006). */
export const COLOR_NAMES = ["blue", "red", "green", "orange", "purple", "gray"] as const;
export type ColorName = (typeof COLOR_NAMES)[number];

/** Light or dark rendering of the whole image (ADR-0006). */
export type Theme = "light" | "dark";

/** One tree with one trace's highlight (ADR-0004). */
export interface Panel {
  /** Trace file text (ADR-0002). */
  trace: string;
  /** Drawn above the tree. */
  title?: string;
  /** Defaults to blue. */
  color?: ColorName;
  /**
   * The highlighted steps as 1-based positions in the trace, both inclusive and clamped to it.
   * Omitted means the whole trace is highlighted.
   */
  highlight?: [from: number, to: number];
}

/** The complete description of one trace map (ADR-0003). */
export interface TraceMapSpec {
  /** Two panels are drawn side by side on the same tree (ADR-0005). */
  panels: [Panel] | [Panel, Panel];
  /** Defaults to light. */
  theme?: Theme;
}

export interface Palette {
  background: string;
  ink: string;
  neutralLine: string;
  neutralLabel: string;
  colors: Record<ColorName, string>;
}

// Values chosen in the palette prototype, see ADR-0012 and its link to #7.
export const PALETTES: Record<Theme, Palette> = {
  light: {
    background: "#ffffff",
    ink: "#1f2328",
    neutralLine: "#d0d7de",
    neutralLabel: "#6e7781",
    colors: {
      blue: "#2563eb",
      red: "#dc2626",
      green: "#15803d",
      orange: "#c2410c",
      purple: "#7e22ce",
      gray: "#111827",
    },
  },
  dark: {
    background: "#0d1117",
    ink: "#e6edf3",
    neutralLine: "#30363d",
    neutralLabel: "#7d8590",
    colors: {
      blue: "#60a5fa",
      red: "#f87171",
      green: "#4ade80",
      orange: "#fb923c",
      purple: "#c084fc",
      gray: "#f3f4f6",
    },
  },
};

/** Thrown when parsed JSON is not a valid trace map spec. */
export class SpecError extends Error {}

/**
 * Makes a trace map spec exact and portable: highlights are clamped to the trace, defaults are dropped
 * and empty titles removed, so the same image always gives the same JSON.
 */
export function normalizeSpec(spec: TraceMapSpec): TraceMapSpec {
  const panel = (p: Panel): Panel => {
    const out: Panel = { trace: p.trace };
    if (p.title) out.title = p.title;
    if (p.color && p.color !== "blue") out.color = p.color;
    if (p.highlight) {
      const n = Math.max(parseTrace(p.trace).length, 1);
      const clamp = (k: number) => Math.min(Math.max(k, 1), n);
      out.highlight = [clamp(p.highlight[0]), clamp(p.highlight[1])];
    }
    return out;
  };
  const panels = spec.panels.map(panel) as TraceMapSpec["panels"];
  return spec.theme === "dark" ? { panels, theme: "dark" } : { panels };
}

/** Checks parsed JSON and returns it as a trace map spec, or throws a SpecError naming the field that is wrong. */
export function checkSpec(raw: unknown): TraceMapSpec {
  const spec = raw as Partial<TraceMapSpec> | null;
  if (
    !spec ||
    typeof spec !== "object" ||
    !Array.isArray(spec.panels) ||
    spec.panels.length < 1 ||
    spec.panels.length > 2
  ) {
    throw new SpecError('The spec needs "panels": a list of one or two panels');
  }
  if (spec.theme !== undefined && spec.theme !== "light" && spec.theme !== "dark")
    throw new SpecError("The spec holds an unknown theme");
  for (const p of spec.panels as Partial<Panel>[]) {
    if (!p || typeof p.trace !== "string")
      throw new SpecError('A panel needs a "trace": the trace file text');
    if (p.title !== undefined && typeof p.title !== "string")
      throw new SpecError("A panel holds a malformed title");
    if (p.color !== undefined && !(COLOR_NAMES as readonly unknown[]).includes(p.color))
      throw new SpecError(
        `Unknown color "${String(p.color)}": use one of ${COLOR_NAMES.join(", ")}`,
      );
    const h = p.highlight as unknown;
    if (
      h !== undefined &&
      !(
        Array.isArray(h) &&
        h.length === 2 &&
        h.every((k) => Number.isInteger(k) && k >= 1) &&
        h[0] <= h[1]
      )
    ) {
      throw new SpecError("A panel holds a malformed highlight");
    }
  }
  return spec as TraceMapSpec;
}
