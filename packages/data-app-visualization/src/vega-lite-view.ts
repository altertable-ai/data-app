import type { ScaleType } from './plot-scale.ts';
import { expandMark, isComposite } from './vega-lite-composite.ts';
import { fieldOf, type Field, type Row } from './vega-lite-data.ts';
import { isLasting } from './vega-lite-dates.ts';
import { datePattern, numberPattern } from './vega-lite-format.ts';
import { pixelHint } from './vega-lite-marks.ts';
import {
  isRecord,
  type Fields,
  type Formula,
  type Params,
  type Report,
} from './vega-lite-report.ts';
import { aggregates, type Aggregate } from './vega-lite-statistics.ts';
import {
  dateTimeOf,
  readBinOptions,
  readChannelImpute,
  readPredicate,
  readTimeUnit,
  readTransforms,
  readValues,
  stackOffsets,
  type BinChoice,
  type ImputeOptions,
  type Predicate,
  type StackOffset,
  type Step,
  type UnitChoice,
} from './vega-lite-transform.ts';

// Reads a view into a tree of marks and channels, without any rows.

export type View = { steps: Step[]; data: Row[] | undefined; path: string } & (
  | UnitView
  | { kind: 'layer'; children: View[]; resolve: Resolve }
  | {
      kind: 'concat';
      children: View[];
      titles: (string | undefined)[];
      /** Undefined lets the page decide. */
      columns: number | undefined;
      resolve: Resolve;
    }
  | {
      kind: 'facet';
      row: Channel | undefined;
      column: Channel | undefined;
      facet: Channel | undefined;
      columns: number | undefined;
      child: View;
      resolve: Resolve;
    }
);
export type Resolve = Partial<Record<string, 'shared' | 'independent'>>;

export type UnitView = {
  kind: 'unit';
  mark: Mark;
  options: MarkOptions;
  channels: Partial<Record<ChannelName, Channel>>;
  tooltip: Channel[] | undefined;
  detail: Channel[];
  order: Channel[];
};

const marks = [
  'line',
  'area',
  'bar',
  'arc',
  'rect',
  'point',
  'circle',
  'square',
  'rule',
  'text',
  'tick',
  'trail',
  'image',
] as const;
type Mark = (typeof marks)[number];
/** The parts of a composite mark that draw unlike a plain mark. */
const parts = ['median', 'whisker', 'band'] as const;
type Part = (typeof parts)[number];
type MarkOptions = {
  orient: 'horizontal' | 'vertical' | undefined;
  /** The color the spec gives every mark, which tells layers apart. */
  color: string | undefined;
  text: string | undefined;
  url: string | undefined;
  anchor: 'start' | 'end' | undefined;
  placement: 'above' | 'below' | undefined;
  /** What a composite mark needs from this part. */
  part: Part | undefined;
};

const channelNames = [
  'x',
  'y',
  'x2',
  'y2',
  'xOffset',
  'yOffset',
  'theta',
  'theta2',
  'radius',
  'radius2',
  'color',
  'size',
  'shape',
  'opacity',
  'strokeDash',
  'strokeWidth',
  'angle',
  'text',
  'url',
  'href',
  'description',
] as const;
export type ChannelName = (typeof channelNames)[number];
/** Channels that set the same thing on our marks. */
const aliases: Record<string, ChannelName> = {
  fill: 'color',
  stroke: 'color',
  fillOpacity: 'opacity',
  strokeOpacity: 'opacity',
};

type FieldType = 'quantitative' | 'temporal' | 'ordinal' | 'nominal';
export type Channel = {
  path: string;
  type: FieldType;
  field: Field | undefined;
  aggregate: Aggregate | undefined;
  /** The column read from the row that `argmin` or `argmax` finds. */
  best: Field | undefined;
  unit: UnitChoice | undefined;
  bin: BinChoice | undefined;
  /** A value in the data's terms, placed by the scale. */
  datum: Formula | undefined;
  /** A value as drawn, which skips the scale. */
  value: Formula | undefined;
  /** The title the spec writes; null hides it. */
  title: string | null | undefined;
  /** Names the channel when the spec does not. */
  name: string;
  guide: Guide;
  scale: Scale;
  sort: Sort | undefined;
  stack: StackOffset | false | undefined;
  /** Sits in the middle of its part of a stack, as a label does. */
  centered: boolean;
  impute: ImputeOptions | undefined;
  conditions: { test: Predicate; channel: Channel }[];
};
type Guide = {
  hidden: boolean;
  format: ((value: unknown) => string) | undefined;
  values: unknown[] | undefined;
  label: Formula | undefined;
};
type ColorScaleType = 'threshold' | 'quantile' | 'quantize' | 'bin-ordinal';
export type Scale = {
  /** Draw the data's own colors or sizes. */
  raw: boolean;
  type: ScaleType | 'band' | ColorScaleType | undefined;
  domain: unknown[] | undefined;
  union: unknown[] | undefined;
  min: unknown;
  max: unknown;
  middle: number | undefined;
  reverse: boolean;
  zero: boolean | undefined;
  nice: boolean;
  exponent: number | undefined;
  base: number | undefined;
  constant: number | undefined;
  /** How many colors a `quantile` or `quantize` scale has. */
  count: number;
};
export type Sort =
  | { by: 'value'; descending: boolean }
  | { by: 'row' }
  | { by: 'list'; values: unknown[] }
  | { by: 'channel'; channel: ChannelName; descending: boolean }
  | {
      by: 'field';
      field: Field | undefined;
      op: Aggregate;
      descending: boolean;
    };

/** A channel as written, before the mark that reads it is known. */
export type Raw = Map<
  string,
  {
    def: unknown;
    path: string;
    /** The column to name, where a composite mark reads one it computed. */
    name?: string;
  }
>;

const style = {
  view: new Set([
    '$schema',
    'width',
    'height',
    'autosize',
    'background',
    'padding',
    'config',
    'view',
    'title',
    'description',
    'name',
    'usermeta',
    'align',
    'bounds',
    'center',
    'spacing',
  ]),
  channel: new Set(['header', 'timeUnitBand', 'band']),
  scale: new Set([
    'align',
    'bins',
    'clamp',
    'interpolate',
    'padding',
    'paddingInner',
    'paddingOuter',
    'range',
    'rangeMax',
    'rangeMin',
    'round',
    'scheme',
  ]),
  resolve: new Set(['axis', 'legend']),
};

const markStyle = new Set([
  'align',
  'angle',
  'aria',
  'aspect',
  'bandSize',
  'baseline',
  'binSpacing',
  'blend',
  'borders',
  'box',
  'clip',
  'color',
  'continuousBandSize',
  'cornerRadius',
  'cornerRadiusBottomLeft',
  'cornerRadiusBottomRight',
  'cornerRadiusEnd',
  'cornerRadiusTopLeft',
  'cornerRadiusTopRight',
  'cursor',
  'description',
  'dir',
  'discreteBandSize',
  'dx',
  'dy',
  'ellipsis',
  'fill',
  'fillOpacity',
  'filled',
  'font',
  'fontSize',
  'fontStyle',
  'fontWeight',
  'height',
  'innerRadius',
  'interpolate',
  'invalid',
  'limit',
  'line',
  'lineBreak',
  'lineHeight',
  'median',
  'minBandSize',
  'opacity',
  'order',
  'outerRadius',
  'outliers',
  'padAngle',
  'point',
  'radius',
  'radius2',
  'radiusOffset',
  'rule',
  'shape',
  'size',
  'smooth',
  'stroke',
  'strokeCap',
  'strokeDash',
  'strokeDashOffset',
  'strokeJoin',
  'strokeMiterLimit',
  'strokeOffset',
  'strokeOpacity',
  'strokeWidth',
  'style',
  'tension',
  'theta',
  'theta2',
  'thetaOffset',
  'thickness',
  'ticks',
  'tooltip',
  'width',
  'xOffset',
  'x2Offset',
  'yOffset',
  'y2Offset',
]);

/** What to do instead, for features authors reach for often. */
export const hints: Record<string, string | undefined> = {
  url: 'data comes from the host. Remove it and pass rows.',
  values: 'data comes from the host. Remove it and pass rows.',
  sequence: 'data comes from the host. Remove it and pass rows.',
  graticule: 'maps are not supported.',
  sphere: 'maps are not supported.',
  projection: 'maps are not supported.',
  latitude: 'maps are not supported.',
  longitude: 'maps are not supported.',
  latitude2: 'maps are not supported.',
  longitude2: 'maps are not supported.',
  datasets: 'data comes from the host. Remove it and pass rows.',
  select:
    'selections are not supported. Charts have their own tooltips and legends.',
  selection:
    'selections are not supported. Charts have their own tooltips and legends.',
  time: 'animation is not supported.',
  marks: 'this is a Vega spec. Pass Vega-Lite instead.',
};

const rowsFromHost = 'data comes from the host. Remove it and pass rows.';

export function readViews(input: Fields, report: Report) {
  const params: { name: string; read: Formula }[] = [];
  const { decline, ignored, checkKeys } = report;
  if (typeof input.$schema === 'string' && /\/vega\//.test(input.$schema))
    decline('$schema', hints.marks ?? '');
  const { data } = input;
  if (data !== undefined && data !== null) {
    if (!isRecord(data)) decline('data', 'expected an object.');
    else checkKeys(data, 'data', ['name']);
  }
  const view = readView({ ...input, data: undefined }, '', new Map());
  // Vega-Lite's own schema is expected, not a choice the SDK overrides.
  ignored.delete('$schema');
  return { view, params };

  function readParams(value: unknown, path: string) {
    if (value === undefined) return;
    if (!Array.isArray(value)) {
      decline(path, 'expected a list.');
      return;
    }
    for (const [index, item] of value.entries()) {
      const at = `${path}[${index}]`;
      if (!isRecord(item) || typeof item.name !== 'string') {
        decline(at, 'expected { name, value }.');
        continue;
      }
      checkKeys(item, at, ['name', 'value', 'expr'], new Set(['bind']));
      const { name, value: constant } = item;
      const read =
        item.expr === undefined
          ? () => constant
          : report.formula(item.expr, `${at}.expr`);
      if (read) params.push({ name, read });
    }
  }

  function readView(
    view: Fields,
    path: string,
    inherited: Raw,
    titled = false
  ): View | undefined {
    function at(key: string) {
      return path ? `${path}.${key}` : key;
    }
    readParams(view.params, at('params'));
    const steps = readTransforms(view.transform, at('transform'), report);
    let rows: Row[] | undefined;
    if (view.data !== undefined && view.data !== null) {
      if (!isRecord(view.data)) decline(at('data'), 'expected an object.');
      else if (view.data.url !== undefined)
        decline(at('data.url'), rowsFromHost);
      else if (
        view.data.values !== undefined ||
        view.data.sequence !== undefined
      )
        rows = readValues(view.data, at('data'), report);
      else checkKeys(view.data, at('data'), ['name']);
    }
    const shared = { steps, data: rows, path };
    const kind = compositions.find(name => view[name] !== undefined) ?? 'mark';
    const read = [
      'params',
      'transform',
      'data',
      'resolve',
      ...(titled ? ['title'] : []),
    ];
    const hidden = new Set(style.view);
    if (titled) hidden.delete('title');

    switch (kind) {
      case 'repeat':
        checkKeys(view, path, [...read, 'repeat', 'spec', 'columns'], hidden);
        return wrap(readRepeat(view, path));
      case 'facet':
        checkKeys(view, path, [...read, 'facet', 'spec', 'columns'], hidden);
        return wrap(readFacet(view, path));
      case 'concat':
      case 'hconcat':
      case 'vconcat': {
        checkKeys(view, path, [...read, kind, 'columns'], hidden);
        const items = view[kind];
        if (!Array.isArray(items) || !items.length)
          return decline(at(kind), 'expected at least one view.');
        const children = items.map((item: unknown, index) =>
          isRecord(item)
            ? readView(item, `${at(kind)}[${index}]`, new Map(), true)
            : decline(`${at(kind)}[${index}]`, 'expected an object.')
        );
        if (!children.every(child => child !== undefined)) return undefined;
        return wrap({
          kind: 'concat',
          children,
          titles: items.map(item =>
            textOf(isRecord(item?.title) ? item.title.text : item?.title)
          ),
          columns:
            kind === 'hconcat'
              ? items.length
              : kind === 'vconcat'
                ? 1
                : typeof view.columns === 'number'
                  ? view.columns
                  : undefined,
          resolve: readResolve(view.resolve, at('resolve')),
        });
      }
      case 'layer': {
        checkKeys(view, path, [...read, 'layer', 'encoding'], hidden);
        const items = view.layer;
        if (!Array.isArray(items) || !items.length)
          return decline(at('layer'), 'expected at least one layer.');
        const { own, outer } = splitFacets(
          mergeChannels(inherited, view.encoding, at('encoding'))
        );
        const children = items.map((item: unknown, index) =>
          isRecord(item)
            ? readView(item, `${at('layer')}[${index}]`, own)
            : decline(`${at('layer')}[${index}]`, 'expected an object.')
        );
        if (!children.every(child => child !== undefined)) return undefined;
        const given = readResolve(view.resolve, at('resolve'));
        // Beside a row or column channel, it is about the small multiples.
        const resolve = outer.size ? {} : given;
        if (resolve.x === 'independent')
          decline(at('resolve.scale.x'), 'layers share their x axis.');
        if (resolve.y === 'independent' && children.length !== 2)
          decline(
            at('resolve.scale.y'),
            'independent scales need exactly two layers.'
          );
        return faceted(
          wrap({ kind: 'layer', children, resolve }),
          outer,
          given
        );
      }
      case 'mark': {
        const { own, outer } = splitFacets(
          mergeChannels(inherited, view.encoding, at('encoding'))
        );
        const type = isRecord(view.mark) ? view.mark.type : view.mark;
        const given = readResolve(view.resolve, at('resolve'));
        if (view.resolve !== undefined && !outer.size)
          ignored.add(at('resolve'));
        checkKeys(view, path, [...read, 'mark', 'encoding'], hidden);
        if (isComposite(type)) {
          const parts = expandMark(
            {
              type,
              options: isRecord(view.mark) ? view.mark : {},
              path: at('mark'),
            },
            own,
            report
          );
          if (!parts) return undefined;
          const children = parts.map(part =>
            readUnitView(part.view, path, part.channels)
          );
          if (!children.every(child => child !== undefined)) return undefined;
          return faceted(
            wrap({ kind: 'layer', children, resolve: {} }),
            outer,
            given
          );
        }
        const unit = readUnit(view.mark, at('mark'), own, at('encoding'));
        return unit && faceted(wrap(unit), outer, given);
      }
    }

    function wrap<T extends object>(node: T | undefined) {
      return node && ({ ...shared, ...node } as T & typeof shared);
    }
  }

  /** One part of a composite mark. */
  function readUnitView(view: Fields, path: string, channels: Raw) {
    const steps = readTransforms(view.transform, path || 'mark', report);
    const at = path ? `${path}.` : '';
    const unit = readUnit(view.mark, `${at}mark`, channels, `${at}encoding`);
    return unit && { ...unit, steps, data: undefined, path };
  }

  function faceted(
    view: View | undefined,
    outer: Raw,
    resolve: Resolve
  ): View | undefined {
    if (!view || !outer.size) return view;
    const channels = Object.fromEntries(
      [...outer].map(([name, raw]) => [name, readFacetChannel(raw)])
    );
    const columns = outer.get('facet')?.def;
    return {
      kind: 'facet',
      row: channels.row,
      column: channels.column,
      facet: channels.facet,
      columns:
        isRecord(columns) && typeof columns.columns === 'number'
          ? columns.columns
          : undefined,
      child: { ...view, steps: [], data: undefined },
      resolve,
      // The transforms run once, before the rows are split.
      steps: view.steps,
      data: view.data,
      path: view.path,
    };
  }

  function readFacetChannel({ def, path }: { def: unknown; path: string }) {
    const { columns: _, ...rest } = isRecord(def) ? def : {};
    return readChannel(rest, path, 'facet');
  }

  function readFacet(view: Fields, path: string) {
    const at = path ? `${path}.` : '';
    const { facet } = view;
    if (!isRecord(facet) || !isRecord(view.spec))
      return decline(`${at}facet`, 'expected facet and spec.');
    const grid = facet.row !== undefined || facet.column !== undefined;
    if (grid) checkKeys(facet, `${at}facet`, ['row', 'column']);
    const [row, column] = ['row', 'column'].map(name =>
      isRecord(facet[name])
        ? readFacetChannel({ def: facet[name], path: `${at}facet.${name}` })
        : undefined
    );
    const child = readView(view.spec, `${at}spec`, new Map());
    if (!child) return undefined;
    return {
      kind: 'facet' as const,
      row,
      column,
      facet: grid
        ? undefined
        : readFacetChannel({ def: facet, path: `${at}facet` }),
      columns: typeof view.columns === 'number' ? view.columns : undefined,
      child,
      resolve: readResolve(view.resolve, `${at}resolve`),
    };
  }

  function readRepeat(view: Fields, path: string) {
    const at = path ? `${path}.` : '';
    const { repeat, spec } = view;
    if (!isRecord(spec)) return decline(`${at}spec`, 'expected a view.');
    const lists: unknown = Array.isArray(repeat) ? { repeat } : repeat;
    if (!isRecord(lists))
      return decline(`${at}repeat`, 'expected a list of columns.');
    checkKeys(lists, `${at}repeat`, ['repeat', 'row', 'column', 'layer']);
    function names(list: unknown): (string | undefined)[] {
      return Array.isArray(list) && list.length
        ? list.map(String)
        : [undefined];
    }
    const children: View[] = [];
    for (const row of names(lists.row))
      for (const column of names(lists.column))
        for (const each of names(lists.repeat)) {
          const place = { row, column, repeat: each };
          const layers = names(lists.layer);
          const filled =
            layers[0] === undefined
              ? fillRepeat(spec, place)
              : {
                  layer: layers.map(layer =>
                    fillRepeat(spec, { ...place, layer })
                  ),
                };
          const child = readView(filled as Fields, `${at}spec`, new Map());
          if (!child) return undefined;
          children.push(child);
        }
    return {
      kind: 'concat' as const,
      children,
      titles: children.map(() => undefined),
      columns:
        lists.column !== undefined
          ? names(lists.column).length
          : lists.row !== undefined
            ? 1
            : typeof view.columns === 'number'
              ? view.columns
              : undefined,
      resolve: readResolve(view.resolve, `${at}resolve`),
    };
  }

  function readResolve(value: unknown, path: string): Resolve {
    if (value === undefined) return {};
    if (!isRecord(value)) {
      decline(path, 'expected an object.');
      return {};
    }
    checkKeys(value, path, ['scale'], style.resolve);
    if (value.scale === undefined) return {};
    if (!isRecord(value.scale)) {
      decline(`${path}.scale`, 'expected an object.');
      return {};
    }
    const resolve: Resolve = {};
    for (const [name, mode] of Object.entries(value.scale)) {
      if (mode === 'shared' || mode === 'independent')
        resolve[aliases[name] ?? name] = mode;
      else
        decline(`${path}.scale.${name}`, 'expected "shared" or "independent".');
    }
    return resolve;
  }

  function mergeChannels(inherited: Raw, value: unknown, path: string): Raw {
    const merged: Raw = new Map(inherited);
    if (value === undefined) return merged;
    if (!isRecord(value)) {
      decline(path, 'expected an object.');
      return merged;
    }
    for (const [name, def] of Object.entries(value)) {
      if (def === undefined) continue;
      const at = `${path}.${name}`;
      if (def === null) merged.delete(name);
      else {
        const parent = inherited.get(name)?.def;
        merged.set(name, {
          def:
            isRecord(def) && isRecord(parent) && !('value' in def)
              ? { ...parent, ...def }
              : def,
          path: at,
        });
      }
    }
    return merged;
  }

  function readUnit(
    value: unknown,
    path: string,
    raw: Raw,
    encoding: string
  ): UnitView | undefined {
    const def = isRecord(value) ? value : { type: value };
    const mark = marks.find(name => name === def.type);
    if (!mark)
      return decline(
        path,
        def.type === undefined
          ? `expected one of ${marks.join(', ')}.`
          : def.type === 'geoshape'
            ? 'maps are not supported.'
            : `${JSON.stringify(def.type)} is not a Vega-Lite mark.`
      );
    const placed = mark === 'text' ? ['align', 'baseline', 'dx', 'dy'] : [];
    checkKeys(
      def,
      path,
      [
        'type',
        'orient',
        'part',
        ...placed,
        ...(mark === 'text' ? ['text'] : []),
        ...(mark === 'image' ? ['url'] : []),
      ],
      markStyle
    );
    const unit: UnitView = {
      kind: 'unit',
      mark,
      options: readOptions(def),
      channels: {},
      tooltip: undefined,
      detail: [],
      order: [],
    };
    for (const [name, { def: channel, path: at, name: column }] of raw) {
      if (name === 'tooltip' || name === 'detail' || name === 'order') {
        const items: unknown[] = Array.isArray(channel) ? channel : [channel];
        const read = items.flatMap((item, index) => {
          const place = Array.isArray(channel) ? `${at}[${index}]` : at;
          if (isRecord(item) && 'value' in item) {
            ignored.add(place);
            return [];
          }
          return isRecord(item) ? (readChannel(item, place, name) ?? []) : [];
        });
        if (name !== 'tooltip') unit[name] = read;
        else if (read.length) unit.tooltip = read;
        continue;
      }
      if (name === 'key') {
        ignored.add(at);
        continue;
      }
      const known =
        aliases[name] ?? channelNames.find(candidate => candidate === name);
      if (!known) {
        decline(at, hints[name] ?? 'this is not a Vega-Lite channel.');
        continue;
      }
      if (!isRecord(channel)) {
        decline(at, 'expected an object.');
        continue;
      }
      if (decorative.has(known) && isPlainValue(channel)) {
        ignored.add(at);
        continue;
      }
      const current = unit.channels[known];
      const read = readChannel(channel, at, known);
      if (!read) continue;
      if (column) read.name = column;
      // `fill` and `stroke` both color a mark; the one with data says more.
      if (current && (current.field || current.conditions.length)) {
        if (read.field && read.field.name !== current.field?.name)
          decline(at, 'a mark has one color and one opacity. Use one channel.');
        else ignored.add(at);
      } else {
        if (current) ignored.add(current.path);
        unit.channels[known] = read;
      }
    }
    for (const [name, base] of ranges) {
      const [end, start] = [unit.channels[name], unit.channels[base]];
      // Both ends of a range are read alike, and only the first needs a type.
      if (end && start) end.type = start.type;
    }
    if (!raw.has('longitude') && !raw.has('latitude'))
      checkChannels(unit, path, encoding);
    return unit;
  }

  /** Name the channels a mark cannot do without. */
  function checkChannels(unit: UnitView, path: string, encoding: string) {
    const { channels, mark, options } = unit;
    const placed = channels.x || channels.y;
    if (mark === 'arc') {
      if (placed)
        decline(
          path,
          'arcs share one center. Use theta and radius, not x or y.'
        );
      else if (!channels.theta && !channels.radius)
        decline(`${encoding}.theta`, '"arc" marks need this channel.');
    } else if (
      !placed &&
      !channels.theta &&
      !channels.radius &&
      mark !== 'text'
    )
      decline(encoding, `"${mark}" marks need an x or y channel.`);
    if ((mark === 'line' || mark === 'area' || mark === 'trail') && placed)
      for (const name of ['x', 'y'] as const)
        if (!channels[name])
          decline(`${encoding}.${name}`, `"${mark}" marks need this channel.`);
    if (mark === 'text' && !channels.text && options.text === undefined)
      decline(`${encoding}.text`, '"text" marks need this channel.');
    if (mark === 'image' && !channels.url && options.url === undefined)
      decline(`${encoding}.url`, '"image" marks need this channel.');
    for (const [name, base] of [
      ...ranges,
      ['xOffset', 'x'],
      ['yOffset', 'y'],
    ] as const)
      if (channels[name] && !channels[base])
        decline(channels[name].path, `this needs the ${base} channel.`);
  }

  function readOptions(def: Fields): MarkOptions {
    const color = [def.color, def.fill, def.stroke].find(
      item => typeof item === 'string'
    );
    const [dx, dy] = [Number(def.dx ?? 0), Number(def.dy ?? 0)];
    return {
      orient:
        def.orient === 'horizontal' || def.orient === 'vertical'
          ? def.orient
          : undefined,
      color,
      text: textOf(def.text),
      url: typeof def.url === 'string' ? def.url : undefined,
      anchor:
        def.align === 'left' || (def.align === undefined && dx > 0)
          ? 'start'
          : def.align === 'right' || (def.align === undefined && dx < 0)
            ? 'end'
            : undefined,
      placement:
        dy < 0 || (!dy && /bottom/.test(String(def.baseline)))
          ? 'above'
          : dy > 0 || /top/.test(String(def.baseline))
            ? 'below'
            : undefined,
      part: parts.find(name => name === def.part),
    };
  }

  function readChannel(
    def: Fields,
    path: string,
    name: string
  ): Channel | undefined {
    checkKeys(
      def,
      path,
      [
        'field',
        'type',
        'aggregate',
        'timeUnit',
        'bin',
        'title',
        'axis',
        'legend',
        'scale',
        'sort',
        'stack',
        'impute',
        'format',
        'formatType',
        'labelExpr',
        'datum',
        'value',
        'condition',
        'bandPosition',
      ],
      style.channel
    );
    const stack = readStack(def.stack, `${path}.stack`);
    if (def.bandPosition !== undefined && !stack)
      ignored.add(`${path}.bandPosition`);
    const { aggregate } = def;
    let op: Aggregate | undefined;
    let best: Field | undefined;
    if (isRecord(aggregate)) {
      const kind = (['argmin', 'argmax'] as const).find(
        key => typeof aggregate[key] === 'string'
      );
      if (!kind)
        return decline(
          `${path}.aggregate`,
          'expected { argmax } or { argmin }.'
        );
      op = kind;
      best =
        typeof def.field === 'string'
          ? fieldOf(def.field, `${path}.field`)
          : undefined;
      if (!best) return decline(`${path}.field`, 'expected a column name.');
    } else if (aggregate !== undefined) {
      op = aggregates.find(known => known === aggregate);
      if (!op || op === 'values' || op === 'argmin' || op === 'argmax')
        return decline(
          `${path}.aggregate`,
          `expected ${aggregates.filter(known => !/^arg|^values/.test(known)).join(', ')}.`
        );
    }
    const source =
      best && isRecord(aggregate) ? aggregate[op ?? ''] : def.field;
    let field: Field | undefined;
    if (source !== undefined) {
      field =
        typeof source === 'string'
          ? fieldOf(source, `${path}.field`)
          : undefined;
      if (!field)
        return decline(
          `${path}.field`,
          isRecord(source) && 'repeat' in source
            ? 'this needs a repeated view.'
            : 'expected a column name.'
        );
    }
    const unit =
      def.timeUnit === undefined || def.timeUnit === null
        ? undefined
        : readTimeUnit(def.timeUnit, `${path}.timeUnit`, report);
    const bin =
      def.bin === undefined || def.bin === null || def.bin === false
        ? undefined
        : readBinOptions(
            def.bin,
            `${path}.bin`,
            report,
            /\.(x|y)$/.test(path) ? 10 : 6
          );
    const conditions = readConditions(def.condition, path, name);
    if (
      /^[xy]2?$/.test(name) &&
      (typeof def.value === 'number' || typeof def.value === 'string') &&
      ![0, 'width', 'height'].includes(def.value)
    )
      decline(`${path}.value`, pixelHint);
    const constant = readConstant(def.value, `${path}.value`);
    const datum = readConstant(def.datum, `${path}.datum`);
    if (!field && op !== 'count' && !constant && !datum && !conditions.length)
      return decline(`${path}.field`, 'expected a column name.');
    const type = readType(def, path, unit);
    const guide = readGuides(def, path, type);
    const scale = readScale(def.scale, `${path}.scale`);
    const colors = ['threshold', 'quantile', 'quantize', 'bin-ordinal'];
    if (name !== 'color' && scale.type && colors.includes(scale.type))
      decline(`${path}.scale.type`, 'only colors can use this scale.');
    return {
      path,
      type,
      field,
      aggregate: op,
      best,
      unit,
      bin,
      datum,
      value: constant,
      title: titleOf(def),
      name: nameOf(op, best ?? field),
      guide,
      scale,
      sort: readSort(def.sort, `${path}.sort`),
      stack,
      centered: def.bandPosition === 0.5,
      impute: isRecord(def.impute)
        ? readChannelImpute(def.impute, `${path}.impute`, report)
        : undefined,
      conditions,
    };
  }

  function readConstant(value: unknown, path: string): Formula | undefined {
    if (value === undefined) return undefined;
    if (isRecord(value) && 'expr' in value)
      return report.formula(value.expr, `${path}.expr`);
    if (isRecord(value) && typeof value.param === 'string') {
      const { param } = value;
      return (_, values: Params) => values.get(param);
    }
    const date = dateTimeOf(value);
    return () => date ?? value;
  }

  function readConditions(value: unknown, path: string, name: string) {
    if (value === undefined) return [];
    const items = Array.isArray(value) ? value : [value];
    return items.flatMap((item: unknown, index) => {
      const at = Array.isArray(value)
        ? `${path}.condition[${index}]`
        : `${path}.condition`;
      if (!isRecord(item)) {
        decline(at, 'expected an object.');
        return [];
      }
      const { test, param, empty: _, ...rest } = item;
      const known =
        typeof param === 'string' && params.some(entry => entry.name === param);
      if (test === undefined && !known) {
        decline(
          at,
          typeof param === 'string' ? (hints.select ?? '') : 'expected a test.'
        );
        return [];
      }
      const predicate = readPredicate(test ?? { param }, `${at}.test`, report);
      const channel = readChannel(rest, at, name);
      return predicate && channel ? [{ test: predicate, channel }] : [];
    });
  }

  function readType(
    def: Fields,
    path: string,
    unit: UnitChoice | undefined
  ): FieldType {
    // Units that repeat, such as months, are places in a cycle, not in time.
    const repeats = unit && 'unit' in unit && !isLasting(unit.unit);
    if (def.type !== undefined) {
      const type = fieldTypes.find(known => known === def.type);
      if (type) return repeats && type === 'temporal' ? 'ordinal' : type;
      decline(
        `${path}.type`,
        def.type === 'geojson'
          ? 'maps are not supported.'
          : `expected ${fieldTypes.join(', ')}.`
      );
    }
    if (def.aggregate !== undefined)
      return isRecord(def.aggregate) ? 'nominal' : 'quantitative';
    if (def.bin) return 'quantitative';
    if (unit) return repeats ? 'ordinal' : 'temporal';
    if (def.datum !== undefined) {
      if (typeof def.datum === 'number') return 'quantitative';
      if (dateTimeOf(def.datum)) return 'temporal';
    }
    return Array.isArray(def.sort) ? 'ordinal' : 'nominal';
  }

  function readGuides(def: Fields, path: string, type: FieldType): Guide {
    const guide: Guide = {
      hidden: def.axis === null || def.legend === null,
      format: undefined,
      values: undefined,
      label: undefined,
    };
    for (const [source, at] of [
      [def, path],
      [def.axis, `${path}.axis`],
      [def.legend, `${path}.legend`],
      [def.header, `${path}.header`],
    ] as const) {
      if (!isRecord(source)) continue;
      if (source !== def)
        for (const key of Object.keys(source))
          if (
            !['title', 'format', 'formatType', 'values', 'labelExpr'].includes(
              key
            )
          )
            ignored.add(`${at}.${key}`);
      if (source.format !== undefined) {
        const time =
          source.formatType === 'time' ||
          (source.formatType !== 'number' &&
            (type === 'temporal' || def.timeUnit !== undefined));
        const pattern = typeof source.format === 'string' ? source.format : '';
        const number = time ? undefined : numberPattern(pattern);
        if (time) {
          const write = datePattern(pattern);
          guide.format = value =>
            write(value instanceof Date ? value : new Date(Number(value)));
        } else if (number) guide.format = value => number(Number(value));
        else ignored.add(`${at}.format`);
      }
      if (source === def) continue;
      if (Array.isArray(source.values)) guide.values = source.values;
      else if (source.values !== undefined)
        decline(`${at}.values`, 'expected a list.');
      if (source.labelExpr !== undefined)
        guide.label = report.formula(source.labelExpr, `${at}.labelExpr`);
    }
    return guide;
  }

  function readScale(value: unknown, path: string): Scale {
    const def = isRecord(value) ? value : {};
    if (value !== undefined && value !== null && !isRecord(value))
      decline(path, 'expected an object.');
    checkKeys(
      def,
      path,
      [
        'type',
        'domain',
        'domainMin',
        'domainMax',
        'domainMid',
        'reverse',
        'zero',
        'nice',
        'exponent',
        'base',
        'constant',
      ],
      style.scale
    );
    const type = scaleTypes[String(def.type)];
    if (def.type !== undefined && !type)
      decline(
        `${path}.type`,
        `${JSON.stringify(def.type)} is not supported here.`
      );
    const union = isRecord(def.domain) ? def.domain.unionWith : undefined;
    if (
      def.domain !== undefined &&
      def.domain !== 'unaggregated' &&
      !Array.isArray(def.domain) &&
      !Array.isArray(union)
    )
      decline(
        `${path}.domain`,
        isRecord(def.domain) ? (hints.select ?? '') : 'expected a list.'
      );
    function number(key: string) {
      const item = def[key];
      if (item === undefined || typeof item === 'number') return item;
      return decline(`${path}.${key}`, 'expected a number.');
    }
    function dates(items: unknown) {
      return Array.isArray(items)
        ? items.map(item => dateTimeOf(item) ?? item)
        : undefined;
    }
    return {
      raw: value === null,
      type,
      domain: dates(def.domain),
      union: dates(union),
      min: dateTimeOf(def.domainMin) ?? def.domainMin,
      max: dateTimeOf(def.domainMax) ?? def.domainMax,
      middle: number('domainMid'),
      reverse: def.reverse === true,
      zero: typeof def.zero === 'boolean' ? def.zero : undefined,
      nice: def.nice !== false,
      exponent: number('exponent'),
      base: number('base'),
      constant: number('constant'),
      count: Array.isArray(def.range) ? Math.max(2, def.range.length) : 5,
    };
  }

  function readSort(value: unknown, path: string): Sort | undefined {
    if (value === undefined) return undefined;
    if (value === null) return { by: 'row' };
    if (value === 'ascending' || value === 'descending')
      return { by: 'value', descending: value === 'descending' };
    if (Array.isArray(value))
      return {
        by: 'list',
        values: value.map((item: unknown) => dateTimeOf(item) ?? item),
      };
    function known(item: unknown) {
      const name = String(item);
      return aliases[name] ?? channelNames.find(channel => channel === name);
    }
    if (typeof value === 'string') {
      const channel = known(value.replace(/^-/, ''));
      if (channel)
        return { by: 'channel', channel, descending: value.startsWith('-') };
    } else if (isRecord(value)) {
      checkKeys(value, path, ['field', 'op', 'order', 'encoding']);
      const descending = value.order === 'descending';
      const channel = known(value.encoding);
      if (channel) return { by: 'channel', channel, descending };
      const op = aggregates.find(name => name === (value.op ?? 'min'));
      const field =
        typeof value.field === 'string'
          ? fieldOf(value.field, `${path}.field`)
          : undefined;
      if (op && (field || op === 'count'))
        return { by: 'field', field, op, descending };
    }
    return decline(
      path,
      'expected "ascending", "descending", null, a list, a channel, or { field, op, order }.'
    );
  }

  function readStack(value: unknown, path: string) {
    if (value === undefined) return undefined;
    if (value === null || value === false) return false;
    if (value === true) return 'zero';
    return (
      stackOffsets.find(name => name === value) ??
      decline(path, `expected ${stackOffsets.join(', ')}, or null.`)
    );
  }
}

const ranges = [
  ['x2', 'x'],
  ['y2', 'y'],
  ['theta2', 'theta'],
  ['radius2', 'radius'],
] as const;
const compositions = [
  'repeat',
  'facet',
  'concat',
  'hconcat',
  'vconcat',
  'layer',
  'mark',
] as const;
const fieldTypes = ['quantitative', 'temporal', 'ordinal', 'nominal'] as const;
const decorative: ReadonlySet<string> = new Set([
  'color',
  'size',
  'shape',
  'opacity',
  'strokeDash',
  'strokeWidth',
  'description',
]);
const scaleTypes: Record<string, Scale['type']> = {
  linear: 'linear',
  log: 'log',
  pow: 'pow',
  sqrt: 'sqrt',
  symlog: 'symlog',
  time: 'time',
  utc: 'time',
  band: 'band',
  point: 'band',
  ordinal: 'band',
  sequential: 'linear',
  threshold: 'threshold',
  quantile: 'quantile',
  quantize: 'quantize',
  'bin-ordinal': 'bin-ordinal',
};

/** Facets sit outside the view, so they are read apart from its channels. */
function splitFacets(channels: Raw) {
  const [own, outer]: [Raw, Raw] = [new Map(), new Map()];
  for (const [name, raw] of channels)
    (name === 'row' || name === 'column' || name === 'facet' ? outer : own).set(
      name,
      raw
    );
  return { own, outer };
}

/** Replace each `{ "repeat": "column" }` with the column's name. */
function fillRepeat(
  value: unknown,
  names: Record<string, string | undefined>
): unknown {
  if (Array.isArray(value)) return value.map(item => fillRepeat(item, names));
  if (!isRecord(value)) return value;
  const keys = Object.keys(value);
  if (keys.length === 1 && typeof value.repeat === 'string')
    return names[value.repeat] ?? value;
  return Object.fromEntries(
    keys.map(key => [key, fillRepeat(value[key], names)])
  );
}

/** A channel set to one drawn value, such as a color, instead of data. */
function isPlainValue(def: Fields) {
  return 'value' in def && def.condition === undefined;
}

function nameOf(op: Aggregate | undefined, field: Field | undefined) {
  if (op === 'count' || !field) return 'Count';
  return op && op !== 'argmin' && op !== 'argmax'
    ? `${op.charAt(0).toUpperCase()}${op.slice(1)} of ${field.name}`
    : field.name;
}

export function textOf(value: unknown) {
  const text = Array.isArray(value) ? value.join(' ') : value;
  return typeof text === 'string' && text.trim() ? text : undefined;
}

function titleOf(def: Fields) {
  for (const source of [def, def.axis, def.legend]) {
    if (!isRecord(source)) continue;
    if (source.title === null) return null;
    const title = textOf(source.title);
    if (title) return title;
  }
  return undefined;
}
