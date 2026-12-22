import type { MetricFormat } from '@altertable/data-app/format';

/** The part of Vega-Lite the SDK draws. The parser accepts styling beyond these
 * fields and reports it as ignored. */
export type VegaLiteSpec = {
  mark?: VegaLiteMark | { type: VegaLiteMark };
  encoding?: VegaLiteEncoding;
  layer?: { mark: VegaLiteMark | { type: VegaLiteMark }; encoding?: object }[];
};
type VegaLiteMark = (typeof markTypes)[number];
type VegaLiteEncoding = { [Channel in ChannelName]?: object | null };

/** What to draw, read from a spec without any rows. */
export type Plan =
  | {
      kind: 'chart';
      /** Bars across, with their categories down the side. */
      horizontal: boolean;
      x: Position;
      layers: Layer[];
      references: Reference[];
    }
  | { kind: 'pie'; label: Discrete; value: Measure }
  | {
      kind: 'heatmap';
      x: Discrete;
      y: Discrete;
      value: Measure;
      xLabel: string | undefined;
      yLabel: string | undefined;
    }
  | {
      kind: 'scatter';
      x: Measure;
      y: Measure;
      label: string | undefined;
      group: Discrete | undefined;
    };

export type Layer = {
  mark: 'line' | 'area' | 'bar';
  y: Measure;
  /** Splits the layer into one series per value. */
  color: Discrete | undefined;
  /** Names the layer's only series. */
  name: string | undefined;
  xLabel: string | undefined;
  yLabel: string | undefined;
  stacked: boolean;
  axis: 'end' | undefined;
};
type Reference = { value: number; label: string | undefined };

export type Position =
  | Discrete
  | { kind: 'time'; field: string; path: string; unit: TimeUnit | undefined }
  | { kind: 'number'; field: string; path: string }
  | {
      kind: 'bin';
      field: string;
      path: string;
      maxbins: number;
      step?: number;
    };

export type Discrete = {
  kind: 'discrete';
  field: string;
  path: string;
  title: string;
  unit: TimeUnit | undefined;
  sort: Sort;
};
type Sort =
  | { by: 'value'; descending: boolean }
  | { by: 'row' }
  | { by: 'list'; values: unknown[] }
  | { by: 'measure'; descending: boolean };

export type Measure = {
  path: string;
  /** Undefined when counting rows. */
  field: string | undefined;
  aggregate: Aggregate | undefined;
  title: string;
  format: MetricFormat | undefined;
};
export type Aggregate = (typeof aggregates)[number];
export type TimeUnit = (typeof timeUnits)[number];

const markTypes = [
  'line',
  'area',
  'bar',
  'arc',
  'rect',
  'point',
  'circle',
  'rule',
] as const;
const channelNames = [
  'x',
  'y',
  'color',
  'xOffset',
  'yOffset',
  'theta',
  'tooltip',
] as const;
type ChannelName = (typeof channelNames)[number];
const fieldTypes = ['quantitative', 'temporal', 'ordinal', 'nominal'];
const aggregates = [
  'count',
  'sum',
  'mean',
  'average',
  'median',
  'min',
  'max',
] as const;
/** Units that keep their place in time, then units that repeat. */
const timeUnits = [
  'year',
  'yearquarter',
  'yearmonth',
  'yearmonthdate',
  'yearmonthdatehours',
  'quarter',
  'month',
  'day',
  'date',
  'hours',
] as const;
const lastingUnits: ReadonlySet<TimeUnit> = new Set([
  'year',
  'yearquarter',
  'yearmonth',
  'yearmonthdate',
  'yearmonthdatehours',
]);

// Presentation the SDK owns. Anything in neither these lists nor the code that
// reads a property is declined, so new Vega-Lite features never pass silently.
const viewStyle = new Set([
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
]);
const markStyle = new Set([
  'align',
  'aria',
  'baseline',
  'binSpacing',
  'blend',
  'clip',
  'color',
  'cornerRadius',
  'cornerRadiusBottomLeft',
  'cornerRadiusBottomRight',
  'cornerRadiusEnd',
  'cornerRadiusTopLeft',
  'cornerRadiusTopRight',
  'cursor',
  'description',
  'fill',
  'fillOpacity',
  'filled',
  'innerRadius',
  'interpolate',
  'line',
  'opacity',
  'outerRadius',
  'padAngle',
  'point',
  'shape',
  'size',
  'stroke',
  'strokeCap',
  'strokeDash',
  'strokeJoin',
  'strokeOpacity',
  'strokeWidth',
  'style',
  'tension',
  'tooltip',
  'width',
]);
const scaleStyle = new Set([
  'align',
  'interpolate',
  'nice',
  'padding',
  'paddingInner',
  'paddingOuter',
  'range',
  'rangeMax',
  'rangeMin',
  'round',
  'scheme',
  'zero',
]);

type Fields = Record<string, unknown>;
type Channel = { def: Fields; path: string };
type Channels = Map<string, Channel>;

export function isRecord(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Read a spec into a plan, or throw one error that lists every problem. */
export function planVegaLite(input: unknown): {
  spec: VegaLiteSpec;
  plan: Plan;
  ignored: string[];
} {
  const problems = new Set<string>();
  const ignored = new Set<string>();
  if (!isRecord(input)) throw new Error('Expected a Vega-Lite spec object.');
  const plan = readView(input);
  if (!plan || problems.size) throw new Error([...problems].join('\n'));
  // Planning succeeded, so the supported fields have the shapes the type names.
  return { spec: input as VegaLiteSpec, plan, ignored: [...ignored] };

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

  function readView(view: Fields): Plan | undefined {
    if (typeof view.$schema === 'string' && /\/vega\//.test(view.$schema))
      return decline('$schema', 'this is a Vega spec. Pass Vega-Lite instead.');
    checkKeys(
      view,
      '',
      ['$schema', 'data', 'mark', 'encoding', 'layer', 'resolve'],
      viewStyle
    );
    if (view.data !== undefined && view.data !== null) {
      if (!isRecord(view.data)) decline('data', 'expected an object.');
      else checkKeys(view.data, 'data', ['name']);
    }
    const parent = readChannels(view.encoding, 'encoding');
    if (view.layer !== undefined) {
      if (view.mark !== undefined)
        decline('mark', 'a layered spec sets the mark in each layer.');
      return readLayers(view.layer, parent, view.resolve);
    }
    if (view.resolve !== undefined)
      decline('resolve', 'this needs a layered spec.');
    const mark = readMark(view.mark, 'mark');
    if (!mark) return undefined;
    switch (mark) {
      case 'arc':
        return readPie(parent);
      case 'rect':
        return readHeatmap(parent);
      case 'point':
      case 'circle':
        return readScatter(parent);
      case 'rule':
        return decline(
          'mark',
          'a rule needs a layer to share a chart with other marks.'
        );
      case 'bar':
      case 'line':
      case 'area':
        break;
    }
    const horizontal = mark === 'bar' && isDiscrete(parent.get('y'));
    const layer = readLayer(mark, parent, horizontal);
    return (
      layer && {
        kind: 'chart',
        horizontal,
        x: layer.x,
        layers: [layer.layer],
        references: [],
      }
    );
  }

  function readMark(value: unknown, path: string) {
    const type = isRecord(value) ? value.type : value;
    if (isRecord(value)) checkKeys(value, path, ['type'], markStyle);
    const mark = markTypes.find(name => name === type);
    if (mark) return mark;
    return decline(
      path,
      type === undefined
        ? `expected one of ${markTypes.join(', ')}.`
        : `${JSON.stringify(type)} marks are not supported. Use ${markTypes.join(', ')}.`
    );
  }

  function readChannels(value: unknown, path: string): Channels {
    const channels: Channels = new Map();
    if (value === undefined) return channels;
    if (!isRecord(value)) {
      decline(path, 'expected an object.');
      return channels;
    }
    for (const [name, def] of Object.entries(value)) {
      const at = `${path}.${name}`;
      if (def === undefined || def === null) continue;
      if (name === 'tooltip') {
        const first: unknown = Array.isArray(def) ? def[0] : def;
        if (isRecord(first)) channels.set(name, { def: first, path: at });
        else ignored.add(at);
        // The first field names a point; its reading has the rest it needs.
        if (Array.isArray(def))
          for (let index = 1; index < def.length; index++)
            ignored.add(`${at}[${index}]`);
      } else if (!isRecord(def)) decline(at, 'expected an object.');
      // A constant color, size, or opacity only decorates.
      else if (
        isConstant(def) &&
        !['x', 'y', 'theta', 'xOffset', 'yOffset'].includes(name)
      )
        ignored.add(at);
      else if (!channelNames.some(known => known === name))
        decline(at, hints[name] ?? 'this channel is not supported.');
      else channels.set(name, { def, path: at });
    }
    return channels;
  }

  function readLayers(
    value: unknown,
    parent: Channels,
    resolve: unknown
  ): Plan | undefined {
    if (!Array.isArray(value) || !value.length)
      return decline('layer', 'expected at least one layer.');
    const layers: Layer[] = [];
    const references: Reference[] = [];
    let x: Position | undefined;
    for (const [index, item] of value.entries()) {
      const path = `layer[${index}]`;
      if (!isRecord(item)) {
        decline(path, 'expected an object.');
        continue;
      }
      checkKeys(item, path, ['mark', 'encoding'], viewStyle);
      const channels = new Map(parent);
      if (isRecord(item.encoding))
        // Null or a constant replaces the channel the layer would inherit.
        for (const [name, def] of Object.entries(item.encoding))
          if (def === null || isConstant(def)) channels.delete(name);
      for (const [name, own] of readChannels(
        item.encoding,
        `${path}.encoding`
      )) {
        const inherited = parent.get(name);
        channels.set(name, {
          def: { ...inherited?.def, ...own.def },
          path: own.path,
        });
      }
      const mark = readMark(item.mark, `${path}.mark`);
      if (mark === 'rule') {
        const reference = readReference(channels, path);
        if (reference) references.push(reference);
      } else if (mark === 'line' || mark === 'area' || mark === 'bar') {
        const read = readLayer(mark, channels);
        if (!read) continue;
        if (x && !samePosition(x, read.x))
          decline(
            read.x.path,
            'every layer needs the same x field, type and sort.'
          );
        x ??= read.x;
        layers.push(read.layer);
      } else if (mark)
        decline(`${path}.mark`, `"${mark}" cannot be layered. Use one view.`);
    }
    if (resolve !== undefined) readResolve(resolve, layers);
    if (!x) {
      if (!problems.size) decline('layer', 'expected a line, area or bar.');
      return undefined;
    }
    return { kind: 'chart', horizontal: false, x, layers, references };
  }

  function readResolve(value: unknown, layers: Layer[]) {
    if (!isRecord(value)) return decline('resolve', 'expected an object.');
    checkKeys(value, 'resolve', ['scale'], new Set(['axis', 'legend']));
    if (value.scale === undefined) return undefined;
    if (!isRecord(value.scale))
      return decline('resolve.scale', 'expected an object.');
    checkKeys(value.scale, 'resolve.scale', ['y'], new Set(['color']));
    if (value.scale.y !== 'independent') return undefined;
    const second = layers[1];
    if (!second || layers.length !== 2)
      return decline(
        'resolve.scale.y',
        'independent scales need exactly two layers with data.'
      );
    second.axis = 'end';
    return undefined;
  }

  function readReference(
    channels: Channels,
    path: string
  ): Reference | undefined {
    const y = channels.get('y');
    const at = `${path}.encoding`;
    for (const name of channels.keys())
      if (name === 'color' || name === 'tooltip') ignored.add(`${at}.${name}`);
      else if (name !== 'y')
        decline(
          `${at}.${name}`,
          'a rule with this channel draws one mark per row, not a line across. Set it to null in this layer.'
        );
    if (!y || typeof y.def.datum !== 'number' || !Number.isFinite(y.def.datum))
      return decline(
        `${at}.y`,
        'a rule needs a constant, such as { "datum": 100 }.'
      );
    checkKeys(
      y.def,
      y.path,
      ['datum', 'title', 'type', 'field', 'aggregate'],
      new Set(['axis', 'scale', 'legend', 'stack'])
    );
    return { value: y.def.datum, label: textOf(y.def.title) };
  }

  function readLayer(
    mark: Layer['mark'],
    channels: Channels,
    horizontal = false
  ) {
    const [along, across, beside] = horizontal
      ? (['y', 'x', 'yOffset'] as const)
      : (['x', 'y', 'xOffset'] as const);
    only(channels, [along, across, 'color', beside], mark);
    const xChannel = need(channels, along, mark);
    const yChannel = need(channels, across, mark);
    const x = xChannel && readPosition(xChannel, mark, across);
    const y = yChannel && readMeasure(yChannel, ['stack']);
    const offset = channels.get(beside);
    const colored = channels.get('color');
    // A color per row repeats the names beside the rows.
    const repeats =
      horizontal &&
      !offset &&
      colored?.def.field !== undefined &&
      colored.def.field === xChannel?.def.field &&
      !colored.def.aggregate;
    if (repeats) ignored.add(colored.path);
    const color = repeats ? {} : readColor(colored);
    if (offset) {
      checkKeys(offset.def, offset.path, ['field', 'type'], channelStyle);
      if (mark !== 'bar')
        decline(offset.path, 'only bars can sit side by side.');
      else if (
        !color.split ||
        offset.def.field !== channels.get('color')?.def.field
      )
        decline(
          offset.path,
          'bars sit side by side by their color field only.'
        );
    }
    const stack = yChannel?.def.stack;
    if (stack === 'normalize' || stack === 'center')
      decline(
        `${yChannel?.path}.stack`,
        `"${stack}" is not supported. Compute shares in SQL.`
      );
    if (!x || !y) return undefined;
    const layer: Layer = {
      mark,
      y,
      color: color.split,
      name: color.name,
      xLabel: ownTitle(xChannel.def),
      yLabel: ownTitle(yChannel.def),
      // Vega-Lite stacks colored areas and bars unless told otherwise.
      stacked:
        mark !== 'line' &&
        color.split !== undefined &&
        !offset &&
        stack !== null &&
        stack !== false,
      axis: undefined,
    };
    return { x, layer };
  }

  /** A legend has no heading: its names speak for themselves. */
  function ignoreTitle({ def, path }: Channel) {
    if (textOf(def.title)) ignored.add(`${path}.title`);
    for (const guide of ['axis', 'legend']) {
      const value = def[guide];
      if (isRecord(value) && textOf(value.title))
        ignored.add(`${path}.${guide}.title`);
    }
  }

  function readPie(channels: Channels): Plan | undefined {
    only(channels, ['theta', 'color'], 'arc');
    const theta = need(channels, 'theta', 'arc');
    const color = need(channels, 'color', 'arc');
    const value = theta && readMeasure(theta, ['stack']);
    const label = color && readDiscrete(color);
    if (color) ignoreTitle(color);
    return value && label && { kind: 'pie', label, value };
  }

  function readHeatmap(channels: Channels): Plan | undefined {
    only(channels, ['x', 'y', 'color'], 'rect');
    const [xChannel, yChannel, color] = [
      need(channels, 'x', 'rect'),
      need(channels, 'y', 'rect'),
      need(channels, 'color', 'rect'),
    ];
    const x = xChannel && readDiscrete(xChannel);
    const y = yChannel && readDiscrete(yChannel);
    const value = color && readMeasure(color);
    return (
      x &&
      y &&
      value && {
        kind: 'heatmap',
        x,
        y,
        value,
        xLabel: ownTitle(xChannel.def),
        yLabel: ownTitle(yChannel.def),
      }
    );
  }

  function readScatter(channels: Channels): Plan | undefined {
    only(channels, ['x', 'y', 'color'], 'point');
    const tooltip = channels.get('tooltip')?.def.field;
    const [xChannel, yChannel] = [
      need(channels, 'x', 'point'),
      need(channels, 'y', 'point'),
    ];
    const x = xChannel && readMeasure(xChannel);
    const y = yChannel && readMeasure(yChannel);
    for (const measure of [x, y])
      if (measure?.aggregate)
        decline(
          `${measure.path}.aggregate`,
          'points show raw rows. Aggregate in SQL instead.'
        );
    const color = readColor(channels.get('color'));
    if (color.name)
      decline(
        'encoding.color',
        'points are colored by a field. Name them in SQL.'
      );
    const label =
      typeof tooltip === 'string'
        ? readField(tooltip, 'encoding.tooltip.field')
        : undefined;
    return x && y && { kind: 'scatter', x, y, label, group: color.split };
  }

  function need(channels: Channels, name: ChannelName, mark: string) {
    return (
      channels.get(name) ??
      decline(`encoding.${name}`, `"${mark}" marks need this channel.`)
    );
  }

  function only(
    channels: Channels,
    names: readonly ChannelName[],
    mark: string
  ) {
    for (const [name, { path }] of channels) {
      // Readings come from the SDK; a scatter names its points with the first field.
      if (name === 'tooltip') {
        if (mark !== 'point') ignored.add(path);
      } else if (!names.some(known => known === name))
        decline(path, `"${mark}" marks cannot use this channel.`);
    }
  }

  function readPosition(
    channel: Channel,
    mark: string,
    measure: 'x' | 'y'
  ): Position | undefined {
    const { def, path } = channel;
    const type = typeOf(def);
    if (def.bin !== undefined && def.bin !== null && def.bin !== false) {
      if (mark !== 'bar')
        return decline(`${path}.bin`, 'only bars can show bins.');
      return readBin(channel);
    }
    const unit = readTimeUnit(channel);
    if (unit === null) return undefined;
    const lasting = unit !== undefined && lastingUnits.has(unit);
    if ((type === 'temporal' && !unit) || lasting) {
      const field = readContinuous(channel);
      return field ? { kind: 'time', field, path, unit } : undefined;
    }
    if (type === 'quantitative' && !unit) {
      if (mark === 'bar')
        return decline(
          path,
          'bars over numbers need "bin": true, or the "ordinal" type.'
        );
      const field = readContinuous(channel);
      return field ? { kind: 'number', field, path } : undefined;
    }
    return readDiscrete(channel, measure);
  }

  /** An axis that follows its values, so it has no order of its own. */
  function readContinuous({ def, path }: Channel) {
    checkChannel({ def, path }, ['sort', 'timeUnit', 'bin']);
    if (def.sort !== undefined && def.sort !== null && def.sort !== 'ascending')
      decline(`${path}.sort`, 'time and number axes always ascend.');
    return readField(def.field, `${path}.field`);
  }

  function readBin(channel: Channel): Position | undefined {
    const { def, path } = channel;
    const field = readContinuous(channel);
    const bin = def.bin === true ? {} : def.bin;
    if (!isRecord(bin))
      return decline(`${path}.bin`, 'expected true, or maxbins or step.');
    checkKeys(bin, `${path}.bin`, ['maxbins', 'step']);
    const { maxbins = 10, step } = bin;
    if (typeof maxbins !== 'number' || !(maxbins >= 2) || maxbins > 1000)
      return decline(
        `${path}.bin.maxbins`,
        'expected a number from 2 to 1000.'
      );
    if (step === undefined)
      return field ? { kind: 'bin', field, path, maxbins } : undefined;
    if (typeof step !== 'number' || !(step > 0) || !Number.isFinite(step))
      return decline(`${path}.bin.step`, 'expected a positive number.');
    return field ? { kind: 'bin', field, path, maxbins, step } : undefined;
  }

  function readDiscrete(
    channel: Channel,
    measure?: 'x' | 'y'
  ): Discrete | undefined {
    const { def, path } = channel;
    checkChannel(channel, ['sort', 'timeUnit', 'bin']);
    if (def.bin)
      return decline(`${path}.bin`, 'only x of a bar can be binned.');
    const type = typeOf(def);
    const unit = readTimeUnit(channel);
    if (unit === null) return undefined;
    if (!unit && type !== 'nominal' && type !== 'ordinal')
      return decline(
        path,
        `expected categories. Set the type to "ordinal"${type === 'temporal' ? ' or add a timeUnit' : ''}.`
      );
    const field = readField(def.field, `${path}.field`);
    const sort = readSort(channel, unit, measure);
    if (!field) return undefined;
    return {
      kind: 'discrete',
      field,
      path,
      title: titleOf(def, field),
      unit,
      sort,
    };
  }

  function readSort(
    { def, path }: Channel,
    unit: TimeUnit | undefined,
    measure: 'x' | 'y' | undefined
  ): Sort {
    const { sort } = def;
    if (sort === null) return { by: 'row' };
    if (sort === undefined) {
      const domain = isRecord(def.scale) ? def.scale.domain : undefined;
      if (!measure && Array.isArray(domain) && !unit)
        return { by: 'list', values: domain };
      return { by: 'value', descending: false };
    }
    if (sort === 'ascending' || sort === 'descending')
      return { by: 'value', descending: sort === 'descending' };
    if (Array.isArray(sort) && !unit) return { by: 'list', values: sort };
    if (measure && (sort === measure || sort === `-${measure}`))
      return { by: 'measure', descending: sort !== measure };
    decline(
      `${path}.sort`,
      `expected "ascending", "descending", null${unit ? '' : ', a list of values'}${measure ? `, "${measure}" or "-${measure}"` : ''}.`
    );
    return { by: 'row' };
  }

  /** Split a layer by a color field, or name its one series with a constant. */
  function readColor(channel: Channel | undefined): {
    split?: Discrete | undefined;
    name?: string;
  } {
    if (!channel) return {};
    const { def, path } = channel;
    ignoreTitle(channel);
    if (def.datum === undefined) return { split: readDiscrete(channel) };
    checkKeys(def, path, ['datum', 'type', 'title'], channelStyle);
    if (typeof def.datum === 'string' && def.datum.trim())
      return { name: def.datum };
    decline(`${path}.datum`, 'expected a name for the series.');
    return {};
  }

  function readMeasure(
    channel: Channel,
    extra: readonly string[] = []
  ): Measure | undefined {
    const { def, path } = channel;
    checkChannel(channel, ['aggregate', 'bin', ...extra]);
    if (def.bin)
      return decline(`${path}.bin`, 'only x of a bar can be binned.');
    const aggregate = aggregates.find(name => name === def.aggregate);
    if (def.aggregate !== undefined && !aggregate)
      return decline(
        `${path}.aggregate`,
        `expected ${aggregates.join(', ')}. Compute others in SQL.`
      );
    if (typeOf(def) !== 'quantitative')
      return decline(path, 'expected numbers. Set the type to "quantitative".');
    const format = readFormat(channel);
    if (aggregate === 'count')
      return {
        path,
        field: undefined,
        aggregate,
        title: titleOf(def, 'Count'),
        format,
      };
    const field = readField(def.field, `${path}.field`);
    if (!field) return undefined;
    const name = aggregate
      ? `${aggregate.charAt(0).toUpperCase()}${aggregate.slice(1)} of ${field}`
      : field;
    return { path, field, aggregate, title: titleOf(def, name), format };
  }

  /** Check the properties every field channel shares. */
  function checkChannel({ def, path }: Channel, read: readonly string[]) {
    checkKeys(def, path, [
      'field',
      'type',
      'title',
      'axis',
      'legend',
      'scale',
      ...read,
    ]);
    if (def.type !== undefined && !fieldTypes.some(name => name === def.type))
      decline(`${path}.type`, `${JSON.stringify(def.type)} is not supported.`);
    const measured = read.includes('aggregate');
    for (const guide of ['axis', 'legend']) {
      const value = def[guide];
      if (value === null || value === false) ignored.add(`${path}.${guide}`);
      if (!isRecord(value)) continue;
      for (const key of Object.keys(value)) {
        const at = `${path}.${guide}.${key}`;
        if (key === 'labelExpr')
          decline(
            at,
            'computed labels are not supported. Rename values in SQL.'
          );
        // Only measures read a number format.
        else if (key !== 'title' && !(key === 'format' && measured))
          ignored.add(at);
      }
    }
    if (def.scale === undefined) return;
    if (!isRecord(def.scale)) {
      decline(`${path}.scale`, 'expected an object.');
      return;
    }
    const discrete = isDiscrete({ def, path });
    // A list on a discrete color also sets its order.
    const lists = path.endsWith('.color') && discrete;
    checkKeys(
      def.scale,
      `${path}.scale`,
      lists ? ['type', 'domain'] : ['type'],
      scaleStyle
    );
    const { type } = def.scale;
    const allowed = discrete
      ? ['ordinal', 'band', 'point']
      : ['linear', 'time', 'utc'];
    if (type !== undefined && !allowed.some(name => name === type))
      decline(
        `${path}.scale.type`,
        `${JSON.stringify(type)} scales are not supported.`
      );
  }

  function readField(value: unknown, path: string) {
    if (typeof value !== 'string' || !value)
      return decline(path, 'expected a column name.');
    // Vega-Lite reads bare dots and brackets as a path into nested data.
    if (/(?<!\\)[.[\]]/.test(value))
      return decline(
        path,
        `"${value}" reads nested data. Rename the column, or escape it with "\\\\".`
      );
    return value.replaceAll(/\\([.[\]])/g, '$1');
  }

  /** Null after an unsupported unit, which has been reported. */
  function readTimeUnit({ def, path }: Channel): TimeUnit | undefined | null {
    const { timeUnit } = def;
    if (timeUnit === undefined || timeUnit === null) return undefined;
    const name = isRecord(timeUnit) ? timeUnit.unit : timeUnit;
    if (isRecord(timeUnit))
      checkKeys(timeUnit, `${path}.timeUnit`, ['unit', 'utc']);
    const unit = timeUnits.find(
      known => known === name || `utc${known}` === name
    );
    if (unit) return unit;
    decline(
      `${path}.timeUnit`,
      `expected ${timeUnits.join(', ')}. Truncate others in SQL.`
    );
    return null;
  }

  function readFormat({ def, path }: Channel): MetricFormat | undefined {
    for (const guide of ['axis', 'legend']) {
      const options = def[guide];
      if (!isRecord(options) || options.format === undefined) continue;
      const format = metricFormat(options.format);
      if (format) return format;
      ignored.add(`${path}.${guide}.format`);
    }
    return undefined;
  }
}

const channelStyle = new Set(['axis', 'legend', 'scale', 'title', 'sort']);

/** What to do instead, for features authors reach for often. */
const hints: Record<string, string | undefined> = {
  url: 'data comes from the host. Remove it and pass rows.',
  values: 'data comes from the host. Remove it and pass rows.',
  sequence: 'data comes from the host. Remove it and pass rows.',
  datasets: 'data comes from the host. Remove it and pass rows.',
  data: 'every layer draws the same rows. Join them in SQL.',
  transform: 'transforms are not supported. Compute this in SQL.',
  params: 'selections are not supported. Remove them.',
  selection: 'selections are not supported. Remove them.',
  condition: 'conditional values are not supported. Remove them.',
  impute: 'fill missing values in SQL.',
  layer: 'nested layers are not supported. List them in one layer.',
  facet: 'small multiples are not supported. Use one chart per group.',
  row: 'small multiples are not supported. Use one chart per group.',
  column: 'small multiples are not supported. Use one chart per group.',
  repeat: 'repeated views are not supported. Use one spec per chart.',
  concat: 'combined views are not supported. Use one spec per chart.',
  hconcat: 'combined views are not supported. Use one spec per chart.',
  vconcat: 'combined views are not supported. Use one spec per chart.',
  marks: 'this is a Vega spec. Pass Vega-Lite instead.',
  domain: 'axes always cover the data. Filter rows in SQL instead.',
};

/** A channel set to one value, such as a color, instead of a column. */
function isConstant(def: unknown) {
  return isRecord(def) && 'value' in def && Object.keys(def).length === 1;
}

/** Vega-Lite's default type for a channel. */
function typeOf(def: Fields) {
  if (def.aggregate === 'count') return 'quantitative';
  if (typeof def.type === 'string') return def.type;
  if (def.aggregate || def.bin) return 'quantitative';
  if (def.timeUnit) return 'temporal';
  return Array.isArray(def.sort) ? 'ordinal' : 'nominal';
}

function isDiscrete(channel: Channel | undefined) {
  if (!channel || channel.def.aggregate || channel.def.bin) return false;
  const type = typeOf(channel.def);
  return type === 'nominal' || type === 'ordinal';
}

function samePosition(a: Position, b: Position) {
  const [left, right] = [a, b].map(position =>
    JSON.stringify({ ...position, path: '', title: '' })
  );
  return left === right;
}

function textOf(value: unknown) {
  const text = Array.isArray(value) ? value.join(' ') : value;
  return typeof text === 'string' && text.trim() ? text : undefined;
}

function titleOf(def: Fields, fallback: string) {
  return ownTitle(def) ?? fallback;
}

/** The title a spec writes, without Vega-Lite's default. */
function ownTitle(def: Fields) {
  for (const source of [def, def.axis, def.legend]) {
    const title = isRecord(source) ? textOf(source.title) : undefined;
    if (title) return title;
  }
  return undefined;
}

/** The metric format a d3 number format names, if it has one. */
function metricFormat(value: unknown): MetricFormat | undefined {
  const match =
    typeof value === 'string'
      ? /^(\+)?(\$)?,?(?:\.(\d{1,2}))?~?([sfd%])?$/.exec(value)
      : null;
  if (!match) return undefined;
  const [, sign, dollar, places, type] = match;
  const digits =
    places === undefined ? {} : { maximumFractionDigits: Number(places) };
  if (type === '%' && !dollar)
    return { kind: 'ratio', ...digits, ...(sign && { signed: true }) };
  if (!dollar || sign || type === '%') return undefined;
  return type === 's'
    ? { kind: 'currency', currency: 'USD', compact: true }
    : { kind: 'currency', currency: 'USD', ...digits };
}
