/**
 * Primitive schema reader.
 *
 * Form fields are derived from `visual-primitives-manifest.json` rather than
 * hardcoded, so a new primitive shows up in the builder as soon as it is
 * registered there — no UI change required.
 */

import fs from "node:fs/promises";
import path from "node:path";

export interface FieldSpec {
  key: string;
  optional: boolean;
  /** "text" | "accent" | "number" | "list" */
  kind: "text" | "accent" | "number" | "list";
  /** For list fields: the columns of each row, in order. */
  columns?: { key: string; optional: boolean }[];
  /** Raw schema string, e.g. "amber|blue-grey|teal|coral". */
  raw: string;
}

export interface Primitive {
  name: string;
  useWhen: string;
  fields: FieldSpec[];
}

export const ACCENTS = ["amber", "blue-grey", "teal", "coral"] as const;

function stripOptional(k: string): { key: string; optional: boolean } {
  return k.endsWith("?")
    ? { key: k.slice(0, -1), optional: true }
    : { key: k, optional: false };
}

function classify(key: string, raw: unknown): FieldSpec {
  const { key: k, optional } = stripOptional(key);

  if (Array.isArray(raw)) {
    const item = raw[0];
    const columns =
      item && typeof item === "object"
        ? Object.keys(item as object).map(stripOptional)
        : [{ key: "value", optional: false }];
    return { key: k, optional, kind: "list", columns, raw: "list" };
  }

  const s = String(raw);
  if (s.includes("|") && s.includes("amber")) {
    return { key: k, optional, kind: "accent", raw: s };
  }
  if (s.startsWith("number")) {
    return { key: k, optional, kind: "number", raw: s };
  }
  return { key: k, optional, kind: "text", raw: s };
}

let cache: Primitive[] | null = null;

export async function loadPrimitives(root: string): Promise<Primitive[]> {
  if (cache) return cache;
  const raw = JSON.parse(
    await fs.readFile(path.join(root, "visual-primitives-manifest.json"), "utf8"),
  );
  cache = (raw.primitives as any[]).map((p) => ({
    name: p.name,
    useWhen: p.use_when ?? "",
    fields: Object.entries(p.schema ?? {}).map(([k, v]) => classify(k, v)),
  }));
  return cache;
}

/**
 * List fields are authored as one row per line, columns separated by "|".
 * A textarea with a worked example beats a nested repeatable-row widget here:
 * it is faster to fill, survives copy-paste from a spreadsheet, and cannot get
 * the UI into a half-built state.
 */
export function parseList(
  text: string,
  columns: { key: string; optional: boolean }[],
): Record<string, string | number>[] {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split("|").map((p) => p.trim());
      const row: Record<string, string | number> = {};
      columns.forEach((col, i) => {
        const val = parts[i];
        if (val === undefined || val === "") return;
        // Numeric columns must not be quoted in the YAML we emit.
        row[col.key] = /^-?\d+(\.\d+)?$/.test(val) ? Number(val) : val;
      });
      return row;
    })
    .filter((r) => Object.keys(r).length > 0);
}

/** Placeholder showing the exact column order for a list field. */
export function listPlaceholder(f: FieldSpec): string {
  const cols = (f.columns ?? []).map((c) => c.key + (c.optional ? "?" : ""));
  const example: Record<string, string> = {
    bars: "Rooftop solar | 42\nGrid average | 18",
    branches: "Your time | capped at 24 hours\nCode and media | works while you sleep",
    steps: "Pick a metric\nReward the metric\nPeople optimise the metric",
    items: "Start small | one habit, daily\nStay boring | consistency beats intensity",
    events: "1968 | Hardin publishes | the tragedy framing takes hold",
    nodes: "a | Farmers | -300 | -200\nb | Shared field | 300 | 200",
    edges: "a | b | graze",
    lines: "Observed | teal | 10,20,45,60",
  };
  return example[f.key] ?? cols.join(" | ");
}
