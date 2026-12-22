import {
  aliases,
  channelNames,
  channelReader,
  type Channel,
  type ChannelName,
} from './vega-lite-channel.ts';
import { expandMark, isComposite } from './vega-lite-composite.ts';
import type { Row } from './vega-lite-data.ts';
import {
  hints,
  isRecord,
  noMaps,
  notVega,
  rowsFromHost,
  textIn,
  type Fields,
  type Formula,
  type Params,
  type Report,
} from './vega-lite-report.ts';
import {
  readTransforms,
  readValues,
  type Step,
} from './vega-lite-transform.ts';

// Reads a view into a tree of marks and channels, without any rows.

export type View = { steps: Step[]; data: Row[] | undefined; path: string } & (
  | UnitView
  | {
      kind: 'layer';
      children: View[];
      resolve: Resolve;
      /** The layer that measures along an axis of its own. */
      end: View | undefined;
    }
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
  orient?: 'horizontal' | 'vertical' | undefined;
  /** The color the spec gives every mark, which tells layers apart. */
  color?: string | undefined;
  text?: string | undefined;
  url?: string | undefined;
  anchor?: 'start' | 'end' | undefined;
  placement?: 'above' | 'below' | undefined;
  /** What a composite mark needs from this part. */
  part?: Part | undefined;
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

/** Read a spec's views, and the values its expressions share by name. */
export function readViews(
  input: Fields,
  report: Report
): { view: View; params: Params } | undefined {
  const formulas: { name: string; read: Formula }[] = [];
  const { decline, ignored, checkKeys } = report;
  const readChannel = channelReader(report, param =>
    formulas.some(({ name }) => name === param)
  );
  if (typeof input.$schema === 'string' && /\/vega\//.test(input.$schema))
    decline('$schema', notVega);
  const { data } = input;
  if (data !== undefined && data !== null) {
    if (!isRecord(data)) decline('data', 'expected an object.');
    else checkKeys(data, 'data', ['name']);
  }
  const view = readView({ ...input, data: undefined }, '', new Map());
  // Vega-Lite's own schema is expected, not a choice the SDK overrides.
  ignored.delete('$schema');
  if (!view || report.problems.size) return undefined;
  const params: Params = new Map();
  for (const { name, read } of formulas)
    params.set(name, read(undefined, params));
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
      if (read) formulas.push({ name, read });
    }
  }

  function readView(
    view: Fields,
    path: string,
    inherited: Raw,
    titled = false
  ): View | undefined {
    const at = pathsIn(path);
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
            textIn(isRecord(item?.title) ? item.title.text : item?.title)
          ),
          columns:
            kind === 'hconcat'
              ? items.length
              : kind === 'vconcat'
                ? 1
                : readColumns(view.columns, at('columns')),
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
        // Lines at a constant mark a value on the first axis.
        const measured = children.filter(
          child => !(child.kind === 'unit' && isConstant(child))
        );
        const apart = resolve.y === 'independent';
        if (apart && measured.length !== 2)
          decline(
            at('resolve.scale.y'),
            'independent scales need exactly two layers, besides lines at a constant.'
          );
        return faceted(
          wrap({
            kind: 'layer',
            children,
            resolve,
            end: apart ? measured[1] : undefined,
          }),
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
            wrap({ kind: 'layer', children, resolve: {}, end: undefined }),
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
    const at = pathsIn(path);
    const unit = readUnit(view.mark, at('mark'), channels, at('encoding'));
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
    const wrapped = outer.get('facet');
    return {
      kind: 'facet',
      row: channels.row,
      column: channels.column,
      facet: channels.facet,
      columns:
        wrapped && isRecord(wrapped.def)
          ? readColumns(wrapped.def.columns, `${wrapped.path}.columns`)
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
    const at = pathsIn(path);
    const { facet } = view;
    if (!isRecord(facet) || !isRecord(view.spec))
      return decline(at('facet'), 'expected facet and spec.');
    const grid = facet.row !== undefined || facet.column !== undefined;
    if (grid) checkKeys(facet, at('facet'), ['row', 'column']);
    const [row, column] = ['row', 'column'].map(name =>
      isRecord(facet[name])
        ? readFacetChannel({ def: facet[name], path: at(`facet.${name}`) })
        : undefined
    );
    const child = readView(view.spec, at('spec'), new Map());
    if (!child) return undefined;
    return {
      kind: 'facet' as const,
      row,
      column,
      facet: grid
        ? undefined
        : readFacetChannel({ def: facet, path: at('facet') }),
      columns: readColumns(view.columns, at('columns')),
      child,
      resolve: readResolve(view.resolve, at('resolve')),
    };
  }

  function readRepeat(view: Fields, path: string) {
    const at = pathsIn(path);
    const { repeat, spec } = view;
    if (!isRecord(spec)) return decline(at('spec'), 'expected a view.');
    const lists: unknown = Array.isArray(repeat) ? { repeat } : repeat;
    if (!isRecord(lists))
      return decline(at('repeat'), 'expected a list of columns.');
    checkKeys(lists, at('repeat'), ['repeat', 'row', 'column', 'layer']);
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
          const child = readView(filled as Fields, at('spec'), new Map());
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
            : readColumns(view.columns, at('columns')),
      resolve: readResolve(view.resolve, at('resolve')),
    };
  }

  function readColumns(value: unknown, path: string): number | undefined {
    if (value === undefined) return undefined;
    return typeof value === 'number' && Number.isInteger(value) && value > 0
      ? value
      : decline(path, 'expected a whole number of columns.');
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
              ? {
                  ...parent,
                  // A constant replaces the column, not how it is shown.
                  ...('datum' in def && {
                    field: undefined,
                    aggregate: undefined,
                    bin: undefined,
                    timeUnit: undefined,
                  }),
                  ...def,
                }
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
            ? noMaps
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
      text: textIn(def.text),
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
const decorative: ReadonlySet<string> = new Set([
  'color',
  'size',
  'shape',
  'opacity',
  'strokeDash',
  'strokeWidth',
  'description',
]);
export function channelsOf(unit: UnitView): Channel[] {
  return [
    ...Object.values(unit.channels),
    ...unit.detail,
    ...unit.order,
    ...(unit.tooltip ?? []),
  ].flatMap(channel => [
    channel,
    ...channel.conditions.map(({ channel: branch }) => branch),
  ]);
}

/** A mark that draws no data, such as a line at a target. */
export function isConstant(unit: UnitView) {
  return !channelsOf(unit).some(channel => channel.field || channel.aggregate);
}

/** Names a view's properties by their place in the spec. */
function pathsIn(path: string) {
  return (key: string) => (path ? `${path}.${key}` : key);
}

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
