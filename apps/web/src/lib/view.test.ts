import { normalizeSpec, type TraceMapSpec } from "@tracemap/core";
import { describe, expect, it } from "vite-plus/test";
import { clampStep, fromSpec, highlightRange, toSpec, type View } from "./view";

const blank = { trace: "", title: "", color: "blue", highlight: null } as const;
const PREV: View = {
  mode: "single",
  theme: "light",
  single: { ...blank },
  sides: [{ ...blank }, { ...blank }],
};

const SPECS: Record<string, TraceMapSpec> = {
  "single with everything": {
    panels: [{ trace: "a/b.ts # x\nc.ts", title: "T", color: "red", highlight: [1, 2] }],
    theme: "dark",
  },
  "single with defaults": { panels: [{ trace: "a.ts\nb.ts" }] },
  "single with an out-of-range highlight": {
    panels: [{ trace: "a.ts\nb.ts", highlight: [0, 9] }],
  },
  compare: {
    panels: [
      { trace: "a.ts\nb.ts", title: "before", highlight: [2, 2] },
      { trace: "a.ts\nc.ts", title: "after", color: "green" },
    ],
    theme: "dark",
  },
};

describe("view <-> spec", () => {
  for (const [name, spec] of Object.entries(SPECS)) {
    it(`round-trips ${name}`, () => {
      expect(normalizeSpec(toSpec(fromSpec(spec, PREV), "light"))).toEqual(normalizeSpec(spec));
    });
  }

  it("picks the mode from the panel count and keeps the other mode's edits", () => {
    const edited: View = { ...PREV, single: { ...blank, trace: "kept.ts" } };
    const view = fromSpec(SPECS.compare, edited);
    expect(view.mode).toBe("compare");
    expect(view.single.trace).toBe("kept.ts");
    expect(fromSpec(SPECS["single with defaults"], view).sides).toEqual(view.sides);
  });

  it("follows the page theme until the image has its own", () => {
    expect(toSpec({ ...PREV, theme: null }, "dark").theme).toBe("dark");
    expect(toSpec(fromSpec(SPECS["single with defaults"], PREV), "dark").theme).toBe("light");
  });

  it("turns an empty title into no title", () => {
    expect(toSpec(PREV, "light").panels[0].title).toBeUndefined();
  });
});

describe("highlight clamp", () => {
  it("keeps steps within 1..n and treats an empty trace as one step", () => {
    expect(clampStep(0, 5)).toBe(1);
    expect(clampStep(9, 5)).toBe(5);
    expect(clampStep(3, 0)).toBe(1);
  });

  it("gives the whole trace for a null highlight", () => {
    expect(highlightRange(null, 4)).toEqual([1, 4]);
    expect(highlightRange([2, 9], 4)).toEqual([2, 4]);
  });
});
