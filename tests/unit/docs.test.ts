import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { hintFor } from "../../src/core/hints.ts";
import { NAME } from "../../src/core/name.ts";
import { judgeBoxes } from "../../src/core/saved-check.ts";
import { actionFor, KEY_GROUPS } from "../../src/page/keys.ts";

const read = (path: string) =>
  readFileSync(new URL(`../../${path}`, import.meta.url), { encoding: "utf8" });

it("runs the action that the help screen lists for every key", () => {
  const entries = KEY_GROUPS.flatMap((group) => group.keys).filter((entry) => entry.action);
  for (const { key, action } of entries) {
    const shiftKey = key.startsWith("Shift+") || key === "?";
    const pressed = key.replace("Shift+", "");
    const event = { key: shiftKey ? pressed.toUpperCase() : pressed, shiftKey, code: "" };
    expect(actionFor(event as KeyboardEvent), key).toBe(action);
  }
  expect(new Set(entries.map(({ key }) => key)).size).toBe(entries.length);
});

it("finds letters on a keyboard with another alphabet", () => {
  const event = { key: "с", code: "KeyC", shiftKey: false } as KeyboardEvent;
  expect(actionFor(event)).toBe("copy");
});

it("shows the tool's real answer on the home page and in the README", () => {
  const back = { left: 0, top: 0, right: 80, bottom: 40 };
  const invite = { left: 99.5, top: 0, right: 180, bottom: 40 };
  const { text } = judgeBoxes(back, invite, "gap-x", { expected: 16, tolerance: 1 });
  expect(read("site/home.html")).toContain(`Fail: ${text}`);
  expect(read("README.md")).toContain(`Fail: ${text}`);
});

it("asks for only the three planned permissions and has one name", () => {
  const manifest = JSON.parse(read("public/manifest.json"));
  expect(manifest.permissions).toEqual(["activeTab", "scripting", "storage"]);
  expect(manifest).not.toHaveProperty("host_permissions");
  expect(manifest).not.toHaveProperty("optional_permissions");
  expect(manifest.short_name).toBe(NAME);
  expect(manifest.name).toMatch(new RegExp(`^${NAME}: `));
  // The Chrome Web Store's limits.
  expect(manifest.name.length).toBeLessThanOrEqual(75);
  expect(manifest.description.length).toBeLessThanOrEqual(132);
  expect(manifest.version).toBe(JSON.parse(read("package.json")).version);
  expect(read("public/blocked.html")).toContain(`${NAME} can't measure here`);
});

it("gives a next step from the first click to the result", () => {
  const base = {
    mode: "gap",
    tool: "box",
    paused: false,
    blocked: "",
    pinned: 0,
    lost: false,
    replacing: null,
    view: "distance",
    needsChoice: false,
    offeredTarget: "",
    checked: false,
    drawn: false,
    crosshair: false,
    magnifier: false,
    scan: false,
  } as const;
  expect(hintFor(base)).toBe("Click the first element.");
  expect(hintFor({ ...base, pinned: 1 })).toContain("Click the second element.");
  expect(hintFor({ ...base, pinned: 1, replacing: "A" })).toContain("Click the new element A");
  expect(hintFor({ ...base, pinned: 2 })).toContain("Type a target");
  expect(hintFor({ ...base, pinned: 2, offeredTarget: "16±1" })).toContain("check against 16±1");
  expect(hintFor({ ...base, pinned: 2, needsChoice: true })).toContain("Choose which distance");
  expect(hintFor({ ...base, pinned: 2, checked: true })).toContain("Press C to copy");
  expect(hintFor({ ...base, mode: "off" })).toContain("the page works normally");
  expect(hintFor({ ...base, mode: "off", scan: true })).toContain("Choose a finding");
  expect(hintFor({ ...base, mode: "row" })).toContain("Click any item");
  expect(hintFor({ ...base, mode: "row", pinned: 1 })).toContain("Type a target for every gap");
});
