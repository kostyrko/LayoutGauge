import { nameOf, parent } from "./elements.ts";

export type Fact = [name: string, value: string];
export interface LayoutFacts {
  /** What this element does to its children. */
  container: Fact[] | null;
  /** Which parent places this element, and how. */
  item: { parent: string; facts: Fact[] } | null;
}

const gap = (value: string) => (value === "normal" ? "0px" : value);
const tracks = (value: string) => (value.length > 90 ? `${value.slice(0, 89)}…` : value);

const isFlex = (display: string) => display.endsWith("flex");
const isGrid = (display: string) => display.endsWith("grid");

function containerFacts(style: CSSStyleDeclaration): Fact[] | null {
  const shared: Fact[] = [
    ["Gap between rows", gap(style.rowGap)],
    ["Gap between columns", gap(style.columnGap)],
    ["justify-content", style.justifyContent],
    ["align-items", style.alignItems],
    ["align-content", style.alignContent],
  ];
  if (isFlex(style.display)) {
    return [
      ["Layout", style.display],
      ["Direction", style.flexDirection],
      ["Wrapping", style.flexWrap],
      ...shared,
    ];
  }
  if (isGrid(style.display)) {
    return [
      ["Layout", style.display],
      ["Columns", tracks(style.gridTemplateColumns)],
      ["Rows", tracks(style.gridTemplateRows)],
      ["Automatic flow", style.gridAutoFlow],
      ["justify-items", style.justifyItems],
      ...shared,
    ];
  }
  return null;
}

export function readLayout(element: Element): LayoutFacts {
  const style = getComputedStyle(element);
  const owner = parent(element);
  const ownerStyle = owner && getComputedStyle(owner);
  const outOfFlow = style.position === "absolute" || style.position === "fixed";
  const ownerFacts = ownerStyle && !outOfFlow ? containerFacts(ownerStyle) : null;

  let item: LayoutFacts["item"] = null;
  if (owner && ownerStyle && ownerFacts) {
    const own: Fact[] = isFlex(ownerStyle.display)
      ? [["This item: flex", `${style.flexGrow} ${style.flexShrink} ${style.flexBasis}`]]
      : [
          ["This item: grid-column", `${style.gridColumnStart} / ${style.gridColumnEnd}`],
          ["This item: grid-row", `${style.gridRowStart} / ${style.gridRowEnd}`],
          ["This item: justify-self", style.justifySelf],
        ];
    item = {
      parent: nameOf(owner),
      facts: [...own, ["This item: align-self", style.alignSelf], ...ownerFacts],
    };
  }
  return { container: containerFacts(style), item };
}
