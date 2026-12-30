// The saved-check file: what it may contain, and what a check says about two boxes.
import { ALIGNMENTS } from "./align.ts";
import { type Box, relate } from "./geometry.ts";
import {
  alignMetrics,
  check,
  describeRelation,
  distanceMetrics,
  type MetricId,
  wrongWay,
} from "./metrics.ts";
import type { Viewport } from "./report.ts";
import { formatPx, formatTarget, type Target } from "./target.ts";

export const FILE_VERSION = 1;
export const DEFAULT_VIEWPORT: Viewport = { width: 1280, height: 800 };
export const MEASURES: MetricId[] = [
  "gap-x",
  "gap-y",
  "inset-left",
  "inset-top",
  "inset-right",
  "inset-bottom",
  ...ALIGNMENTS.map((alignment) => `align-${alignment}` as const),
];

export interface SavedCheck extends Target {
  name: string;
  /** The page's path only. The site's address is given when checks run. */
  path: string;
  viewport: Viewport;
  a: string;
  b: string;
  measure: MetricId;
}
export interface Problem {
  line: number;
  message: string;
}
export type ParsedChecks = { ok: true; checks: SavedCheck[] } | { ok: false; problems: Problem[] };

type Fields = Record<string, unknown>;
type Report = (place: string, message: string) => void;

const isFields = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Where each value of a valid JSON text starts, by place, such as `/checks/0/name`. */
function findPlaces(text: string): Map<string, number> {
  const tokens = [...text.matchAll(/"(?:[^"\\]|\\.)*"|[{}[\]:,]|[^\s{}[\]:,"]+/g)];
  const places = new Map<string, number>();
  let next = 0;
  const visit = (place: string, start = tokens[next]?.index ?? 0) => {
    places.set(place, start);
    const open = tokens[next++]?.[0];
    if (open !== "{" && open !== "[") return;
    for (let index = 0; !/^[}\]]$/.test(tokens[next]?.[0] ?? "}"); index++) {
      if (open === "{") {
        const key = tokens[next];
        next += 2;
        visit(`${place}/${JSON.parse(key?.[0] ?? '""')}`, key?.index);
      } else visit(`${place}/${index}`);
      if (tokens[next]?.[0] === ",") next++;
    }
    next++;
  };
  visit("");
  return places;
}

function reportUnknown(fields: Fields, known: string[], place: string, report: Report) {
  for (const key of Object.keys(fields)) {
    if (!known.includes(key)) {
      report(`${place}/${key}`, `"${key}" isn't a known field. Use ${known.join(", ")}.`);
    }
  }
}

function pathProblem(path: unknown): string | null {
  if (typeof path !== "string" || !path.startsWith("/")) {
    return '"path" must start with /, such as "/cart".';
  }
  if (/[?#]/.test(path)) return '"path" must not have a ? or # part.';
  // "//other.site" and "/\other.site" would lead to another site.
  return URL.parse(path, "http://site.invalid")?.host === "site.invalid"
    ? null
    : '"path" must not contain a site\'s address.';
}

function checkFields(fields: Fields, place: string, report: Report) {
  reportUnknown(
    fields,
    ["name", "path", "viewport", "a", "b", "measure", "expected", "tolerance"],
    place,
    report,
  );
  // A missing field has no place of its own, so its check is reported instead.
  const wrong = (key: string, message: string) =>
    report(key in fields ? `${place}/${key}` : place, message);

  for (const key of ["name", "a", "b"]) {
    const value = fields[key];
    if (typeof value !== "string" || !value.trim()) {
      wrong(key, `"${key}" must be ${key === "name" ? "a short text" : "a CSS selector"}.`);
    }
  }
  const badPath = pathProblem(fields.path);
  if (badPath) wrong("path", badPath);

  const known = MEASURES.includes(fields.measure as MetricId);
  if (!known) wrong("measure", `"measure" must be one of ${MEASURES.join(", ")}.`);
  if (typeof fields.expected !== "number") {
    wrong("expected", '"expected" must be a number of pixels, such as 16.');
  } else if (known && fields.expected < 0 && !String(fields.measure).startsWith("align-")) {
    wrong("expected", '"expected" can\'t be below 0 for a distance.');
  }
  const { tolerance = 0, viewport = DEFAULT_VIEWPORT } = fields;
  if (typeof tolerance !== "number" || tolerance < 0) {
    wrong("tolerance", '"tolerance" must be 0 or more.');
  }
  const validSide = (side: unknown) =>
    Number.isInteger(side) && Number(side) > 0 && Number(side) <= 10_000;
  if (!isFields(viewport) || !validSide(viewport.width) || !validSide(viewport.height)) {
    wrong("viewport", '"viewport" must look like { "width": 1280, "height": 800 }.');
  } else {
    reportUnknown(viewport, ["width", "height"], `${place}/viewport`, report);
  }
}

/** Reads a saved-check file. A file with any mistake is refused, with the line of each one. */
export function parseChecks(text: string): ParsedChecks {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch (error) {
    const last = text.trimEnd().split("\n").length;
    const line = Math.min(last, Number(/line (\d+)/.exec(String(error))?.[1] ?? last));
    const message = "This isn't valid JSON. Look for a missing or extra comma, quote or bracket.";
    return { ok: false, problems: [{ line, message }] };
  }

  const places = findPlaces(text);
  const problems: Problem[] = [];
  const report: Report = (place, message) => {
    const line = text.slice(0, places.get(place) ?? 0).split("\n").length;
    problems.push({ line, message });
  };

  if (!isFields(file)) {
    report("", 'The file must look like { "version": 1, "checks": [] }.');
  } else if (file.version !== FILE_VERSION) {
    // Another version may have other fields, so nothing else is worth reporting.
    report(
      "version" in file ? "/version" : "",
      `"version" must be ${FILE_VERSION}. A newer file needs a newer LayoutGauge.`,
    );
  } else {
    reportUnknown(file, ["version", "checks"], "", report);
    if (!Array.isArray(file.checks) || !file.checks.length) {
      report("checks" in file ? "/checks" : "", '"checks" must be a list with at least one check.');
    } else {
      for (const [index, entry] of file.checks.entries()) {
        const place = `/checks/${index}`;
        if (isFields(entry)) checkFields(entry, place, report);
        else report(place, "Each check must be an object in { }.");
      }
    }
  }
  if (problems.length) return { ok: false, problems };
  type Entry = Omit<SavedCheck, "tolerance" | "viewport"> & Partial<SavedCheck>;
  const { checks } = file as { checks: Entry[] };
  return {
    ok: true,
    checks: checks.map((entry) => ({
      ...entry,
      tolerance: entry.tolerance ?? 0,
      viewport: entry.viewport ?? DEFAULT_VIEWPORT,
    })),
  };
}

export interface Outcome {
  pass: boolean;
  /** Such as "gap is 12 px, expected 16±1 px, so it is 4 px too small". */
  text: string;
}

const isAlignment = (measure: MetricId) => measure.startsWith("align-");

function nameOfMeasure(measure: MetricId) {
  const [kind, side] = measure.split("-");
  if (kind === "gap") return "gap";
  return kind === "inset" ? `inner distance, ${side},` : `offset of B from A, ${side},`;
}

/** The same arithmetic as in the extension. A distance that isn't there is a fail, as in an overlap. */
export function judgeBoxes(a: Box, b: Box, measure: MetricId, target: Target): Outcome {
  const relation = relate(a, b);
  const metrics = isAlignment(measure) ? alignMetrics(a, b) : distanceMetrics(a, b, relation);
  const result = check(relation, metrics, measure, target);
  const expected = `expected ${formatTarget(target)} px`;
  if (result.state !== "done" || !result.metric || result.verdict.difference === null) {
    const missing = measure.startsWith("inset-")
      ? "neither element is inside the other"
      : `there is no gap ${measure === "gap-x" ? "across" : "down"}`;
    return { pass: false, text: `${missing}, ${expected}. Found: ${describeRelation(relation)}` };
  }
  const { metric, verdict } = result;
  const text = `${nameOfMeasure(measure)} is ${formatPx(metric.value)}, ${expected}`;
  if (verdict.pass) return { pass: true, text };
  const { difference } = result.verdict;
  const off = formatPx(Math.abs(difference ?? 0));
  return { pass: false, text: `${text}, so it is ${off} ${wrongWay(metric, difference ?? 0)}` };
}

/** Every number for two boxes, each with the name that a check uses. */
export function describeBoxes(a: Box, b: Box): string {
  const relation = relate(a, b);
  return [
    describeRelation(relation),
    ...[...distanceMetrics(a, b, relation), ...alignMetrics(a, b)].map(
      ({ id, value, path }) => `${id}: ${formatPx(value)} (${path})`,
    ),
  ].join("\n");
}
