import type { HtmlRequest } from './html-page.tsx';
import { parseVisualization } from './spec.ts';

/** A lakehouse result with rows as records, as `@altertable/lakehouse` returns them, or
 * as arrays in column order, as `@altertable/data-app-bun` and the HTTP API do. */
export type LakehouseResult = {
  columns: readonly { name: string }[];
  rows: readonly (Record<string, unknown> | unknown[])[];
};

export type VisualizationHtmlOptions = {
  /** Drawn above the visualization, and names it. */
  title?: string;
  /** Page width in CSS pixels. The height follows the content, and content
   * that cannot shrink, such as a long journey, widens the page.
   * @default 800
   */
  width?: number;
  /** @default 'light' */
  theme?: 'light' | 'dark';
};

/** Draw a query result as one HTML page that loads nothing else, for a browser to
 * screenshot once `window.__altertableScreenshotReady` is true. The spec is
 * checked against the result first, so an unknown field, a column of the wrong
 * kind or an empty result throws. */
export function renderVisualizationHtml(
  result: LakehouseResult,
  spec: unknown,
  { title, width = 800, theme = 'light' }: VisualizationHtmlOptions = {}
): string {
  const rows = readRows(result);
  if (!rows.length) {
    throw new Error('The query returned no rows to draw.');
  }

  const padding = 16;
  if (!(width > 2 * padding && width < Infinity)) {
    throw new RangeError(`Page width ${width} leaves no room to draw.`);
  }

  const request: HtmlRequest = {
    ...parseVisualization({ spec, rows }),
    title,
    width,
    padding,
    theme,
  };

  // Text such as `</script>` in a row must not end the element that holds it.
  const json = JSON.stringify(request).replaceAll('<', '\\u003c');

  return VISUALIZATION_HTML.replace('REQUEST_JSON', () => json);
}

function readRows({ columns, rows }: LakehouseResult) {
  return rows.map(row =>
    Array.isArray(row)
      ? Object.fromEntries(columns.map(({ name }, i) => [name, row[i]]))
      : row
  );
}

/** html-page.html with its script and styles inlined by `scripts/build.ts`. */
declare const VISUALIZATION_HTML: string;
