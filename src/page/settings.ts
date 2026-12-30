// Everything the ruler remembers, on this computer only.
import {
  type BaselineSettings,
  type ColumnSettings,
  DEFAULT_BASELINE,
  DEFAULT_COLUMNS,
} from "../core/guides.ts";
import { NAME } from "../core/name.ts";
import { DEFAULT_SCALE } from "../core/scale.ts";

export interface Guides {
  columns: ColumnSettings;
  baseline: BaselineSettings;
}
export interface Settings {
  lastTarget: string;
  /** The spacing scale for the page scan, as typed. */
  scale: string;
  /** Which card sections are open. */
  spacing: boolean;
  layout: boolean;
  /** How much the magnifier enlarges. */
  zoom: number;
  guides: Guides;
}

export const defaults = (): Settings => ({
  lastTarget: "",
  scale: DEFAULT_SCALE,
  spacing: false,
  layout: false,
  zoom: 3,
  guides: { columns: { ...DEFAULT_COLUMNS }, baseline: { ...DEFAULT_BASELINE } },
});

const GENERAL = "general";
const siteKey = () => `site:${location.host || "local files"}`;

export async function loadSettings(): Promise<Settings> {
  const base = defaults();
  const stored = await chrome.storage.local.get([GENERAL, siteKey()]);
  const guides = stored[siteKey()] as Partial<Guides> | undefined;
  return {
    ...base,
    ...(stored[GENERAL] as Partial<Settings> | undefined),
    guides: {
      columns: { ...base.guides.columns, ...guides?.columns },
      baseline: { ...base.guides.baseline, ...guides?.baseline },
    },
  };
}

export const saveGeneral = ({ lastTarget, scale, spacing, layout, zoom }: Settings) =>
  save({ [GENERAL]: { lastTarget, scale, spacing, layout, zoom } });

export const saveGuides = ({ guides }: Settings) => save({ [siteKey()]: guides });

export const clearSettings = () => chrome.storage.local.clear();

/** Saving fails after the extension is updated under an open page. Measuring still works. */
const save = (items: Record<string, unknown>) =>
  chrome.storage.local.set(items).catch(() => console.info(`${NAME} could not save settings.`));
