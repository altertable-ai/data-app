import { parseExpression } from './vega-lite-expression.ts';

export type Fields = Record<string, unknown>;

export function isRecord(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Text the spec writes, which may come in lines; blank text is none. */
export function textIn(value: unknown) {
  const text = Array.isArray(value) ? value.join(' ') : value;
  return typeof text === 'string' && text.trim() ? text : undefined;
}

/** The title a channel writes, on itself or its guide; null hides it. */
export function titleOf(def: Fields): string | null | undefined {
  for (const source of [def, def.axis, def.legend]) {
    if (!isRecord(source)) continue;
    if (source.title === null) return null;
    const title = textIn(source.title);
    if (title) return title;
  }
  return undefined;
}

/** Values that expressions and transforms share by name. */
export type Params = Map<string, unknown>;
export type Formula = (datum: unknown, params: Params) => unknown;

export const rowsFromHost =
  'data comes from the host. Remove it and pass rows.';
export const notVega = 'this is a Vega spec. Pass Vega-Lite instead.';
export const noMaps = 'maps are not supported.';
export const noSelections =
  'selections are not supported. Charts have their own tooltips and legends.';
export const pixelHint =
  'positions in pixels do not fit every width. Use datum, 0, "width" or "height".';

/** What to do instead, for features authors reach for often. */
export const hints: Record<string, string | undefined> = {
  url: rowsFromHost,
  values: rowsFromHost,
  sequence: rowsFromHost,
  datasets: rowsFromHost,
  graticule: noMaps,
  sphere: noMaps,
  projection: noMaps,
  latitude: noMaps,
  longitude: noMaps,
  latitude2: noMaps,
  longitude2: noMaps,
  select: noSelections,
  selection: noSelections,
  time: 'animation is not supported.',
  marks: notVega,
};

/** Collects what a spec sets that is left out, and what cannot be drawn. */
export type Report = ReturnType<typeof createReport>;

export function createReport() {
  const problems = new Set<string>();
  const ignored = new Set<string>();

  function decline(path: string, reason: string): undefined {
    problems.add(`${path}: ${reason}`);
    return undefined;
  }

  /** Sort a record's keys into read, ignored, and declined ones. */
  function checkKeys(
    value: Fields,
    path: string,
    read: readonly string[],
    style: ReadonlySet<string> = new Set()
  ) {
    for (const key of Object.keys(value)) {
      if (value[key] === undefined || read.includes(key)) continue;
      const at = path ? `${path}.${key}` : key;
      if (style.has(key)) ignored.add(at);
      else decline(at, hints[key] ?? 'this is not supported.');
    }
  }

  /** Read an expression whose failures name its place in the spec. */
  function formula(source: unknown, path: string): Formula | undefined {
    if (typeof source !== 'string')
      return decline(path, 'expected an expression.');
    try {
      const read = parseExpression(source);
      return (datum, params) => {
        try {
          return read({ datum, params });
        } catch (error) {
          throw new Error(`${path}: ${messageOf(error)}`);
        }
      };
    } catch (error) {
      return decline(path, messageOf(error));
    }
  }

  return { problems, ignored, decline, checkKeys, formula };
}

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}
