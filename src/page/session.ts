import {
  type Box,
  boxFromPoints,
  height,
  lockToAxis,
  type Point,
  relate,
  width,
} from "../core/geometry.ts";
import { columns, firstBaseline } from "../core/guides.ts";
import { hintFor } from "../core/hints.ts";
import {
  alignMetrics,
  type Check,
  check,
  describeAlignment,
  describeRelation,
  distanceMetrics,
  type Metric,
  type MetricId,
  verdictText,
} from "../core/metrics.ts";
import { placeLabel } from "../core/place.ts";
import { aiText, type ElementInfo, type PairReport, resultText, sizeText } from "../core/report.ts";
import { formatNumber, formatPx, parseTarget, type Target } from "../core/target.ts";
import { overlayScale, readBoxModel } from "./box-model.ts";
import { drawCard, elementCard, gapCard } from "./cards.ts";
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
import { showOutlines } from "./outline.ts";
import {
  alignmentDrawing,
  baselineDrawing,
  boxModelDrawing,
  columnDrawing,
  createHost,
  distanceDrawing,
  distanceLine,
  outlineBox,
} from "./overlay.ts";
import { bottomBar, copyPanel, guidesPanel, helpPanel, outlineLegend } from "./panels.ts";
import { findAll, selectorFor } from "./selector.ts";
import { clearSettings, defaults, loadSettings, saveGeneral, saveGuides } from "./settings.ts";

type Mode = "gap" | "element" | "draw";
type Panel = "help" | "guides" | "copy";
/** Drawn shapes use page coordinates, so they stay in place while the page scrolls. */
interface Shape {
  tool: "box" | "line";
  from: Point;
  to: Point;
}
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

export function openRuler(onClose: () => void) {
  const host = createHost();
  const stop = new AbortController();
  let settings = defaults();

  let mode: Mode = "gap";
  let tool: Shape["tool"] = "box";
  let a: Element | null = null;
  let b: Element | null = null;
  /** Element chosen with the arrow keys before it is selected. */
  let cursor: Element | null = null;
  let hovered: Element | null = null;
  let pointer: Point | null = null;
  let pressed: Point | null = null;
  let alt = false;
  let view: "distance" | "align" = "distance";
  let chosenId: MetricId | null = null;
  let target: Target | null = null;
  let targetProblem = "";
  let shape: Shape | null = null;
  let drawing = false;
  let paused = false;
  /** The bar and the cards. Hiding them uncovers what is underneath. */
  let cardsShown = true;
  let removeOutlines: (() => void) | null = null;
  const guidesShown = { columns: false, baseline: false };
  let panel: Panel | null = null;
  let message = "";
  let messageTimer = 0;
  let pageFocus: Element | null = null;
  let frame = 0;
  let frameCount = 0;
  let lastHovered: Element | null = null;
  let hoverChanges = 0;
  let drawn = "";
  /** Raised by every change that is not visible in the measured boxes. */
  let version = 0;

  const gap = gapCard();
  const details = elementCard();
  const draw = drawCard();
  const bar = bottomBar();
  const help = helpPanel();
  const guides = guidesPanel();
  const manual = copyPanel();
  const legend = outlineLegend();
  const tag = h("div", { class: "tag" });
  const badgeA = h("div", { class: "badge a" }, "A");
  const badgeB = h("div", { class: "badge b" }, "B");
  const live = h("div", { class: "live", role: "status" });
  host.root.append(
    ...[legend, badgeA, badgeB, tag, gap.element, details.element, draw.element],
    ...[bar.element, guides.element, help, manual.element, live],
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

  // --- Actions -----------------------------------------------------------------------------------

  function announce(text: string) {
    message = text;
    setText(live, text);
    clearTimeout(messageTimer);
    messageTimer = window.setTimeout(() => {
      message = "";
      version++;
    }, MESSAGE_TIME);
    version++;
  }

  function resetCheck() {
    chosenId = null;
    target = null;
    targetProblem = "";
    view = "distance";
    gap.input.value = settings.lastTarget;
  }

  function clearSelection() {
    a = null;
    b = null;
    cursor = null;
    shape = null;
    drawing = false;
    resetCheck();
  }

  function pin(element: Element) {
    cursor = null;
    if (mode === "element" || !alive(a)) {
      if (element === b) b = null;
      a = element;
    } else if (element === a) {
      announce("That is already element A. Choose a different one.");
      return;
    } else {
      b = element;
    }
    resetCheck();
    const last = b ?? a;
    if (last) setText(live, `Selected ${nameOf(last)}`);
  }

  function setMode(next: Mode) {
    if (next === "draw" && mode === "draw") tool = tool === "box" ? "line" : "box";
    if (next === "draw" || mode === "draw") clearSelection();
    if (next === "element") b = null;
    if (next !== mode) resetCheck();
    mode = next;
    cursor = null;
  }

  function move(direction: Direction) {
    if (mode === "draw") {
      nudge(direction, 1);
      return;
    }
    const from = alive(cursor) ?? alive(b) ?? alive(a);
    if (!from) {
      cursor = alive(hovered) ?? document.body;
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

  function nudge(direction: Direction, by: number) {
    if (!shape) {
      const { width: w, height: h } = viewport();
      const start = { x: Math.round(w / 2 + scrollX), y: Math.round(h / 2 + scrollY) };
      shape = { tool, from: start, to: start };
    }
    const { to } = shape;
    const step = {
      parent: { x: 0, y: -by },
      child: { x: 0, y: by },
      previous: { x: -by, y: 0 },
      next: { x: by, y: 0 },
    }[direction];
    shape = { ...shape, to: { x: to.x + step.x, y: to.y + step.y } };
  }

  function focusTarget(replacement?: string) {
    if (!currentPair()) return;
    // A fast typist can be ahead of the next frame, and a hidden field can't take focus.
    cardsShown = true;
    render();
    if (replacement !== undefined) {
      gap.input.value = replacement;
      clearVerdict();
    }
    gap.input.focus({ preventScroll: true });
    if (replacement === undefined) gap.input.select();
  }

  function clearVerdict() {
    target = null;
    targetProblem = "";
  }

  function applyTarget() {
    const pair = currentPair();
    if (!pair) return;
    const parsed = parseTarget(gap.input.value, view === "align");
    if (!parsed.ok) {
      target = null;
      targetProblem = parsed.message;
      setText(live, targetProblem);
      return;
    }
    targetProblem = "";
    target = parsed.target;
    if (view === "distance") {
      settings.lastTarget = gap.input.value.trim();
      saveGeneral(settings);
    }
    releaseFocus();
    const result = readPair(pair.a, pair.b).check;
    setText(live, result.state === "done" ? verdictText(result, target) : chooseText());
  }

  const chooseText = () =>
    view === "align" ? "Choose which edges should line up." : "Choose which distance to check.";

  function confirm() {
    const element = alive(cursor);
    if (element) pin(element);
    else if (mode === "gap" && currentPair()) {
      if (gap.input.value.trim()) applyTarget();
      else focusTarget();
    } else if (mode === "gap" && alive(a)) cursor = a;
    else if (mode !== "draw" && hovered && !isFrame(hovered)) pin(hovered);
  }

  function chooseNext() {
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

  function toggleAlign() {
    if (!currentPair()) return;
    const next = view === "align" ? "distance" : "align";
    resetCheck();
    view = next;
    if (next === "align") gap.input.value = "0";
  }

  const infoOf = (element: Element): ElementInfo => {
    const selector = selectorFor(element);
    return {
      name: nameOf(element),
      box: boxKind(element).name,
      selector,
      matches: findAll(selector).length,
    };
  };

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
    return null;
  }

  async function copy(forAi: boolean) {
    const text = reportText(forAi);
    if (!text) {
      announce("Nothing to copy yet. Measure something first.");
      return;
    }
    if (await copyText(text, host.shadow)) {
      announce(forAi ? "Copied for AI" : "Copied");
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
    else if (b) {
      b = null;
      resetCheck();
    } else if (a) a = null;
    else close();
  }

  const actions: Record<ActionId, () => void> = {
    gap: () => setMode("gap"),
    element: () => setMode("element"),
    draw: () => setMode("draw"),
    parent: () => move("parent"),
    child: () => move("child"),
    previous: () => move("previous"),
    next: () => move("next"),
    confirm,
    back,
    new: clearSelection,
    target: focusTarget,
    choice: chooseNext,
    align: toggleAlign,
    copy: () => void copy(false),
    "copy-ai": () => void copy(true),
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
    target: () => focusTarget(),
    apply: applyTarget,
    close,
    forget: () => {
      settings = defaults();
      gap.input.value = "";
      clearVerdict();
      clearSettings().then(
        () => announce("Saved settings cleared"),
        () => announce("Chrome could not clear the settings. Reload the page and try again."),
      );
    },
  };

  // --- Input -------------------------------------------------------------------------------------

  function releaseFocus() {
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
      return;
    }
    if (event instanceof KeyboardEvent) {
      onKey(event, ours);
      return;
    }
    if (!ours) return;
    event.stopImmediatePropagation();
    const origin = path[0];
    if (!(origin instanceof Element)) return;
    if (origin === host.shield) onShield(event);
    else onControl(event, origin);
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

  function pickAt(point: Point) {
    const element = elementAt(point);
    if (!element) return;
    if (isFrame(element)) {
      announce(
        "Can't measure here: this is an embedded frame, and LayoutProof reads the main page only.",
      );
      return;
    }
    pin(element);
  }

  const toPage = ({ x, y }: Point): Point => ({ x: x + scrollX, y: y + scrollY });
  const drawTo = (current: Shape, point: Point, locked: boolean) => {
    const end = toPage(point);
    return locked && current.tool === "line" ? lockToAxis(current.from, end) : end;
  };

  function endDrawing() {
    drawing = false;
    if (shape && shape.from.x === shape.to.x && shape.from.y === shape.to.y) shape = null;
  }

  /** The shield would otherwise stop lists and panels inside the page from scrolling. */
  function scrollUnderPointer(event: WheelEvent) {
    if (event.ctrlKey || !event.cancelable) return;
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
    const by = { x: event.deltaX * unit, y: event.deltaY * unit };
    let element = elementAt({ x: event.clientX, y: event.clientY });
    for (; element; element = neighbourAbove(element)) {
      if (element === document.scrollingElement || element === document.body) return;
      const { overflowX, overflowY } = getComputedStyle(element);
      const { scrollTop, scrollLeft } = element;
      if (/auto|scroll/.test(overflowY) && by.y) element.scrollTop += by.y;
      if (/auto|scroll/.test(overflowX) && by.x) element.scrollLeft += by.x;
      if (element.scrollTop !== scrollTop || element.scrollLeft !== scrollLeft) {
        event.preventDefault();
        return;
      }
    }
  }
  const neighbourAbove = (element: Element): Element | null => {
    const root = element.getRootNode();
    return element.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
  };

  function onControl(event: Event, origin: Element) {
    version++;
    if (event.type === "mousedown" && !origin.closest("input, textarea, label, .panel")) {
      event.preventDefault();
    }
    if (event.type === "input" && origin === gap.input) clearVerdict();
    if (event.type === "input" && origin instanceof HTMLInputElement && origin.dataset.guide) {
      changeGuide(origin);
    }
    // "change" never leaves a shadow root, but "input" does.
    if (event.type === "input" && origin instanceof HTMLInputElement && origin.dataset.toggle) {
      toggleGuide(origin.dataset.toggle as "columns" | "baseline");
    }
    if (event.type !== "click") return;
    const control = origin.closest<HTMLElement>("[data-do], [data-choose]");
    if (!control) return;
    const { do: action, choose: metric } = control.dataset;
    if (metric) choose(metric as MetricId);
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

    if (event.key === "Tab") {
      event.preventDefault();
      moveFocus(event.shiftKey ? -1 : 1);
      return;
    }
    if (ours && typing) {
      if (event.key === "Escape") back();
      else if (event.key === "Enter" && origin === gap.input) applyTarget();
      else return;
      event.preventDefault();
      return;
    }
    const activates = event.key === "Enter" || event.key === " ";
    if (ours && activates && origin !== help) return;

    const scrolls = /^(Page(Up|Down)|Home|End| )$/.test(event.key) && !typing;
    const pressesPage = event.key === " " && document.activeElement !== document.body;
    if (!scrolls || pressesPage) event.preventDefault();
    if (event.altKey) return;
    if (panel === "help" || panel === "copy") {
      if (action === "back" || action === "help") back();
      return;
    }
    if (/^[\d.,-]$/.test(event.key)) focusTarget(event.key);
    else if (mode === "draw" && event.shiftKey && event.key.startsWith("Arrow") && action) {
      nudge(action as Direction, 10);
    } else if (action) actions[action]();
  }

  function moveFocus(by: 1 | -1) {
    const scope = panel === "help" ? help : panel === "copy" ? manual.element : host.root;
    const controls = [...scope.querySelectorAll<HTMLElement>("button, input, textarea")].filter(
      (element) => element.checkVisibility(),
    );
    const active = host.shadow.activeElement as HTMLElement | null;
    const index = active ? controls.indexOf(active) : by === 1 ? -1 : 0;
    controls[(index + by + controls.length) % controls.length]?.focus();
  }

  // --- Drawing -----------------------------------------------------------------------------------

  const shapeTitle = ({ tool: kind }: Shape) => (kind === "box" ? "Drawn box" : "Drawn line");
  function shapeFacts({ tool: kind, from, to }: Shape): string[] {
    const x = to.x - from.x;
    const y = to.y - from.y;
    return kind === "box"
      ? [`Size: ${formatNumber(Math.abs(x))} × ${formatPx(Math.abs(y))}`]
      : [
          `Length: ${formatPx(Math.hypot(x, y))}`,
          `X change: ${formatPx(x)}`,
          `Y change: ${formatPx(y)}`,
        ];
  }

  function shapeBox({ from, to }: Shape): Box {
    const box = boxFromPoints(from, to);
    return {
      left: box.left - scrollX,
      top: box.top - scrollY,
      right: box.right - scrollX,
      bottom: box.bottom - scrollY,
    };
  }

  function place(element: HTMLElement, focus: Box, avoid: Box[]) {
    const { offsetWidth, offsetHeight } = element;
    const spot = placeLabel({ width: offsetWidth, height: offsetHeight }, focus, avoid, viewport());
    element.style.transform = `translate(${Math.round(spot.x)}px, ${Math.round(spot.y)}px)`;
  }

  function placeBadge(badge: HTMLElement, box: Box | null) {
    badge.hidden = !box;
    if (!box) return;
    const x = Math.max(0, Math.min(box.left, window.innerWidth - 20));
    const y = Math.max(0, Math.min(box.top - 21, window.innerHeight - 20));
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

  /** The middle of the space between two boxes, where the eye already is. */
  const between = (first: Box, second: Box): Box => {
    const x = [first.left, first.right, second.left, second.right].sort((p, q) => p - q);
    const y = [first.top, first.bottom, second.top, second.bottom].sort((p, q) => p - q);
    return { left: x[1] ?? 0, right: x[2] ?? 0, top: y[1] ?? 0, bottom: y[2] ?? 0 };
  };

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
    const candidate = paused ? null : (alive(cursor) ?? alive(hovered));
    const candidateBox = candidate && boxOf(candidate);
    const missing = lostText();
    // Alt compares with A for a moment. Before B is selected, pointing already does the same.
    const compares = !!first && !!candidate && candidate !== first && !isFrame(candidate);
    const preview = compares && (alt || (mode === "gap" && !b));
    let label = "";

    if (first) {
      const box = boxOf(first);
      const model = mode === "element" && settings.spacing ? readBoxModel(first) : null;
      const scale = model && overlayScale(first);
      if (model && scale) shapes.push(...boxModelDrawing(box, model, scale));
      shapes.push(...outlineBox(box, "a tint-a"));
    }
    if (second && !preview) shapes.push(...outlineBox(boxOf(second), "b tint-b"));
    if (candidate && candidateBox && candidate !== first && candidate !== second) {
      shapes.push(...outlineBox(candidateBox, preview ? "b" : "hover", !preview));
      label = isFrame(candidate)
        ? "Can't measure inside this frame"
        : `${nameOf(candidate)}  ${formatNumber(width(candidateBox))} × ${formatPx(height(candidateBox))}`;
    }
    if (first && preview && candidateBox) {
      const relation = relate(boxOf(first), candidateBox);
      shapes.push(...distanceDrawing(boxOf(first), candidateBox, relation));
      label = `${describeRelation(relation)}  ·  ${label}`;
    }

    const pair = preview ? null : currentPair();
    gap.element.hidden = mode !== "gap" || !b || preview;
    if (pair) renderPair(pair, shapes);
    else if (!gap.element.hidden) {
      const names = { a: a ? nameOf(a) : "", b: b ? nameOf(b) : "" };
      gap.update({ heading: missing, ...names, notes: "", check: null });
      const box = first ?? second;
      const focus = box ? boxOf(box) : { left: 0, top: 0, right: size.width, bottom: size.height };
      place(gap.element, focus, [focus]);
    }

    details.element.hidden = !(a && !preview && (mode === "element" || (missing && !b)));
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

    host.svg.replaceChildren(...shapes);
    placeBadge(badgeA, first && boxOf(first));
    placeBadge(badgeB, second && !preview ? boxOf(second) : null);

    tag.hidden = !label;
    setText(tag, label);
    const beside = drawing && shape ? shapeBox(shape) : candidateBox;
    if (label && beside) place(tag, beside, [beside, ...(first ? [boxOf(first)] : [])]);

    legend.hidden = !removeOutlines;
    if (panel === "guides") guides.update(settings.guides, guidesShown, pageWidth);
    host.shield.classList.toggle("draw", mode === "draw");
    host.root.classList.toggle("paused", paused);
    if (!cardsShown) {
      for (const card of [gap.element, details.element, draw.element]) card.hidden = true;
    }
    renderBar(pair, candidate, !!missing);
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
        ? describeRelation(relation)
        : chosen
          ? describeAlignment(chosen)
          : "Which edges should line up?";
    const verdict = targetProblem
      ? ({ kind: "wait", text: targetProblem } as const)
      : result.state === "choose"
        ? ({ kind: "wait", text: chooseText() } as const)
        : result.state === "done" && target
          ? {
              kind: result.verdict.pass ? ("pass" as const) : ("fail" as const),
              text: verdictText(result, target),
            }
          : null;
    const kinds = { A: boxKind(pair.a), B: boxKind(pair.b) };
    const sameKind = kinds.A.name === kinds.B.name && !kinds.A.note;
    const notes = sameKind
      ? `Measured between their border boxes.`
      : Object.entries(kinds)
          .map(([letter, kind]) => `${letter}: ${kind.name}. ${kind.note}`)
          .join(" ");
    gap.update({
      heading,
      a: nameOf(pair.a),
      b: nameOf(pair.b),
      notes,
      check: { metrics, chosen: chosen?.id ?? null, align: view === "align", verdict },
    });
    place(gap.element, between(boxA, boxB), [boxA, boxB]);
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
      note: kind.note || "Border box: includes padding and border.",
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
      overFrame: !!candidate && isFrame(candidate),
      pinned: b ? 2 : a ? 1 : 0,
      lost: missing,
      view,
      needsChoice: !!pair && pair.metrics.length > 1 && !pair.chosen,
      offeredTarget: target ? "" : gap.input.value.trim(),
      checked: pair?.check.state === "done",
      drawn: !!shape && !drawing,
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
    if (pointer && !paused && mode !== "draw" && ++frameCount % 10 === 0) {
      const next = elementAt(pointer);
      if (next !== hovered) hovered = next;
    }
    const watched = [a, b, cursor, hovered].map((element) => {
      if (!element) return null;
      return lost(element) ? "lost" : Object.values(boxOf(element));
    });
    const state = JSON.stringify([
      watched,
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

  function close() {
    stop.abort();
    cancelAnimationFrame(frame);
    clearTimeout(messageTimer);
    removeOutlines?.();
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
  openPanel(null);
  tick();
  loadSettings().then(
    (saved) => {
      settings = saved;
      if (!target && !gap.input.value) gap.input.value = saved.lastTarget;
      version++;
    },
    () => console.info("LayoutProof could not read its settings, so it uses the defaults."),
  );
  return close;
}
