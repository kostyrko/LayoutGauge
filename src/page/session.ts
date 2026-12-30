import { type Box, between, height, type Point, relate, width } from "../core/geometry.ts";
import { columns, firstBaseline } from "../core/guides.ts";
import { FRAME_HINT, hintFor, PDF_HINT } from "../core/hints.ts";
import {
  type AxisFilter,
  asRelation,
  findGaps,
  manyText,
  manyVerdict,
  ofAxis,
  offGaps,
  offText,
  tally,
} from "../core/many.ts";
import {
  alignMetrics,
  type Check,
  check,
  describeAlignment,
  describeRelation,
  distanceHeading,
  distanceMetrics,
  type Metric,
  type MetricId,
  verdictText,
  verdictWords,
} from "../core/metrics.ts";
import { NAME } from "../core/name.ts";
import { placeLabel } from "../core/place.ts";
import { playwrightText } from "../core/playwright-check.ts";
import { aiText, type PairReport, resultText, sizeText } from "../core/report.ts";
import { scanText } from "../core/scale.ts";
import { formatNumber, formatPx, parseTarget, type Target } from "../core/target.ts";
import { overlayScale, readBoxModel } from "./box-model.ts";
import { drawCard, elementCard, gapCard, type Picked } from "./cards.ts";
import { copyText } from "./clipboard.ts";
import { h, setText } from "./dom.ts";
import {
  boxKind,
  boxOf,
  type Direction,
  elementAt,
  hasBox,
  isFrame,
  nameOf,
  neighbour,
} from "./elements.ts";
import { type ActionId, actionFor } from "./keys.ts";
import { readLayout } from "./layout.ts";
import { createLens, lensArea, ZOOMS } from "./magnifier.ts";
import { showOutlines } from "./outline.ts";
import {
  alignmentDrawing,
  baselineDrawing,
  boxModelDrawing,
  columnDrawing,
  createHost,
  crosshairDrawing,
  distanceDrawing,
  distanceLine,
  outlineBox,
} from "./overlay.ts";
import { bottomBar, copyPanel, guidesPanel, helpPanel, outlineLegend } from "./panels.ts";
import { canTakePictures, savePicture, takePicture } from "./picture.ts";
import { type Row, rowBeyond, rowItemAt, rowOf } from "./row.ts";
import { rowCard } from "./row-card.ts";
import { leavesOut, pagePath, savedCheck } from "./save-check.ts";
import { createScanner } from "./scan.ts";
import { scrollUnderPointer } from "./scroll.ts";
import { infoOf, selectorFor } from "./selector.ts";
import { clearSettings, defaults, loadSettings, saveGeneral, saveGuides } from "./settings.ts";

import { drawTo, nudge, type Shape, shapeBox, shapeFacts, shapeTitle, toPage } from "./shape.ts";

/** With "off", nothing is measured and the page works normally. */
type Mode = "gap" | "row" | "element" | "draw" | "off";
type Panel = "help" | "guides" | "copy";
interface Pair {
  a: Element;
  b: Element;
  boxA: Box;
  boxB: Box;
  metrics: Metric[];
  chosen: Metric | null;
  relation: ReturnType<typeof relate>;
  check: Check;
}

/** Keys that work while no tool is on. Every other key belongs to the page. */
const IDLE_ACTIONS = new Set<ActionId>([
  ...([
    "gap",
    "row",
    "element",
    "box",
    "line",
    "crosshair",
    "magnifier",
    "zoom-in",
    "zoom-out",
  ] as const),
  ...(["columns", "baseline", "guides", "outline", "scan", "screenshot", "bar", "help"] as const),
]);

const BLOCKED_EVENTS = [
  ...["pointerdown", "pointermove", "pointerup", "pointercancel", "pointerover", "pointerout"],
  ...["mousedown", "mousemove", "mouseup", "mouseover", "mouseout", "click", "dblclick"],
  ...["auxclick", "contextmenu", "touchstart", "touchmove", "touchend", "touchcancel", "wheel"],
  ...["keydown", "keypress", "keyup", "beforeinput", "input", "change", "paste", "cut", "copy"],
  ...["focus", "blur", "focusin", "focusout", "dragstart", "selectstart"],
];
/** A finger that moves further than this is scrolling, not picking. */
const TAP_DISTANCE = 10;
const MESSAGE_TIME = 3000;
const LONG_MESSAGE_TIME = 6000;
/** The note about private data takes longer to read. */
const PICTURE_MESSAGE_TIME = 9000;
/** Space under the bottom bar. */
const BAR_SPACE = 12;
const BADGE_HEIGHT = 21;

export function openRuler(onClose: () => void) {
  const host = createHost();
  const stop = new AbortController();
  let settings = defaults();
  let guidesChanged = false;

  let mode: Mode = "gap";
  let tool: Shape["tool"] = "box";
  let a: Element | null = null;
  let b: Element | null = null;
  /** The element that "Change" took out, until another one takes its place. */
  let replaced: { letter: "A" | "B"; element: Element } | null = null;
  /** Element chosen with the arrow keys before it is selected. */
  let cursor: Element | null = null;
  let hovered: Element | null = null;
  let pointer: Point | null = null;
  /** The crosshair and the lens follow the arrow keys until the pointer moves again. */
  let byKeyboard = false;
  /** Where the pointer last was, on the page or on the ruler. */
  let restingAt: Point | null = null;
  let pressed: Point | null = null;
  let alt = false;
  let view: "distance" | "align" = "distance";
  let chosenId: MetricId | null = null;
  let target: Target | null = null;
  let targetProblem = "";
  /** Row mode: the direction to check, and the gap that is shown from the list. */
  let axisFilter: AxisFilter = "all";
  let shownGap: number | null = null;
  let shape: Shape | null = null;
  let drawing = false;
  let paused = false;
  /** A screenshot is being taken, so only the measurement is on screen. */
  let shooting = false;
  /** The bar and the cards. Hiding them uncovers what is underneath. */
  let cardsShown = true;
  let removeOutlines: (() => void) | null = null;
  const guidesShown = { columns: false, baseline: false };
  /** What the Guides button turns on again. */
  let lastGuides = { columns: true, baseline: false };
  let crosshair = false;
  let magnified = false;
  /** The tool in the bar that is being explained. */
  let described: string | null = null;
  /** The tool that was just clicked, while the pointer is still on it. */
  let used: string | null = null;
  let panel: Panel | null = null;
  let message = "";
  let messageTimer = 0;
  let pageFocus: Element | null = null;
  let frame = 0;
  let frameCount = 0;
  let lastHovered: Element | null = null;
  let hoverChanges = 0;
  let drawn = "";
  let rowFrames = 0;
  let rowState = "";
  /** Raised by every change that is not visible in the measured boxes. */
  let version = 0;

  const gap = gapCard();
  const details = elementCard();
  const draw = drawCard();
  const many = rowCard();
  const magnifierWorks = canTakePictures();
  const bar = bottomBar(magnifierWorks);
  const help = helpPanel(magnifierWorks);
  const guides = guidesPanel();
  const manual = copyPanel();
  const legend = outlineLegend();
  const tag = h("div", { class: "tag" });
  const badgeA = h("div", { class: "badge a" }, "A");
  const badgeB = h("div", { class: "badge b" }, "B");
  const lens = createLens(
    host.root,
    () => {
      version++;
    },
    () => {
      setMagnified(false);
      announce("Chrome could not take a picture of this page, so the magnifier is off.");
    },
  );
  const scanner = createScanner({
    announce: (text) => setText(live, text),
    onScale(text) {
      settings.scale = text;
      saveGeneral(settings);
    },
  });
  host.root.classList.toggle("no-pictures", !magnifierWorks);
  const live = h("div", { class: "live", role: "status" });
  host.root.append(
    ...[legend, badgeA, badgeB, lens.element, tag, gap.element, many.element],
    ...[
      details.element,
      draw.element,
      scanner.element,
      bar.element,
      guides.element,
      help,
      manual.element,
      live,
    ],
  );

  // --- Reading the current measurement ---------------------------------------------------------

  const lost = (element: Element | null) => !!element && (!element.isConnected || !hasBox(element));
  const alive = (element: Element | null) => (element && !lost(element) ? element : null);
  const viewport = () => ({ width: window.innerWidth, height: window.innerHeight });

  function readPair(first: Element, second: Element): Pair {
    const boxA = boxOf(first);
    const boxB = boxOf(second);
    const relation = relate(boxA, boxB);
    const metrics =
      view === "align" ? alignMetrics(boxA, boxB) : distanceMetrics(boxA, boxB, relation);
    const chosen =
      metrics.length === 1 ? metrics[0] : metrics.find((metric) => metric.id === chosenId);
    return {
      a: first,
      b: second,
      boxA,
      boxB,
      metrics,
      relation,
      chosen: chosen ?? null,
      check: check(relation, metrics, chosen?.id ?? null, target),
    };
  }

  const currentPair = () => {
    const first = alive(a);
    const second = alive(b);
    return mode === "gap" && first && second ? readPair(first, second) : null;
  };

  const currentRow = () => {
    const item = mode === "row" ? alive(a) : null;
    const row = item && rowOf(item);
    return row && measureRow(row);
  };

  function measureRow({ container, items }: Row) {
    const boxes = items.map(boxOf);
    const all = findGaps(boxes, getComputedStyle(container).direction === "rtl");
    return { container, items, boxes, all, gaps: ofAxis(all, axisFilter) };
  }

  /** The field that a typed number goes to. */
  const targetField = () => (mode === "row" ? many.input : gap.input);
  const canCheck = () => !!(mode === "row" ? currentRow() : currentPair());

  // --- Actions -----------------------------------------------------------------------------------

  function announce(text: string, time = MESSAGE_TIME) {
    message = text;
    setText(live, text);
    clearTimeout(messageTimer);
    messageTimer = window.setTimeout(() => {
      message = "";
      version++;
    }, time);
    version++;
  }

  function resetCheck() {
    chosenId = null;
    target = null;
    targetProblem = "";
    view = "distance";
    axisFilter = "all";
    shownGap = null;
    gap.input.value = settings.lastTarget;
    many.input.value = settings.lastTarget;
  }

  /** Lets the next click replace A or B, while the other one stays. */
  function change(letter: "A" | "B") {
    const element = letter === "A" ? a : b;
    if (!element) return;
    replaced = { letter, element };
    if (letter === "A") a = null;
    else b = null;
    cursor = null;
    resetCheck();
    releaseFocus();
    setText(live, `Click the new element ${letter}`);
  }

  function restoreReplaced() {
    if (replaced?.letter === "A") a = replaced.element;
    if (replaced?.letter === "B") b = replaced.element;
    replaced = null;
  }

  function clearSelection() {
    replaced = null;
    a = null;
    b = null;
    cursor = null;
    shape = null;
    drawing = false;
    resetCheck();
  }

  function pin(element: Element) {
    cursor = null;
    if (mode === "row") {
      const item = rowItemAt(element);
      if (!item) {
        announce("There is only one item here. Click an item that repeats.");
        return;
      }
      a = item;
      b = null;
      resetCheck();
      setText(live, `Selected ${currentRow()?.items.length} items like ${nameOf(item)}`);
      return;
    }
    if (replaced?.letter === "A" && element === b) {
      announce("That is already element B. Choose a different one.");
      return;
    }
    if (mode === "element" || !alive(a)) {
      if (element === b) b = null;
      a = element;
    } else if (element === a) {
      announce("That is already element A. Choose a different one.");
      return;
    } else {
      b = element;
    }
    replaced = null;
    resetCheck();
    setText(live, `Selected ${nameOf(element)}`);
  }

  /** Choosing the tool that is already on turns it off. */
  function toggleTool(next: Mode, nextTool = tool) {
    const isOn = mode === next && (next !== "draw" || tool === nextTool);
    tool = nextTool;
    setMode(isOn ? "off" : next);
  }

  function setMode(next: Mode) {
    restoreReplaced();
    if (next === "draw" || mode === "draw" || next === "off") clearSelection();
    if (next === "off") {
      hovered = null;
      alt = false;
    }
    if (next === "element" || next === "row") b = null;
    if (next === "row" && a) a = lost(a) ? null : rowItemAt(a);
    if (next !== mode) resetCheck();
    mode = next;
    cursor = null;
  }

  function move(direction: Direction) {
    if (mode === "draw") {
      shape = nudge(shape, tool, direction, 1);
      return;
    }
    if (mode === "off") return;
    if (mode === "row" && !alive(cursor) && alive(a)) {
      moveRow(direction);
      return;
    }
    const from = alive(cursor) ?? (replaced ? null : (alive(b) ?? alive(a)));
    if (!from) {
      cursor = alive(hovered) ?? alive(replaced?.element ?? null) ?? document.body;
      return;
    }
    let next = neighbour(from, direction);
    // Skip the other selected element, so A and B never become the same.
    if (next && next !== from && next === (from === b ? a : null))
      next = neighbour(next, direction);
    if (!next || next === a) return;
    if (from === cursor) cursor = next;
    else if (from === b) b = next;
    else a = next;
    if (from !== cursor && cursor === null) resetCheck();
    next.scrollIntoView({ block: "nearest", inline: "nearest" });
    setText(live, nameOf(next));
  }

  /** In a row, only the way up and down leads to other gaps. */
  function moveRow(direction: Direction) {
    if (!a || (direction !== "parent" && direction !== "child")) return;
    const next = rowBeyond(a, direction);
    if (!next) {
      announce(`There is no ${direction === "parent" ? "larger" : "smaller"} row here.`);
      return;
    }
    a = next;
    resetCheck();
    setText(live, `Selected ${currentRow()?.items.length} items like ${nameOf(next)}`);
  }

  function focusTarget(replacement?: string) {
    if (!canCheck()) return;
    const input = targetField();
    // A fast typist can be ahead of the next frame, and a hidden field can't take focus.
    cardsShown = true;
    render();
    if (replacement !== undefined) {
      input.value = replacement;
      clearVerdict();
    }
    input.focus({ preventScroll: true });
    if (replacement === undefined) input.select();
  }

  function clearVerdict() {
    target = null;
    targetProblem = "";
    shownGap = null;
  }

  function applyTarget() {
    const pair = currentPair();
    const row = currentRow();
    if (!pair && !row) return;
    const input = targetField();
    const parsed = parseTarget(input.value, view === "align");
    if (!parsed.ok) {
      target = null;
      targetProblem = parsed.message;
      setText(live, targetProblem);
      return;
    }
    targetProblem = "";
    target = parsed.target;
    if (view === "distance") {
      settings.lastTarget = input.value.trim();
      saveGeneral(settings);
    }
    releaseFocus();
    if (row) {
      const { title, detail } = manyVerdict(row.gaps, target);
      setText(live, `${title}. ${detail}`);
    }
    if (!pair) return;
    const result = readPair(pair.a, pair.b).check;
    setText(live, result.state === "done" ? verdictText(result, target) : chooseText());
  }

  const chooseText = () =>
    view === "align" ? "Choose which edges should line up." : "Choose which distance to check.";

  function confirm() {
    const element = alive(cursor);
    if (element) pin(element);
    else if (canCheck()) {
      if (targetField().value.trim()) applyTarget();
      else focusTarget();
    } else if (mode === "gap" && alive(a)) cursor = a;
    else if (mode !== "draw" && hovered && !blockedReason(hovered)) pin(hovered);
  }

  function setAxisFilter(next: AxisFilter) {
    axisFilter = next;
    shownGap = null;
    const row = currentRow();
    if (row && target) setText(live, manyVerdict(row.gaps, target).title);
  }

  /** Shows a gap from the list on the page. The same gap again lets go of it. */
  function showGap(number: number) {
    shownGap = shownGap === number ? null : number;
    const row = currentRow();
    const found = row?.all.find((item) => item.number === shownGap);
    if (found)
      row?.items[found.b]?.scrollIntoView({
        behavior: "instant",
        block: "center",
        inline: "nearest",
      });
  }

  function chooseNext() {
    const row = currentRow();
    if (row) {
      const axes = new Set(row.all.map(({ axis }) => axis));
      const order: AxisFilter[] = axes.size > 1 ? ["all", "x", "y"] : ["all"];
      setAxisFilter(order[(order.indexOf(axisFilter) + 1) % order.length] ?? "all");
      return;
    }
    const pair = currentPair();
    if (!pair?.metrics.length) return;
    const index = pair.metrics.findIndex((metric) => metric.id === pair.chosen?.id);
    choose(pair.metrics[(index + 1) % pair.metrics.length]?.id ?? null);
  }

  function choose(id: MetricId | null) {
    chosenId = id;
    const pair = currentPair();
    if (!pair?.chosen) return;
    setText(
      live,
      target && pair.check.state === "done"
        ? verdictText(pair.check, target)
        : `${pair.chosen.label} ${formatPx(pair.chosen.value)}`,
    );
  }

  function setView(next: typeof view) {
    if (!currentPair() || view === next) return;
    resetCheck();
    view = next;
    if (next === "align") gap.input.value = "0";
  }

  function reportText(forAi: boolean): string | null {
    const pair = currentPair();
    if (pair) {
      const report: PairReport = {
        ...pair,
        a: infoOf(pair.a),
        b: infoOf(pair.b),
        target,
        viewport: viewport(),
      };
      return forAi ? aiText(report) : resultText(report);
    }
    const row = currentRow();
    if (row) {
      const report = {
        itemName: rowName(row.items),
        container: infoOf(row.container),
        selectors: (index: number) => selectorFor(row.items[index] as Element),
        ...{ items: row.items.length, gaps: row.gaps, filter: axisFilter, target },
        viewport: viewport(),
      };
      return manyText(report, forAi);
    }
    const element = mode === "element" ? alive(a) : null;
    if (element) {
      const box = boxOf(element);
      const info = infoOf(element);
      return sizeText(
        "Element size",
        [
          `Element: ${forAi ? info.selector : info.name} (${info.box})`,
          `Size: ${formatNumber(width(box))} × ${formatPx(height(box))}`,
        ],
        viewport(),
      );
    }
    if (shape) return sizeText(shapeTitle(shape), shapeFacts(shape), viewport());
    const scan = scanner.report(viewport());
    return scan && scanText(scan);
  }

  /** Items can differ in their first class, so name the kind only when they agree. */
  function rowName(items: Element[]) {
    const names = new Set(items.map((item) => nameOf(item)));
    const tags = new Set(items.map(({ localName }) => localName));
    const [name = ""] = names.size === 1 ? names : tags.size === 1 ? tags : ["mixed elements"];
    return name;
  }

  async function screenshot() {
    if (shooting) return;
    if (!magnifierWorks) {
      announce("Screenshots work in the installed extension, not in this trial on the website.");
      return;
    }
    const show = (on: boolean) => {
      shooting = on;
      host.root.classList.toggle("shooting", on);
      if (host.element.isConnected) render();
    };
    try {
      const picture = await takePicture(() => {
        show(true);
        return () => show(false);
      });
      if (stop.signal.aborted) return;
      savePicture(picture);
      announce(
        "Screenshot saved to your downloads. It shows the page itself, so check it for private data before you share it.",
        PICTURE_MESSAGE_TIME,
      );
    } catch {
      announce("Chrome could not take a picture of this page. Click the page and try again.");
    }
  }

  function toggleScan() {
    if (scanner.isOn()) {
      releaseFocus();
      scanner.turnOff();
      return;
    }
    openPanel(null);
    setMode("off");
    scanner.element.hidden = false;
    scanner.turnOn(settings.scale);
    scanner.element.focus({ preventScroll: true });
  }

  async function copy(forAi: boolean) {
    const text = reportText(forAi);
    if (!text) {
      announce("Nothing to copy yet. Measure something first.");
      return;
    }
    await copyOrShow(text, forAi ? "Copied for AI" : "Copied");
  }

  async function copyCheck(forPlaywright: boolean) {
    const pair = currentPair();
    if (!pair) {
      announce("Check a gap against a target first.");
      return;
    }
    const saved = savedCheck({ ...pair, a: infoOf(pair.a), b: infoOf(pair.b), target });
    if (!saved.ok) announce(saved.message, LONG_MESSAGE_TIME);
    else if (forPlaywright) {
      await copyOrShow(playwrightText(saved.check), "Copied as a Playwright test");
    } else {
      const entry = JSON.stringify(saved.check, null, 2);
      await copyOrShow(entry, 'Copied. Add it to "checks" in your layoutgauge.json file.');
    }
  }

  async function copyOrShow(text: string, done: string) {
    if (await copyText(text, host.shadow)) {
      announce(done, done.length > 30 ? LONG_MESSAGE_TIME : MESSAGE_TIME);
      return;
    }
    openPanel("copy");
    manual.field.value = text;
    manual.field.focus();
    manual.field.select();
  }

  function openPanel(next: Panel | null) {
    panel = next;
    help.hidden = panel !== "help";
    guides.element.hidden = panel !== "guides";
    manual.element.hidden = panel !== "copy";
    if (panel === "help") help.focus({ preventScroll: true });
    if (!panel) releaseFocus();
    version++;
  }

  function toggleGuide(name: "columns" | "baseline") {
    guidesShown[name] = !guidesShown[name];
  }

  function toggleGuides() {
    const { columns: columnsOn, baseline } = guidesShown;
    if (columnsOn || baseline) {
      lastGuides = { ...guidesShown };
      Object.assign(guidesShown, { columns: false, baseline: false });
      if (panel === "guides") openPanel(null);
    } else {
      Object.assign(guidesShown, lastGuides);
      openPanel("guides");
    }
  }

  function setMagnified(on: boolean) {
    if (!magnifierWorks || on === magnified) return;
    magnified = on;
    if (on) lens.turnOn();
    else lens.turnOff();
  }

  function changeZoom(by: 1 | -1) {
    if (!magnified) return;
    const index = ZOOMS.indexOf(settings.zoom);
    settings.zoom = ZOOMS[Math.max(0, index + by)] ?? settings.zoom;
    setText(live, `Magnified ${settings.zoom} times`);
    saveGeneral(settings);
  }

  function toggleSection(name: "spacing" | "layout") {
    if (mode !== "element") {
      const selected = alive(b) ?? alive(a);
      setMode("element");
      a = selected;
      settings[name] = true;
    } else {
      settings[name] = !settings[name];
    }
    saveGeneral(settings);
  }

  function togglePause() {
    if (mode === "off") return;
    paused = !paused;
    hovered = null;
    pointer = null;
    cursor = null;
    if (paused) openPanel(null);
  }

  function back() {
    if (panel) openPanel(null);
    else if (host.shadow.activeElement) releaseFocus();
    else if (shape) {
      shape = null;
      drawing = false;
    } else if (cursor) cursor = null;
    else if (replaced) restoreReplaced();
    else if (b) {
      b = null;
      resetCheck();
    } else if (a) {
      a = null;
      if (mode === "row") resetCheck();
    } else if (scanner.clear()) return;
    else if (magnified) setMagnified(false);
    else if (crosshair) crosshair = false;
    else if (scanner.isOn()) toggleScan();
    else close();
  }

  const actions: Record<ActionId, () => void> = {
    gap: () => toggleTool("gap"),
    row: () => toggleTool("row"),
    element: () => toggleTool("element"),
    box: () => toggleTool("draw", "box"),
    line: () => toggleTool("draw", "line"),
    crosshair: () => {
      crosshair = !crosshair;
    },
    magnifier: () => setMagnified(!magnified),
    "zoom-in": () => changeZoom(1),
    "zoom-out": () => changeZoom(-1),
    parent: () => move("parent"),
    child: () => move("child"),
    previous: () => move("previous"),
    next: () => move("next"),
    confirm,
    back,
    new: clearSelection,
    target: focusTarget,
    choice: chooseNext,
    align: () => setView(view === "align" ? "distance" : "align"),
    copy: () => void copy(false),
    "copy-ai": () => void copy(true),
    screenshot: () => void screenshot(),
    "copy-check": () => void copyCheck(false),
    "copy-playwright": () => void copyCheck(true),
    scan: toggleScan,
    spacing: () => toggleSection("spacing"),
    layout: () => toggleSection("layout"),
    columns: () => toggleGuide("columns"),
    baseline: () => toggleGuide("baseline"),
    guides: () => {
      if (panel !== "guides" && !guidesShown.columns && !guidesShown.baseline)
        toggleGuide("columns");
      openPanel(panel === "guides" ? null : "guides");
    },
    outline: () => {
      if (removeOutlines) removeOutlines();
      removeOutlines = removeOutlines ? null : showOutlines();
    },
    pause: togglePause,
    bar: () => {
      cardsShown = !cardsShown;
    },
    help: () => openPanel(panel === "help" ? null : "help"),
  };

  const buttonActions: Record<string, () => void> = {
    ...actions,
    "toggle-guides": toggleGuides,
    welcome: () => void chrome.runtime.sendMessage("welcome"),
    target: () => focusTarget(),
    apply: applyTarget,
    "gaps-all": () => setAxisFilter("all"),
    "gaps-x": () => setAxisFilter("x"),
    "gaps-y": () => setAxisFilter("y"),
    distance: () => setView("distance"),
    alignment: () => setView("align"),
    "change-a": () => change("A"),
    "change-b": () => change("B"),
    close,
    forget: () => {
      settings = defaults();
      gap.input.value = "";
      many.input.value = "";
      clearVerdict();
      clearSettings().then(
        () => announce("Saved settings cleared"),
        () => announce("Chrome could not clear the settings. Reload the page and try again."),
      );
    },
  };

  // --- Input -------------------------------------------------------------------------------------

  function releaseFocus() {
    described = null;
    const focused = host.shadow.activeElement;
    if (!(focused instanceof HTMLElement)) return;
    focused.blur();
    if (pageFocus instanceof HTMLElement && pageFocus.isConnected) {
      pageFocus.focus({ preventScroll: true });
    }
    pageFocus = null;
  }

  function onEvent(event: Event) {
    const path = event.composedPath();
    const ours = path.includes(host.element);
    if (event instanceof FocusEvent) {
      const other = event.relatedTarget;
      // The page never learns that focus moved, so its menus and focus traps stay as they are.
      if (ours || other === host.element) event.stopImmediatePropagation();
      if (ours && event.type === "focusin" && other instanceof Element && other !== host.element) {
        pageFocus = other;
      }
      // With no tool on, Tab belongs to the page, and it can still lead here.
      if (ours && event.type === "focusin" && path[0] instanceof HTMLElement) {
        described = path[0].dataset.about ?? null;
        version++;
      }
      return;
    }
    if (event instanceof KeyboardEvent) {
      onKey(event, ours);
      return;
    }
    if (!ours) {
      if (mode === "off" && !paused && event instanceof PointerEvent) followOverPage(event);
      return;
    }
    event.stopImmediatePropagation();
    const origin = path[0];
    if (!(origin instanceof Element)) return;
    if (origin === host.shield) onShield(event);
    else onControl(event, origin);
  }

  /**
   * Chrome also reports a move when something changes under a pointer that stands still. That must
   * not take over from someone who is using the keyboard.
   */
  function reallyMoved({ clientX: x, clientY: y, movementX, movementY }: PointerEvent) {
    const moved = restingAt ? restingAt.x !== x || restingAt.y !== y : !!(movementX || movementY);
    restingAt = { x, y };
    if (moved) byKeyboard = false;
    return moved;
  }

  /** Pointing at a tool explains it at once. After a click, the next step is more useful. */
  function explain(id: string | null) {
    if (id !== used) used = null;
    const next = used ? null : id;
    if (next === described) return;
    described = next;
    version++;
  }

  /** With no tool on, the page gets the pointer. The crosshair and the lens only follow it. */
  function followOverPage(event: PointerEvent) {
    if (event.type === "pointermove") {
      if (reallyMoved(event)) explain(null);
      pointer = { x: event.clientX, y: event.clientY };
    } else if (event.type === "pointerout" && !event.relatedTarget) pointer = null;
    else return;
    if (crosshair || magnified) version++;
  }

  function onShield(event: Event) {
    if (event instanceof WheelEvent) {
      scrollUnderPointer(event);
      return;
    }
    // Keeps the page's focus, and stops the click that a finger would send afterwards.
    if ((event.type === "mousedown" || event.type === "touchend") && event.cancelable) {
      event.preventDefault();
    }
    // Click events are PointerEvents too, so check the names.
    if (!(event instanceof PointerEvent)) return;
    const point = { x: event.clientX, y: event.clientY };
    if (event.type === "pointermove") {
      if (reallyMoved(event)) explain(null);
      alt = event.altKey;
      const moved = !pointer || pointer.x !== point.x || pointer.y !== point.y;
      pointer = point;
      if (moved && !drawing) cursor = null;
      if (moved) hovered = mode === "draw" ? null : elementAt(point);
      if (drawing && shape) shape = { ...shape, to: drawTo(shape, point, event.shiftKey) };
      version++;
    } else if (event.type === "pointerout") {
      if (!drawing) {
        pointer = null;
        hovered = null;
      }
    } else if (event.type === "pointerdown" && event.button === 0 && event.isPrimary) {
      releaseFocus();
      pressed = point;
      pointer = point;
      if (mode === "draw") {
        const start = toPage(point);
        shape = { tool, from: start, to: start };
        drawing = true;
        host.shield.setPointerCapture(event.pointerId);
      }
      version++;
    } else if (event.type === "pointerup" && pressed && event.isPrimary) {
      const tapped = Math.hypot(point.x - pressed.x, point.y - pressed.y) <= TAP_DISTANCE;
      pressed = null;
      if (mode === "draw") endDrawing();
      else if (tapped) pickAt(point);
      if (event.pointerType === "touch") {
        pointer = null;
        hovered = null;
      }
      version++;
    } else if (event.type === "pointercancel") {
      pressed = null;
      if (drawing) shape = null;
      drawing = false;
      version++;
    }
  }

  const isPdf = document.contentType === "application/pdf";
  const blockedReason = (element: Element) =>
    isPdf ? PDF_HINT : isFrame(element) ? FRAME_HINT : "";

  function pickAt(point: Point) {
    const element = elementAt(point);
    if (!element) return;
    const blocked = blockedReason(element);
    if (blocked) {
      announce(blocked);
      return;
    }
    pin(element);
  }

  function endDrawing() {
    drawing = false;
    if (shape && shape.from.x === shape.to.x && shape.from.y === shape.to.y) shape = null;
  }

  function onControl(event: Event, origin: Element) {
    version++;
    if (event instanceof PointerEvent && event.type === "pointermove") {
      // The browser doesn't report leaving the shield, because both are in the same shadow root.
      pointer = null;
      hovered = null;
      const about = origin.closest<HTMLElement>("[data-about]")?.dataset.about ?? null;
      if (reallyMoved(event)) explain(about);
    }
    if (event.type === "mousedown" && !origin.closest("input, textarea, label, .panel")) {
      event.preventDefault();
    }
    if (event.type === "input" && origin === targetField()) clearVerdict();
    if (event.type === "input" && origin instanceof HTMLInputElement && origin.dataset.guide) {
      changeGuide(origin);
    }
    // "change" never leaves a shadow root, but "input" does.
    if (event.type === "input" && origin instanceof HTMLInputElement && origin.dataset.toggle) {
      toggleGuide(origin.dataset.toggle as "columns" | "baseline");
    }
    if (event.type !== "click") return;
    const control = origin.closest<HTMLElement>("[data-do], [data-choose], [data-scan]");
    if (!control) return;
    const { do: action, choose: metric } = control.dataset;
    used = control.dataset.about ?? null;
    described = null;
    if (control.dataset.scan) scanner.click(control);
    else if (action === "show-gap") showGap(Number(control.dataset.gap));
    else if (metric) choose(metric as MetricId);
    else if (action) buttonActions[action]?.();
  }

  function changeGuide(input: HTMLInputElement) {
    if (!input.checkValidity()) return;
    const value =
      input.dataset.guide === "columns.count"
        ? Math.round(input.valueAsNumber)
        : input.valueAsNumber;
    const [group, field] = (input.dataset.guide ?? "").split(".");
    const { columns: columnSettings, baseline } = settings.guides;
    if (group === "columns") Object.assign(columnSettings, { [field ?? ""]: value });
    else Object.assign(baseline, { [field ?? ""]: value });
    guidesChanged = true;
    saveGuides(settings);
  }

  function onKey(event: KeyboardEvent, ours: boolean) {
    const origin = event.composedPath()[0];
    const inField = origin instanceof HTMLInputElement || origin instanceof HTMLTextAreaElement;
    const typing =
      (inField && origin.type !== "checkbox") ||
      (origin instanceof HTMLElement && origin.isContentEditable);
    const action = actionFor(event);
    const modified = event.ctrlKey || event.metaKey;

    if (paused && !ours) {
      if (event.type === "keydown" && action === "pause" && !typing && !modified && !event.altKey) {
        event.preventDefault();
        event.stopImmediatePropagation();
        togglePause();
        version++;
      }
      return;
    }
    if (mode === "off" && !ours) {
      const helps = !!panel || magnified || crosshair || scanner.isOn();
      const wanted = !!action && (IDLE_ACTIONS.has(action) || (action === "back" && helps));
      if (typing || modified || event.altKey || event.type !== "keydown" || !wanted) return;
    }
    // Browser and system shortcuts keep working.
    if (modified && !ours) return;
    event.stopImmediatePropagation();
    if (event.key === "Alt") {
      alt = event.type === "keydown";
      event.preventDefault();
      version++;
      return;
    }
    if (event.type !== "keydown" || modified || event.isComposing) return;
    version++;
    const arrow = event.key.startsWith("Arrow");
    if (!typing && (arrow || !pointer)) byKeyboard = true;

    if (event.key === "Tab") {
      event.preventDefault();
      moveFocus(event.shiftKey ? -1 : 1);
      return;
    }
    if (ours && typing) {
      if (event.key === "Escape") back();
      else if (event.key === "Enter" && origin === targetField()) applyTarget();
      else if (event.key === "Enter" && origin === scanner.input) scanner.scan();
      else return;
      event.preventDefault();
      return;
    }
    if (arrow && ours && origin instanceof HTMLElement && origin.role === "radio") {
      event.preventDefault();
      chooseBeside(origin, event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1);
      return;
    }
    const activates = event.key === "Enter" || event.key === " ";
    if (ours && activates && origin !== help && origin !== scanner.element) return;

    const scrolls = /^(Page(Up|Down)|Home|End| )$/.test(event.key) && !typing;
    const pressesPage = event.key === " " && document.activeElement !== document.body;
    if (!scrolls || pressesPage) event.preventDefault();
    if (event.altKey) return;
    if (panel === "help" || panel === "copy") {
      if (action === "back" || action === "help") back();
      return;
    }
    const zooms = magnified && action === "zoom-out";
    if (/^[\d.,-]$/.test(event.key) && !zooms) focusTarget(event.key);
    else if (mode === "draw" && event.shiftKey && event.key.startsWith("Arrow") && action) {
      shape = nudge(shape, tool, action as Direction, 10);
    } else if (action) {
      actions[action]();
      sayState(action);
    }
  }

  /** A shortcut leaves the focus where it is, so a screen reader has to be told what changed. */
  function sayState(action: ActionId) {
    const drawing = mode === "draw" && tool;
    const states: Partial<Record<ActionId, [string, boolean]>> = {
      gap: ["Gap", mode === "gap"],
      row: ["Row", mode === "row"],
      element: ["Element", mode === "element"],
      box: ["Box", drawing === "box"],
      line: ["Line", drawing === "line"],
      crosshair: ["Crosshair", crosshair],
      magnifier: ["Magnifier", magnified],
      columns: ["Column guides", guidesShown.columns],
      baseline: ["Baseline guides", guidesShown.baseline],
      outline: ["Outlines", !!removeOutlines],
      pause: ["Pause", paused],
      bar: ["Bar and cards", cardsShown],
    };
    const state = states[action];
    if (state) setText(live, `${state[0]} ${state[1] ? "on" : "off"}`);
    // Turning it on already says what was found.
    else if (action === "scan" && !scanner.isOn()) setText(live, "Scan off");
  }

  /** In a group of choices, the arrow keys go to the next choice, as they do in a form. */
  function chooseBeside(origin: HTMLElement, by: 1 | -1) {
    const group = origin.closest("[role=radiogroup]");
    const options = [...(group?.querySelectorAll<HTMLElement>("[role=radio]") ?? [])];
    const next = options[(options.indexOf(origin) + by + options.length) % options.length];
    next?.focus();
    next?.click();
  }

  function moveFocus(by: 1 | -1) {
    const scope = panel === "help" ? help : panel === "copy" ? manual.element : host.root;
    const controls = [
      ...scope.querySelectorAll<HTMLElement>("button, input, textarea, a[href]"),
    ].filter((element) => element.checkVisibility());
    const active = host.shadow.activeElement as HTMLElement | null;
    const index = active ? controls.indexOf(active) : by === 1 ? -1 : 0;
    const next = controls[(index + by + controls.length) % controls.length];
    next?.focus();
    described = next?.dataset.about ?? null;
  }

  // --- Drawing -----------------------------------------------------------------------------------

  function place(element: HTMLElement, focus: Box, avoid: Box[]) {
    const label = { width: element.offsetWidth, height: element.offsetHeight };
    const { width: w, height: full } = viewport();
    const free = full - (bar.element.offsetHeight ? bar.element.offsetHeight + BAR_SPACE : 0);
    const spot = placeLabel(
      label,
      focus,
      // The letters A and B sit just above their elements.
      avoid.map((box) => ({ ...box, top: box.top - BADGE_HEIGHT })),
      { width: w, height: label.height < free ? free : full },
    );
    element.style.transform = `translate(${Math.round(spot.x)}px, ${Math.round(spot.y)}px)`;
  }

  function placeBadge(badge: HTMLElement, box: Box | null) {
    badge.hidden = !box;
    if (!box) return;
    const x = Math.max(0, Math.min(box.left, window.innerWidth - 20));
    const y = Math.max(0, Math.min(box.top - BADGE_HEIGHT, window.innerHeight - 20));
    badge.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }

  function missingText(letter: string, element: Element) {
    return element.isConnected
      ? `Element ${letter} is hidden now, so it has no size.`
      : `Element ${letter} is no longer on the page.`;
  }

  function lostText(): string {
    const parts: string[] = [];
    if (a && lost(a)) parts.push(missingText("A", a));
    if (b && lost(b)) parts.push(missingText("B", b));
    return parts.join(" ");
  }

  function render() {
    const shapes: SVGElement[] = [];
    const size = viewport();
    const pageWidth = document.documentElement.clientWidth;
    if (guidesShown.columns) {
      const { columns: columnSettings } = settings.guides;
      const list = columns(pageWidth, columnSettings) ?? [];
      shapes.push(...columnDrawing(list, columnSettings.opacity, size.height));
    }
    if (guidesShown.baseline) {
      const { baseline } = settings.guides;
      shapes.push(baselineDrawing(firstBaseline(scrollY, baseline), baseline.row, size));
    }

    const first = alive(a);
    const second = alive(b);
    const candidate = paused || shooting ? null : (alive(cursor) ?? alive(hovered));
    const candidateBox = candidate && boxOf(candidate);
    const missing = lostText();
    // Pointing compares with A, or with B while A is being replaced.
    const anchor = replaced?.letter === "A" ? second : first;
    // Alt compares for a moment. Before both are selected, pointing already does the same.
    const compares = !!anchor && !!candidate && candidate !== anchor && !isFrame(candidate);
    const preview = compares && (alt || (mode === "gap" && (!b || !!replaced)));
    let label = "";

    const row = currentRow();
    const candidateItem = mode === "row" && candidate ? rowItemAt(candidate) : null;
    if (first && mode !== "row") {
      const box = boxOf(first);
      const model = mode === "element" && settings.spacing ? readBoxModel(first) : null;
      const scale = model && overlayScale(first);
      if (model && scale) shapes.push(...boxModelDrawing(box, model, scale));
      shapes.push(...outlineBox(box, "a tint-a"));
    }
    const showsSecond = second && (!preview || second === anchor);
    if (showsSecond) shapes.push(...outlineBox(boxOf(second), "b tint-b"));
    if (mode === "row" && candidate) {
      const items = candidateItem ? (rowOf(candidateItem)?.items ?? []) : [];
      if (!a || !row?.items.includes(candidateItem as Element)) {
        shapes.push(
          ...items
            .map(boxOf)
            .filter(inWindow)
            .flatMap((box) => outlineBox(box, "hover", true)),
        );
        label = items.length ? `${items.length} × ${rowName(items)}` : "Nothing repeats here";
      }
    } else if (candidate && candidateBox && candidate !== first && candidate !== second) {
      shapes.push(
        ...outlineBox(candidateBox, preview ? (anchor === first ? "b" : "a") : "hover", !preview),
      );
      label = isFrame(candidate)
        ? "Can't measure inside this frame"
        : `${nameOf(candidate)}  ${formatNumber(width(candidateBox))} × ${formatPx(height(candidateBox))}`;
    }
    if (anchor && preview && candidateBox) {
      const boxA = anchor === first ? boxOf(anchor) : candidateBox;
      const boxB = anchor === first ? candidateBox : boxOf(anchor);
      const relation = relate(boxA, boxB);
      shapes.push(...distanceDrawing(boxA, boxB, relation));
      label = `${describeRelation(relation)}  ·  ${label}`;
    }

    const pair = preview ? null : currentPair();
    gap.element.hidden = mode !== "gap" || !a || !b || preview;
    if (pair) renderPair(pair, shapes);
    else if (!gap.element.hidden) {
      gap.update({
        ...{ value: null, text: missing, caption: "", notes: "", check: null },
        ...{ a: picked(a), b: picked(b) },
      });
      const box = first ?? second;
      const focus = box ? boxOf(box) : { left: 0, top: 0, right: size.width, bottom: size.height };
      place(gap.element, focus, [focus]);
    }

    many.element.hidden = mode !== "row" || !a;
    if (row) renderRow(row, shapes);
    else if (!many.element.hidden) {
      many.update({
        ...{ gaps: null, text: missing || "The other items are gone.", caption: "" },
        ...{ item: a ? nameOf(a) : "", container: "", filter: "all", across: 0, down: 0 },
        ...{ verdict: null, off: [], shown: null },
      });
      place(many.element, { left: 0, top: 0, right: size.width, bottom: 0 }, []);
    }

    details.element.hidden = !(
      a &&
      !preview &&
      mode !== "row" &&
      (mode === "element" || (missing && !b))
    );
    if (!details.element.hidden) renderDetails(first, missing);

    draw.element.hidden = !shape || drawing;
    if (shape) {
      const box = shapeBox(shape);
      if (shape.tool === "box") shapes.push(...outlineBox(box, "distance"));
      else {
        const { from, to } = shape;
        const local = (point: Point) => ({ x: point.x - scrollX, y: point.y - scrollY });
        shapes.push(...distanceLine({ from: local(from), to: local(to) }));
      }
      draw.update(shapeTitle(shape), shapeFacts(shape));
      if (drawing) label = shapeFacts(shape).join("  ");
      else place(draw.element, box, [box]);
    }

    const found = scanner.draw();
    if (found) shapes.push(...found.shapes);

    const at = paused ? null : byKeyboard ? keyboardPoint() : pointer;
    if (crosshair && at) shapes.push(...crosshairDrawing(at, toPage(at), size));
    host.svg.replaceChildren(...shapes);
    if (magnified) lens.draw(at, settings.zoom, shapes);
    placeBadge(badgeA, first && mode !== "row" ? boxOf(first) : null);
    placeBadge(badgeB, showsSecond ? boxOf(second) : null);

    if (found && !label) label = found.label;
    tag.hidden = !label;
    setText(tag, label);
    const beside = drawing && shape ? shapeBox(shape) : (candidateBox ?? found?.box);
    if (label && beside) {
      const lensBox = magnified && at ? [lensArea(at)] : [];
      place(tag, beside, [beside, ...(anchor ? [boxOf(anchor)] : []), ...lensBox]);
    }

    legend.hidden = !removeOutlines;
    scanner.element.hidden = !scanner.isOn() || !!panel;
    if (panel === "guides") guides.update(settings.guides, guidesShown, pageWidth);
    host.shield.classList.toggle("draw", mode === "draw");
    host.root.classList.toggle("hands-off", paused || mode === "off");
    if (!cardsShown && !shooting) {
      const cards = [gap.element, many.element, details.element, draw.element, scanner.element];
      for (const card of cards) card.hidden = true;
    }
    renderBar(pair, candidate, !!missing || (mode === "row" && !!a && !row));
    host.root.style.setProperty("--bar", `${bar.element.offsetHeight}px`);
  }

  /** Where the arrow keys are: the end of a drawn line, or the corner of the chosen element. */
  function keyboardPoint(): Point {
    if (shape) return { x: shape.to.x - scrollX, y: shape.to.y - scrollY };
    const element = alive(cursor) ?? alive(b) ?? alive(a);
    if (!element) return { x: innerWidth / 2, y: innerHeight / 2 };
    const { left, top } = boxOf(element);
    return { x: left, y: top };
  }

  function picked(element: Element | null): Picked {
    if (!element) return { name: "", size: "" };
    const box = boxOf(element);
    const size = lost(element) ? "" : `${formatNumber(width(box))} × ${formatNumber(height(box))}`;
    return { name: nameOf(element), size };
  }

  function renderPair(pair: Pair, shapes: SVGElement[]) {
    const { boxA, boxB, relation, metrics, chosen, check: result } = pair;
    shapes.push(
      ...(view === "align"
        ? alignmentDrawing(boxA, boxB, chosen?.id ?? null)
        : distanceDrawing(boxA, boxB, relation)),
    );
    const heading =
      view === "distance"
        ? distanceHeading(relation, metrics, chosen)
        : {
            value: null,
            text: chosen ? describeAlignment(chosen) : "Which edges should line up?",
            caption: "",
          };
    const verdict = targetProblem
      ? ({ kind: "wait", title: targetProblem, detail: "" } as const)
      : result.state === "choose"
        ? ({ kind: "wait", title: chooseText(), detail: "" } as const)
        : result.state === "done" && target
          ? {
              kind: result.verdict.pass ? ("pass" as const) : ("fail" as const),
              ...verdictWords(result, target),
            }
          : null;
    const kinds = { A: boxKind(pair.a), B: boxKind(pair.b) };
    const sameKind = kinds.A.name === kinds.B.name && !kinds.A.note;
    const notes = sameKind
      ? ""
      : Object.entries(kinds)
          .filter(([, kind]) => kind.note)
          .map(([letter, kind]) => `${letter}: ${kind.note}`)
          .join(" ");
    gap.update({
      ...heading,
      a: picked(pair.a),
      b: picked(pair.b),
      notes,
      check: {
        ...{ metrics, chosen: chosen?.id ?? null, align: view === "align", verdict },
        path:
          result.state === "done" && result.metric
            ? pagePath() + (leavesOut() ? ", without the part after ? or #" : "")
            : null,
      },
    });
    place(gap.element, between(boxA, boxB), [boxA, boxB]);
  }

  const inWindow = ({ left, top, right, bottom }: Box) =>
    right > 0 && bottom > 0 && left < innerWidth && top < innerHeight;

  function renderRow(row: NonNullable<ReturnType<typeof currentRow>>, shapes: SVGElement[]) {
    const { boxes, items, gaps, all, container } = row;
    const off = offGaps(gaps, target);
    shapes.push(...boxes.filter(inWindow).flatMap((box) => outlineBox(box, "a tint-a", true)));
    for (const item of gaps) {
      const first = boxes[item.a] as Box;
      const second = boxes[item.b] as Box;
      if (!inWindow(first) && !inWindow(second)) continue;
      const state = !target ? "" : off.includes(item) ? "off" : "right";
      const isShown = item.number === shownGap;
      if (isShown) shapes.push(...[first, second].flatMap((box) => outlineBox(box, "b")));
      shapes.push(...distanceDrawing(first, second, asRelation(item), state));
    }
    const verdict = targetProblem
      ? ({ kind: "wait", title: targetProblem, detail: "" } as const)
      : target && manyVerdict(gaps, target);
    many.update({
      gaps: gaps.length,
      text: `${gaps.length === 1 ? "gap" : "gaps"} between ${items.length} items`,
      caption: tally(gaps),
      item: `${items.length} × ${rowName(items)}`,
      container: `Inside ${nameOf(container)}`,
      filter: axisFilter,
      across: ofAxis(all, "x").length,
      down: ofAxis(all, "y").length,
      verdict:
        verdict && "pass" in verdict
          ? { ...verdict, kind: verdict.pass ? "pass" : "fail" }
          : verdict || null,
      off: target
        ? off.slice(0, 50).map((item) => ({
            ...{ number: item.number, between: item.between },
            text: offText(item, target as Target),
          }))
        : [],
      shown: shownGap,
    });
    const visible = boxes.filter(inWindow);
    const area = (visible.length ? visible : boxes).reduce((sum, box) => ({
      left: Math.min(sum.left, box.left),
      top: Math.min(sum.top, box.top),
      right: Math.max(sum.right, box.right),
      bottom: Math.max(sum.bottom, box.bottom),
    }));
    place(many.element, area, [area]);
  }

  function renderDetails(element: Element | null, missing: string) {
    if (!element) {
      details.update({
        size: missing,
        name: a ? nameOf(a) : "",
        note: "",
        facts: [],
        spacing: null,
        layout: null,
        hasLayout: false,
      });
      const { width: w } = viewport();
      place(details.element, { left: 0, top: 0, right: w, bottom: 0 }, []);
      return;
    }
    const box = boxOf(element);
    const style = getComputedStyle(element);
    const kind = boxKind(element);
    const layout = readLayout(element);
    const hasLayout = !!(layout.container || layout.item);
    details.update({
      size: `${formatNumber(width(box))} × ${formatPx(height(box))}`,
      name: nameOf(element),
      note: kind.note || "Includes padding and border.",
      facts: [
        ["X, Y on page", `${formatNumber(box.left + scrollX)}, ${formatNumber(box.top + scrollY)}`],
        ["display", style.display],
        ["position", style.position],
      ],
      spacing: settings.spacing ? readBoxModel(element) : null,
      layout: settings.layout && hasLayout ? layout : null,
      hasLayout,
    });
    place(details.element, box, [box]);
  }

  function renderBar(pair: Pair | null, candidate: Element | null, missing: boolean) {
    const hint = hintFor({
      mode,
      tool,
      paused,
      blocked: candidate ? blockedReason(candidate) : "",
      pinned: b ? 2 : a ? 1 : 0,
      lost: missing,
      replacing: replaced?.letter ?? null,
      view,
      needsChoice: !!pair && pair.metrics.length > 1 && !pair.chosen,
      offeredTarget: target ? "" : targetField().value.trim(),
      checked: pair?.check.state === "done" || (mode === "row" && !!target),
      drawn: !!shape && !drawing,
      crosshair,
      magnifier: magnified,
      scan: scanner.isOn(),
    });
    // While paused the bar is the only way back for people without a keyboard.
    bar.element.hidden = !cardsShown && !paused;
    bar.update({
      mode,
      tool,
      hint: message || hint,
      paused,
      outlined: !!removeOutlines,
      guides: guidesShown.columns || guidesShown.baseline,
      described: message ? null : described,
      crosshair,
      magnifier: magnified,
      zoom: settings.zoom,
      scan: scanner.isOn(),
    });
  }

  /** Runs once per frame and redraws only when something moved or changed. */
  function tick() {
    // Chrome clears the id when the extension is updated or removed under an open page.
    if (!chrome.runtime?.id) {
      close();
      return;
    }
    host.keepOnTop();
    // Something can move under a pointer that stands still.
    if (pointer && !paused && mode !== "draw" && mode !== "off" && ++frameCount % 10 === 0) {
      const next = elementAt(pointer);
      if (next !== hovered) hovered = next;
    }
    // A long list takes time to measure, so look at its other items less often.
    if (mode === "row" && ++rowFrames % 10 === 0) rowState = JSON.stringify(currentRow()?.boxes);
    const watched = [a, b, cursor, hovered, ...scanner.watched()].map((element) => {
      if (!element) return null;
      if (!element.isConnected) return "removed";
      return lost(element) ? "hidden" : Object.values(boxOf(element));
    });
    const state = JSON.stringify([
      watched,
      rowState,
      version,
      scrollX,
      scrollY,
      innerWidth,
      innerHeight,
      hoverId(),
    ]);
    if (state !== drawn) {
      drawn = state;
      render();
    }
    frame = requestAnimationFrame(tick);
  }

  function hoverId() {
    if (hovered !== lastHovered) {
      lastHovered = hovered;
      hoverChanges++;
    }
    return hoverChanges;
  }

  // --- Open and close ----------------------------------------------------------------------------

  /** The welcome pop-up can open the help. */
  function onMessage(received: unknown) {
    if (received === "help") openPanel("help");
  }

  function close() {
    stop.abort();
    cancelAnimationFrame(frame);
    clearTimeout(messageTimer);
    removeOutlines?.();
    lens.turnOff();
    chrome.runtime.onMessage?.removeListener(onMessage);
    releaseFocus();
    host.element.remove();
    onClose();
  }

  for (const type of BLOCKED_EVENTS) {
    window.addEventListener(type, onEvent, { capture: true, passive: false, signal: stop.signal });
  }
  for (const type of ["beforetoggle", "fullscreenchange"]) {
    window.addEventListener(
      type,
      (event) => {
        if (event.composedPath().includes(host.element)) event.stopImmediatePropagation();
        else host.restack();
      },
      { capture: true, signal: stop.signal },
    );
  }
  chrome.runtime.onMessage?.addListener(onMessage);
  openPanel(null);
  tick();
  loadSettings().then(
    (saved) => {
      // Someone quick, or a slow computer, can finish a check before the settings arrive.
      settings = {
        ...saved,
        lastTarget: settings.lastTarget || saved.lastTarget,
        guides: guidesChanged ? settings.guides : saved.guides,
      };
      if (!target && !gap.input.value) gap.input.value = saved.lastTarget;
      if (!target && !many.input.value) many.input.value = saved.lastTarget;
      version++;
    },
    () => console.info(`${NAME} could not read its settings, so it uses the defaults.`),
  );
  return close;
}
