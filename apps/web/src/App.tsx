import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Moon, Sun } from "lucide-react";
import {
  COLOR_NAMES,
  ShareError,
  cliCommand,
  decodeShareFragment,
  encodeShareFragment,
  normalizeSpec,
  parseTrace,
  renderTraceMap,
  type ColorName,
} from "@tracemap/core";
import { COMPARE_EXAMPLE, SINGLE_EXAMPLE, SINGLE_HIGHLIGHT } from "./examples";
import { download, serializeSvg, svgToPngBlob } from "./lib/export";
import { usePageTheme } from "./lib/pageTheme";
import { clampStep, fromSpec, highlightRange, toSpec, type Side, type View } from "./lib/view";

const btn =
  "cursor-pointer rounded-md border border-line bg-panel px-3 py-[5px] text-[13px] text-ink hover:border-accent";
const lbl = "flex justify-between text-[11px] uppercase tracking-[0.08em] text-muted";
const val = "font-mono text-[13px] font-semibold normal-case tracking-normal text-ink";
const field = "rounded-md border border-line bg-bg px-2 py-[5px] text-[13px] text-ink";
const area =
  "w-full resize-y whitespace-pre overflow-auto rounded-md border border-line bg-bg p-2.5 font-mono text-xs leading-normal text-ink";

// Same defaults as `tracemap compare`: titled before and after, both sides in the same color.
const SIDES: [Side, Side] = [
  {
    trace: COMPARE_EXAMPLE.before,
    title: "before",
    color: "blue",
    highlight: COMPARE_EXAMPLE.beforeHighlight,
  },
  {
    trace: COMPARE_EXAMPLE.after,
    title: "after",
    color: "blue",
    highlight: COMPARE_EXAMPLE.afterHighlight,
  },
];

const SINGLE: Side = {
  trace: SINGLE_EXAMPLE,
  title: "",
  color: "blue",
  highlight: SINGLE_HIGHLIGHT,
};

/** One panel's controls: Compare mode shows two, single mode one with Play and Prev/Next as `extras`. */
function SideControls({
  id,
  name,
  side,
  onChange,
  extras,
  showTrace = true,
}: {
  id: string;
  name?: string;
  side: Side;
  onChange: (s: Side) => void;
  extras?: ReactNode;
  showTrace?: boolean;
}) {
  const n = useMemo(() => parseTrace(side.trace).length, [side.trace]);
  const [from, to] = highlightRange(side.highlight, n);
  const set = (patch: Partial<Side>) => onChange({ ...side, ...patch });

  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-1.5 rounded-lg border border-line bg-panel px-4 py-3.5">
      {name && <legend className="px-1 font-medium">{name}</legend>}
      <label htmlFor={`${id}-title`} className={lbl}>
        Title
      </label>
      <input
        id={`${id}-title`}
        type="text"
        className={field}
        placeholder="Optional, drawn above the panel"
        value={side.title}
        onChange={(e) => set({ title: e.target.value })}
      />
      <label htmlFor={`${id}-color`} className={lbl}>
        Color
      </label>
      <select
        id={`${id}-color`}
        className={field}
        value={side.color}
        onChange={(e) => set({ color: e.target.value as ColorName })}
      >
        {COLOR_NAMES.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </select>
      <label htmlFor={`${id}-from`} className={lbl}>
        Highlight from <b className={val}>{n ? `${from} / ${n}` : "0 / 0"}</b>
      </label>
      <input
        id={`${id}-from`}
        type="range"
        min={1}
        max={Math.max(1, n)}
        value={from}
        onChange={(e) => {
          const k = Number(e.target.value);
          set({ highlight: [k, Math.max(k, to)] });
        }}
      />
      <label htmlFor={`${id}-to`} className={lbl}>
        Highlight to <b className={val}>{n ? `${to} / ${n}` : "0 / 0"}</b>
      </label>
      <input
        id={`${id}-to`}
        type="range"
        min={1}
        max={Math.max(1, n)}
        value={to}
        onChange={(e) => {
          const k = Number(e.target.value);
          set({ highlight: [Math.min(from, k), k] });
        }}
      />
      <div className="flex flex-wrap items-center gap-2">
        {extras}
        <button className={btn} onClick={() => set({ highlight: null })}>
          Whole trace
        </button>
      </div>
      {showTrace && (
        <>
          <label htmlFor={`${id}-trace`} className={lbl}>
            Trace
          </label>
          <textarea
            id={`${id}-trace`}
            className={`${area} min-h-[180px]`}
            spellCheck={false}
            value={side.trace}
            onChange={(e) => set({ trace: e.target.value })}
          />
        </>
      )}
    </fieldset>
  );
}

export default function App() {
  const [view, setView] = useState<View>({
    mode: "single",
    theme: "light",
    single: SINGLE,
    sides: SIDES,
  });
  const { mode, theme, single: panel, sides } = view;
  const [pageTheme, togglePageTheme] = usePageTheme();
  const [playing, setPlaying] = useState(false);
  const [status, setStatus] = useState("");
  const [svgSource, setSvgSource] = useState<string | null>(null);
  const [shareError, setShareError] = useState("");
  // The address is only rewritten once an incoming share link has been read, so opening one never loses it.
  const [linkRead, setLinkRead] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  const text = panel.trace;
  const steps = useMemo(() => parseTrace(text), [text]);
  const n = steps.length;
  const [from, to] = highlightRange(panel.highlight, n);

  const spec = useMemo(() => toSpec(view), [view]);
  const svg = useMemo(() => renderTraceMap(spec), [spec]);

  const setTheme = (t: View["theme"]) => setView((v) => ({ ...v, theme: t }));
  const setSides = (s: View["sides"]) => setView((v) => ({ ...v, sides: s }));
  const setPanel = (p: Side) => setView((v) => ({ ...v, single: p }));
  const setHighlight = (h: Side["highlight"]) =>
    setView((v) => ({ ...v, single: { ...v.single, highlight: h } }));
  const editPanel = (p: Side) => {
    setPlaying(false);
    setPanel(p);
  };

  const applySpec = (next: Parameters<typeof fromSpec>[0]) => {
    setPlaying(false);
    setView((v) => fromSpec(next, v));
  };

  // Opening a share link restores its view; a link that cannot be read leaves the example in place.
  useEffect(() => {
    let current = true;
    const open = async () => {
      if (!location.hash.startsWith("#t=")) return setLinkRead(true);
      try {
        const next = await decodeShareFragment(location.hash);
        if (!current) return;
        applySpec(next);
        setShareError("");
      } catch (e) {
        if (!current) return;
        setShareError(
          `${e instanceof ShareError ? e.message : "The link could not be read."} Showing the example instead.`,
        );
      }
      setLinkRead(true);
    };
    void open();
    const onHash = () => {
      if (!location.hash.startsWith("#t=")) return;
      setLinkRead(false);
      void open();
    };
    window.addEventListener("hashchange", onHash);
    return () => {
      current = false;
      window.removeEventListener("hashchange", onHash);
    };
  }, []);

  // Keep the address in step with the view so the page URL is always a share link.
  useEffect(() => {
    if (!linkRead || !svg) return;
    let current = true;
    encodeShareFragment(spec)
      .then((f) => {
        if (current && location.hash.slice(1) !== f) history.replaceState(null, "", "#" + f);
      })
      .catch(() => {}); // The address bar just stays as it is when the link cannot be built.
    return () => {
      current = false;
    };
  }, [linkRead, spec, svg]);

  // Play advances a one-step highlight through the trace.
  useEffect(() => {
    if (!playing) return;
    if (from >= n) {
      setPlaying(false);
      return;
    }
    const t = setTimeout(() => setHighlight([from + 1, from + 1]), 900);
    return () => clearTimeout(t);
  }, [playing, from, n]);

  const goStep = (k: number) => {
    setPlaying(false);
    setHighlight([clampStep(k, n), clampStep(k, n)]);
  };
  const single = from === to;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLInputElement;
      if (mode !== "single") return;
      if (/^(TEXTAREA|INPUT|SELECT)$/.test(t.tagName) && t.type !== "range") return;
      if (e.key === "ArrowLeft") goStep(single ? from - 1 : from);
      else if (e.key === "ArrowRight") goStep(single ? from + 1 : from);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  const togglePlay = () => {
    if (playing) return setPlaying(false);
    setHighlight(from >= n ? [1, 1] : [from, from]);
    setPlaying(true);
  };

  const loadText = (t: string) => editPanel({ ...panel, trace: t, highlight: null });
  const getSvg = () => {
    const el = panelRef.current?.querySelector("svg");
    return el ? { el, source: serializeSvg(el) } : null;
  };

  const copySvg = async () => {
    const s = getSvg();
    if (!s) return;
    try {
      await navigator.clipboard.writeText(s.source);
      setSvgSource(null);
      setStatus("SVG copied to the clipboard.");
    } catch {
      setSvgSource(s.source);
      setStatus("Clipboard is blocked here. The SVG source is shown below, copy it manually.");
    }
  };
  const saveSvg = () => {
    const s = getSvg();
    if (!s) return;
    download("trace-map.svg", "data:image/svg+xml;charset=utf-8," + encodeURIComponent(s.source));
    setStatus("Export started. If nothing downloads, use Copy SVG instead.");
  };
  const savePng = async () => {
    const s = getSvg();
    if (!s) return;
    try {
      const blob = await svgToPngBlob(s.el, s.source);
      const url = URL.createObjectURL(blob);
      download("trace-map.png", url);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus("Export started. If nothing downloads, use Copy SVG instead.");
    } catch {
      setStatus("PNG export failed. Use Copy SVG instead.");
    }
  };

  const copyLink = async () => {
    let url: string;
    try {
      url =
        location.origin +
        location.pathname +
        location.search +
        "#" +
        (await encodeShareFragment(spec));
    } catch {
      setStatus("This browser cannot build a share link.");
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setSvgSource(null);
      setStatus("Share link copied to the clipboard.");
    } catch {
      setSvgSource(url);
      setStatus("Clipboard is blocked here. The share link is shown below, copy it manually.");
    }
  };
  const copyCommand = async () => {
    const command = cliCommand(spec);
    try {
      await navigator.clipboard.writeText(command);
      setSvgSource(null);
      setStatus(
        `CLI command copied. Run it on ${spec.panels.length === 1 ? "trace.trace" : "left.trace and right.trace"}; use Download trace files to get them.`,
      );
    } catch {
      setSvgSource(command);
      setStatus("Clipboard is blocked here. The command is shown below, copy it manually.");
    }
  };
  const downloadText = (name: string, type: string, text: string) => {
    download(name, `data:${type};charset=utf-8,` + encodeURIComponent(text));
    setStatus(`Export of ${name} started.`);
  };
  const saveSpec = () =>
    downloadText(
      "trace-map.json",
      "application/json",
      JSON.stringify(normalizeSpec(spec), null, 2) + "\n",
    );
  const saveTraces = () => {
    const names = spec.panels.length === 1 ? ["trace.trace"] : ["left.trace", "right.trace"];
    spec.panels.forEach((p, i) =>
      setTimeout(() => downloadText(names[i], "text/plain", p.trace), i * 200),
    );
  };

  const s = single ? steps[from - 1] : undefined;
  const switchMode = (m: View["mode"]) => {
    setPlaying(false);
    setView((v) => ({ ...v, mode: m }));
  };
  const modeBtn = (m: View["mode"], name: string) => (
    <button
      className={`${btn} ${mode === m ? "!border-accent font-medium" : ""}`}
      aria-pressed={mode === m}
      onClick={() => switchMode(m)}
    >
      {name}
    </button>
  );

  return (
    <div className="mx-auto flex max-w-[980px] flex-col gap-4">
      <header className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-3">
          <h1 className="m-0 text-[22px] font-semibold tracking-tight text-balance">Trace Map</h1>
          <button
            type="button"
            onClick={togglePageTheme}
            className="theme-fade relative grid size-9 cursor-pointer place-items-center rounded-full border border-line bg-panel text-ink hover:border-accent"
            aria-label={`Switch to ${pageTheme === "dark" ? "light" : "dark"} page theme`}
          >
            <Moon
              size={18}
              aria-hidden="true"
              className={`theme-icon absolute ${pageTheme === "dark" ? "rotate-0 opacity-100" : "-rotate-90 opacity-0"}`}
            />
            <Sun
              size={18}
              aria-hidden="true"
              className={`theme-icon absolute ${pageTheme === "dark" ? "rotate-90 opacity-0" : "rotate-0 opacity-100"}`}
            />
          </button>
        </div>
        <p className="m-0 max-w-[65ch] text-muted">
          Draws a trace through the directory tree. Pick the highlight, the steps drawn in color;
          everything else stays neutral grey. Compare draws two traces side by side on the same
          tree, typically before and after a change.
        </p>
        <div className="mt-1 flex gap-2" role="group" aria-label="Mode">
          {modeBtn("single", "Single trace")}
          {modeBtn("compare", "Compare")}
          <label className="ml-auto flex cursor-pointer items-center gap-2 text-[13px] text-ink">
            <input
              type="checkbox"
              checked={theme === "dark"}
              onChange={(e) => setTheme(e.target.checked ? "dark" : "light")}
            />
            Dark theme
          </label>
        </div>
      </header>

      {shareError && (
        <p
          role="alert"
          className="m-0 rounded-lg border border-line bg-panel px-4 py-2.5 text-[13px] text-now"
        >
          {shareError}
        </p>
      )}

      {mode === "compare" ? (
        <section aria-label="Trace map spec" className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <SideControls
            id="left"
            name="Left"
            side={sides[0]}
            onChange={(l) => setSides([l, sides[1]])}
          />
          <SideControls
            id="right"
            name="Right"
            side={sides[1]}
            onChange={(r) => setSides([sides[0], r])}
          />
        </section>
      ) : (
        <>
          <section aria-label="Trace map spec">
            <SideControls
              id="single"
              side={panel}
              onChange={editPanel}
              showTrace={false}
              extras={
                <>
                  <button
                    className={btn}
                    aria-label="Previous step"
                    onClick={() => goStep(single ? from - 1 : from)}
                  >
                    ◀
                  </button>
                  <button
                    className={`${btn} !border-accent !bg-accent font-medium !text-bg`}
                    onClick={togglePlay}
                  >
                    {playing ? "Pause" : "Play"}
                  </button>
                  <button
                    className={btn}
                    aria-label="Next step"
                    onClick={() => goStep(single ? from + 1 : from)}
                  >
                    ▶
                  </button>
                </>
              }
            />
          </section>

          <div className="flex min-h-[3.2em] flex-col gap-0.5 px-0.5" aria-live="polite">
            {s ? (
              <>
                <div className="break-words font-mono text-[13px] font-semibold">
                  <span className="text-muted">Step {from} </span>
                  {s.path + (s.isDir ? "/" : "")}
                </div>
                <div className="text-muted">{s.note || " "}</div>
              </>
            ) : (
              n > 0 && (
                <div className="font-mono text-[13px] font-semibold">
                  Steps {from} to {to} of {n} highlighted
                </div>
              )
            )}
          </div>
        </>
      )}

      <div
        ref={panelRef}
        className="overflow-x-auto rounded-lg border border-line bg-panel [&_svg]:block"
      >
        {svg ? (
          <div dangerouslySetInnerHTML={{ __html: svg }} />
        ) : (
          <p className="m-0 p-4 text-[13px] text-now">
            No paths found. Put one file or directory path on each line.
          </p>
        )}
      </div>

      <details className="rounded-lg border border-line bg-panel px-4 py-2.5">
        <summary className="cursor-pointer font-medium">
          {mode === "single" ? "Trace input, export and share" : "Export and share"}
        </summary>
        <div className="mt-2.5 flex flex-col gap-2.5">
          {mode === "single" && (
            <>
              <p className="m-0 max-w-[70ch] text-xs text-muted">
                One file or directory path per line, in the order it was visited. A trailing slash
                marks a directory. Text after <code>#</code> on a line becomes the note for that
                step. Lines that start with <code>#</code> are ignored.
              </p>
              <textarea
                className={`${area} min-h-[220px]`}
                spellCheck={false}
                aria-label="Trace input"
                value={text}
                onChange={(e) => editPanel({ ...panel, trace: e.target.value })}
              />
              <div className="flex flex-wrap items-center gap-2">
                <label className={btn} htmlFor="file">
                  Load .txt file
                </label>
                <input
                  id="file"
                  type="file"
                  accept=".txt,text/plain"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    void f.text().then(loadText);
                    e.target.value = "";
                  }}
                />
                <button
                  className={btn}
                  onClick={() =>
                    editPanel({ ...panel, trace: SINGLE.trace, highlight: SINGLE.highlight })
                  }
                >
                  Reset example
                </button>
              </div>
            </>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button className={btn} onClick={() => void copySvg()}>
              Copy SVG
            </button>
            <button className={btn} onClick={() => void savePng()}>
              Download PNG
            </button>
            <button className={btn} onClick={saveSvg}>
              Download SVG
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button className={btn} onClick={() => void copyLink()}>
              Copy share link
            </button>
            <button className={btn} onClick={() => void copyCommand()}>
              Copy CLI command
            </button>
            <button className={btn} onClick={saveSpec}>
              Download trace map spec
            </button>
            <button className={btn} onClick={saveTraces}>
              Download trace files
            </button>
          </div>
          <div className="min-h-[1.4em] text-xs text-muted" role="status">
            {status}
          </div>
          {svgSource && (
            <textarea
              className={`${area} min-h-[120px]`}
              aria-label="Text to copy"
              readOnly
              value={svgSource}
              onFocus={(e) => e.currentTarget.select()}
            />
          )}
        </div>
      </details>

      <footer className="text-center text-xs text-muted">
        by{" "}
        <a
          className="text-muted underline underline-offset-2 hover:text-ink"
          href="https://realjohndoe.github.io/"
        >
          Johannes Döllinger
        </a>{" "}
        ·{" "}
        <a
          className="text-muted underline underline-offset-2 hover:text-ink"
          href="https://github.com/realJohnDoe/tracemap"
        >
          Source
        </a>
      </footer>
    </div>
  );
}
