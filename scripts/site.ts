// Builds the website into _site: the home page, and the documents from docs/ as pages.
// It uses dist/ruler.js for the live example, so run `npm run build` first.
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { Marked } from "marked";
import { KEY_GROUPS } from "../src/page/keys.ts";

const root = resolve(import.meta.dirname, "..");
const out = join(root, "_site");
const read = (path: string) => readFile(join(root, path), "utf8");
// GitHub Actions sets the current name, so links stay right after the repository is renamed.
const repo = `https://github.com/${process.env.GITHUB_REPOSITORY ?? "kostyrko/LayoutGauge"}`;
const site = "https://kostyrko.github.io/LayoutGauge";
/** The extension's address in the Chrome Web Store. Set it when Google has approved it, not before. */
const store = process.env.STORE_URL ?? "";
/** Set this to true when the command is on npm, not before. */
const onNpm = Boolean(process.env.ON_NPM);

const GUIDE = [
  "measure-a-gap",
  "check-a-target",
  "copy-a-result",
  "margins-and-padding",
  "rows-and-pages",
  "more-tools",
];

const escapeHtml = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
const slug = (html: string) =>
  html
    .replace(/<[^>]+>|&[^;]+;|[^\w\s-]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-");

/** An animated recording, or its last frame for people who asked for less motion. */
const picture = (name: string, alt: string) =>
  `<picture class="recording"><source srcset="images/${name}.png" media="(prefers-reduced-motion: reduce)" /><img src="images/${name}.gif" alt="${escapeHtml(alt)}" width="760" height="520" loading="lazy" /></picture>`;

/** Links between the Markdown files become links between the pages. */
function pageLink(href: string) {
  if (/^https?:/.test(href)) return href;
  const [, name = "", hash = ""] = /([^/]*?)(?:\.md)?(#.*)?$/.exec(href) ?? [];
  if (href.endsWith("guide/README.md")) return "guide.html";
  // For developers, who are in the repository anyway.
  if (name === "agents-and-ci") return `${repo}/blob/HEAD/docs/agents-and-ci.md${hash}`;
  if (GUIDE.includes(name)) return `guide.html${hash || `#${name}`}`;
  return `${name.toLowerCase()}.html${hash}`;
}

function toHtml(markdown: string, { shift = 0, firstId = "" } = {}) {
  let id = firstId;
  const marked = new Marked({
    renderer: {
      heading({ tokens, depth }) {
        const text = this.parser.parseInline(tokens);
        const level = depth + shift;
        const own = id || slug(text);
        id = "";
        return `<h${level} id="${own}">${text}</h${level}>\n`;
      },
      link({ href, tokens }) {
        return `<a href="${pageLink(href)}">${this.parser.parseInline(tokens)}</a>`;
      },
      image({ href, text }) {
        return picture(href.replace(/^.*\/|\.gif$/g, ""), text);
      },
    },
  });
  return (marked.parse(markdown) as string)
    .replaceAll("<table>", '<div class="table"><table>')
    .replaceAll("</table>", "</table></div>");
}

const keyTables = () =>
  KEY_GROUPS.map(
    ({ title, keys }) =>
      `<h3>${title}</h3><div class="table"><table class="keys"><tbody>${keys
        .map(
          ({ shown, text }) =>
            `<tr><th scope="row"><kbd>${escapeHtml(shown)}</kbd></th><td>${escapeHtml(text)}</td></tr>`,
        )
        .join("")}</tbody></table></div>`,
  ).join("\n");

async function guidePage() {
  const parts = await Promise.all(GUIDE.map((name) => read(`docs/guide/${name}.md`)));
  const contents = GUIDE.map((name, index) => {
    const title = /^# (.+)/.exec(parts[index] ?? "")?.[1] ?? name;
    return `<li><a href="#${name}">${title}</a></li>`;
  });
  const sections = GUIDE.map((name, index) =>
    toHtml(parts[index] ?? "", { shift: 1, firstId: name }),
  );
  return `<div class="document">
<nav class="contents" aria-label="Guide"><ul>${contents.join("")}<li><a href="#keys">Every key</a></li></ul></nav>
<article>
<h1>Guide</h1>
<p>You can follow along without installing anything.</p>
<p><button type="button" class="button" data-start-ruler>Start the ruler on this page</button></p>
${sections.join("\n")}
<h2 id="keys">Every key</h2>
<p>Press <kbd>?</kbd> in the ruler to see this list.</p>
${keyTables()}
</article>
</div>`;
}

async function homePage() {
  const recordings = new Map<string, string>();
  for (const name of GUIDE.slice(0, 4)) {
    const alt = /!\[(.+?)\]/.exec(await read(`docs/guide/${name}.md`))?.[1] ?? "";
    recordings.set(name, picture(name, alt));
  }
  const report = /```text\n([\s\S]+?)\n```/.exec(await read("docs/guide/copy-a-result.md"))?.[1];
  if (!report) throw new Error("The guide has no example of Copy for AI");
  return (await read("site/home.html"))
    .replace(/\{\{recording:(.+?)\}\}/g, (_, name) => recordings.get(name) ?? "")
    .replace("{{ai-report}}", escapeHtml(report));
}

const plainPage = async (path: string) =>
  `<div class="document plain"><article>${toHtml(await read(path))}</article></div>`;

/** Keeps `{{#name}}…{{/name}}` when the name is true, and `{{^name}}…{{/name}}` when it is false. */
const choose = (text: string, name: string, on: boolean) =>
  text.replace(
    new RegExp(`\\{\\{([#^])${name}\\}\\}\\n?([\\s\\S]*?)\\{\\{/${name}\\}\\}`, "g"),
    (_, mark, inside) => ((mark === "#") === on ? inside : ""),
  );

/** The install page tells people only what works today. */
async function installPage() {
  const home = process.env.SITE_URL ?? site;
  const [command, config] = onNpm
    ? ["npx -y layoutgauge", { command: "npx", args: ["-y", "layoutgauge", "mcp"] }]
    : [
        'node "$PWD/dist-cli/layoutgauge.js"',
        { command: "node", args: ["/full/path/to/LayoutGauge/dist-cli/layoutgauge.js", "mcp"] },
      ];
  const values: Record<string, string> = {
    repo,
    store,
    zip: `${repo}/releases/latest/download/layoutgauge.zip`,
    command,
    config: JSON.stringify(config, null, 2).replaceAll("\n", "\n    "),
    home: `${home}/`,
    page: `${home}/install.html`,
  };
  const text = choose(await read("site/install.md"), "store", store !== "");
  const markdown = choose(text, "npm", onNpm).replace(
    /\{\{(\w+)\}\}/g,
    (_, key) => values[key] ?? "",
  );
  return `<div class="document plain"><article>${toHtml(markdown)}</article></div>`;
}

const pages = {
  index: {
    title: "LayoutGauge: check spacing on any web page",
    description:
      "Click two elements, type 16±1, and see whether the spacing passes. You, an AI assistant or a test can check it again with the same rules.",
    content: await homePage(),
  },
  guide: {
    title: "Guide - LayoutGauge",
    description: "How to measure a gap, check it against a target and copy the result.",
    content: await guidePage(),
  },
  install: {
    title: "Install - LayoutGauge",
    description: "Add LayoutGauge to Chrome, and optionally connect an AI assistant.",
    content: await installPage(),
  },
  "how-we-measure": {
    title: "How we measure - LayoutGauge",
    description: "What LayoutGauge measures, how it rounds, and its known limits.",
    content: await plainPage("docs/how-we-measure.md"),
  },
  privacy: {
    title: "Privacy - LayoutGauge",
    description:
      "LayoutGauge sends nothing to us or to anyone else. What it reads, keeps and copies.",
    content: await plainPage("PRIVACY.md"),
  },
};

/** Stops the build when a link leads to a missing page or heading. */
function checkLinks(built: Map<string, string>) {
  for (const [page, html] of built) {
    for (const [, href = ""] of html.matchAll(/href="([^"]+)"/g)) {
      if (/^https?:|\.(css|png)$/.test(href)) continue;
      const [file, hash] = href.split("#");
      const linked = built.get(file || page);
      if (!linked || (hash && !linked.includes(`id="${hash}"`))) {
        throw new Error(`${page} has a broken link: ${href}`);
      }
    }
  }
}

const layout = await read("site/layout.html");
const built = new Map(
  Object.entries(pages).map(([name, page]) => {
    const values: Record<string, string> = { ...page, repo };
    const fill = (text: string) =>
      text.replace(/\{\{(\w+)\}\}/g, (all, key) => (key in values ? (values[key] ?? "") : all));
    // Twice, because the content has placeholders of its own.
    return [`${name}.html`, fill(fill(layout))];
  }),
);
checkLinks(built);

await rm(out, { recursive: true, force: true });
await mkdir(out);
for (const [file, html] of built) await writeFile(join(out, file), html);
const font = "node_modules/@fontsource-variable/archivo";
for (const [from, to] of [
  ["site/style.css", "style.css"],
  ["site/site.js", "site.js"],
  ["dist/ruler.js", "ruler.js"],
  ["site/icon.png", "icon.png"],
  ["docs/guide/images", "images"],
  [`${font}/files/archivo-latin-wdth-normal.woff2`, "archivo.woff2"],
  [`${font}/LICENSE`, "archivo-licence.txt"],
] as const) {
  await cp(join(root, from), join(out, to), { recursive: true });
}
console.log(`Built ${built.size} pages in _site`);
