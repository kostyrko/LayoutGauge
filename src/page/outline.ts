import { HOST_TAG } from "./elements.ts";

export interface OutlineType {
  name: string;
  color: string;
  line: string;
  selector: string;
}

/** Later entries win, so a link inside a paragraph counts as interactive. */
export const OUTLINE_TYPES: OutlineType[] = [
  {
    name: "Containers",
    color: "#7a7a7a",
    line: "dotted",
    selector:
      "div, section, article, main, header, footer, nav, aside, ul, ol, dl, table, thead, tbody, tr",
  },
  {
    name: "Text",
    color: "#0a7cff",
    line: "solid",
    selector:
      "p, h1, h2, h3, h4, h5, h6, span, li, dt, dd, blockquote, pre, code, td, th, strong, em, small, figcaption",
  },
  {
    name: "Media",
    color: "#a033ff",
    line: "double",
    selector: "img, picture, video, audio, canvas, svg, iframe, object, embed, figure",
  },
  {
    name: "Forms",
    color: "#d97706",
    line: "dashed",
    selector: "form, fieldset, label, input, select, textarea, meter, progress",
  },
  {
    name: "Interactive",
    color: "#e0116b",
    line: "solid",
    selector:
      "a[href], button, summary, [role=button], [role=link], [role=tab], [role=menuitem], [tabindex='0']",
  },
];

/**
 * Colours the page with one stylesheet instead of one box per element, so long pages keep
 * scrolling smoothly. Outlines never change the layout.
 */
export function showOutlines(): () => void {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(
    OUTLINE_TYPES.map(({ selector, color, line }) => {
      const size = line === "double" ? "3px" : "1px";
      return `:is(${selector}):not(${HOST_TAG}) { outline: ${size} ${line} ${color} !important; outline-offset: -1px !important; }`;
    }).join("\n"),
  );
  const roots = [document, ...openShadowRoots(document)];
  for (const root of roots) root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
  return () => {
    for (const root of roots) {
      root.adoptedStyleSheets = root.adoptedStyleSheets.filter((item) => item !== sheet);
    }
  };
}

function openShadowRoots(root: Document | ShadowRoot): ShadowRoot[] {
  return [...root.querySelectorAll("*")].flatMap((element) =>
    element.shadowRoot && element.localName !== HOST_TAG
      ? [element.shadowRoot, ...openShadowRoots(element.shadowRoot)]
      : [],
  );
}
