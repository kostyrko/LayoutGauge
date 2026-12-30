import { formatNumber } from "./target.ts";

export interface ColumnSettings {
  count: number;
  gutter: number;
  margin: number;
  /** Percent, from 0 to 100. */
  opacity: number;
}
export interface BaselineSettings {
  row: number;
  offset: number;
}
export const DEFAULT_COLUMNS: ColumnSettings = { count: 12, gutter: 24, margin: 24, opacity: 20 };
export const DEFAULT_BASELINE: BaselineSettings = { row: 8, offset: 0 };

export interface Column {
  left: number;
  width: number;
}

/** Equal columns between the outer margins. Null when they don't fit. */
export function columns(pageWidth: number, settings: ColumnSettings): Column[] | null {
  const { count, gutter, margin } = settings;
  const width = (pageWidth - 2 * margin - (count - 1) * gutter) / count;
  if (!(width > 0)) return null;
  return Array.from({ length: count }, (_, index) => ({
    left: margin + index * (width + gutter),
    width,
  }));
}

export const describeColumns = (pageWidth: number, settings: ColumnSettings) => {
  const width = columns(pageWidth, settings)?.[0]?.width;
  return width === undefined
    ? "These columns don't fit in this window."
    : `Each column is ${formatNumber(width)} px wide.`;
};

/** Position of the first baseline at or below the top of the viewport. */
export function firstBaseline(scrollY: number, { row, offset }: BaselineSettings) {
  const position = (offset - scrollY) % row;
  return position < 0 ? position + row : position || 0;
}
