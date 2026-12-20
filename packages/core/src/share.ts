import { checkSpec, normalizeSpec, SpecError, type TraceMapSpec } from "./spec";

/** Prefix of the share link fragment; the number is the format version (ADR-0011). */
const PREFIX = "t=1.";

/** Thrown when a share link cannot be turned into a trace map spec. */
export class ShareError extends Error {}

const toBase64Url = (bytes: Uint8Array): string => {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

const fromBase64Url = (text: string): Uint8Array => {
  if (!/^[A-Za-z0-9_-]*$/.test(text))
    throw new ShareError("The link contains characters that are not part of a share link.");
  const bin = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

const pipe = async (
  data: Uint8Array,
  stream: CompressionStream | DecompressionStream,
): Promise<Uint8Array> => {
  const writer = stream.writable.getWriter();
  // Errors surface on the readable side; a rejected write would only be reported twice.
  writer.write(data as Uint8Array<ArrayBuffer>).catch(() => {});
  writer.close().catch(() => {});
  return new Uint8Array(await new Response(stream.readable).arrayBuffer());
};

/** The share link fragment (without the leading "#") for a trace map spec (ADR-0011). */
export async function encodeShareFragment(spec: TraceMapSpec): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(normalizeSpec(spec)));
  return PREFIX + toBase64Url(await pipe(json, new CompressionStream("deflate-raw")));
}

/** Reads a share link fragment (with or without the leading "#"); throws a ShareError if it is malformed or truncated. */
export async function decodeShareFragment(fragment: string): Promise<TraceMapSpec> {
  const text = fragment.replace(/^#/, "");
  if (!text.startsWith("t=")) throw new ShareError("The link does not hold a trace map spec.");
  if (!text.startsWith(PREFIX))
    throw new ShareError(
      "The link was made by a newer version of Trace Map that this page cannot read.",
    );
  let json: string;
  try {
    const bytes = await pipe(
      fromBase64Url(text.slice(PREFIX.length)),
      new DecompressionStream("deflate-raw"),
    );
    json = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch (e) {
    if (e instanceof ShareError) throw e;
    throw new ShareError("The link is malformed or truncated.");
  }
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new ShareError("The link is malformed or truncated.");
  }
  try {
    return checkSpec(raw);
  } catch (e) {
    if (e instanceof SpecError)
      throw new ShareError(`The link is not a valid share link. ${e.message}.`);
    throw e;
  }
}

/** Quotes a word for a POSIX shell, only when it needs it. */
const quote = (s: string): string =>
  /^[A-Za-z0-9_./=:,@%+-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`;

/**
 * The `npx @realjohndoe/tracemap render` or `compare` command that draws the same SVG as the spec,
 * run on trace files named trace.trace (render) or left.trace and right.trace (compare).
 */
export function cliCommand(spec: TraceMapSpec, output = "trace-map.svg"): string {
  const { panels, theme } = normalizeSpec(spec);
  const words: string[] = ["npx", "@realjohndoe/tracemap"];
  const add = (flag: string, value?: string) =>
    words.push(flag, ...(value === undefined ? [] : [quote(value)]));
  const dark = () => {
    if (theme === "dark") add("--dark-mode");
  };

  if (panels.length === 1) {
    const [p] = panels;
    words.push("render", "trace.trace");
    if (p.title) add("--title", p.title);
    if (p.color) add("--color", p.color);
    if (p.highlight)
      add(
        "--highlight",
        p.highlight[0] === p.highlight[1] ? String(p.highlight[0]) : p.highlight.join("-"),
      );
  } else {
    words.push("compare", "left.trace", "right.trace");
    const sides = [
      ["left", "before"],
      ["right", "after"],
    ] as const;
    sides.forEach(([name, fallback], i) => {
      const p = panels[i];
      if ((p.title ?? "") !== fallback) add(`--${name}-title`, p.title ?? "");
      if (p.color) add(`--${name}-color`, p.color);
      if (p.highlight)
        add(
          `--${name}-highlight`,
          p.highlight[0] === p.highlight[1] ? String(p.highlight[0]) : p.highlight.join("-"),
        );
    });
  }
  dark();
  add("-o", output);
  return words.join(" ");
}
