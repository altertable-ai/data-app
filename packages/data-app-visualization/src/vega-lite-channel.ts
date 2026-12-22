import type { ScaleType } from './plot-scale.ts';
import {
  readBinOptions,
  readTimeUnit,
  type BinChoice,
  type UnitChoice,
} from './vega-lite-bins.ts';
import { fieldOf, type Field } from './vega-lite-data.ts';
import { isLasting } from './vega-lite-dates.ts';
import {
  dateTimeOf,
  readPredicate,
  type Predicate,
} from './vega-lite-filter.ts';
import { datePattern, numberPattern } from './vega-lite-format.ts';
import {
  isRecord,
  noMaps,
  noSelections,
  pixelHint,
  textIn,
  titleOf,
  type Fields,
  type Formula,
  type Params,
  type Report,
} from './vega-lite-report.ts';
import { aggregates, type Aggregate } from './vega-lite-statistics.ts';
import {
  readChannelImpute,
  stackOffsets,
  type ImputeOptions,
  type StackOffset,
} from './vega-lite-transform.ts';

// Reads one channel: its data, its scale, and how it is shown.

export const channelNames = [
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
export const aliases: Record<string, ChannelName> = {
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
  /** Where the spec sets what one of the SDK's own charts decides itself. */
  written: Partial<Record<Setting, string>>;
};
export type Setting =
  | 'title'
  | 'format'
  | 'values'
  | 'hidden'
  | 'zero'
  | 'nice';
type Guide = {
  hidden: boolean;
  format: ((value: unknown) => string) | undefined;
  /** The number format as the spec writes it. */
  pattern: string | undefined;
  values: unknown[] | undefined;
  label: Formula | undefined;
};
const colorScales = [
  'threshold',
  'quantile',
  'quantize',
  'bin-ordinal',
] as const;
export type Scale = {
  /** Draw the data's own colors or sizes. */
  raw: boolean;
  type: ScaleType | 'band' | (typeof colorScales)[number] | undefined;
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
type Sort =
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

const scaleStyle = new Set([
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
]);
const fieldTypes = ['quantitative', 'temporal', 'ordinal', 'nominal'] as const;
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

/** Reads channels, whose conditions may name the spec's own params. */
export function channelReader(
  report: Report,
  isParam: (name: string) => boolean
) {
  const { decline, ignored, checkKeys } = report;
  return readChannel;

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
        'header',
      ],
      new Set(['timeUnitBand', 'band'])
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
      best = fieldOf(def.field, `${path}.field`);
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
      field = fieldOf(source, `${path}.field`);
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
    const written: Channel['written'] = {};
    const guide = readGuides(def, path, type, written);
    const scale = readScale(def.scale, `${path}.scale`, written);
    if (name !== 'color' && colorScales.some(type => type === scale.type))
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
      written,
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
      const known = typeof param === 'string' && isParam(param);
      if (test === undefined && !known) {
        decline(
          at,
          typeof param === 'string' ? noSelections : 'expected a test.'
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
        def.type === 'geojson' ? noMaps : `expected ${fieldTypes.join(', ')}.`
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

  function readGuides(
    def: Fields,
    path: string,
    type: FieldType,
    written: Channel['written']
  ): Guide {
    const guide: Guide = {
      hidden: def.axis === null || def.legend === null,
      format: undefined,
      pattern: undefined,
      values: undefined,
      label: undefined,
    };
    for (const [source, at] of [
      [def, path],
      [def.axis, `${path}.axis`],
      [def.legend, `${path}.legend`],
      [def.header, `${path}.header`],
    ] as const) {
      if (source === null) written.hidden = at;
      if (!isRecord(source)) continue;
      if (textIn(source.title)) written.title ??= `${at}.title`;
      // A small multiple's title is its category, which only a format changes.
      const read =
        source === def.header
          ? ['format', 'formatType']
          : ['title', 'format', 'formatType', 'values', 'labelExpr'];
      if (source !== def)
        for (const key of Object.keys(source))
          if (!read.includes(key)) ignored.add(`${at}.${key}`);
      if (source.format !== undefined) {
        written.format = `${at}.format`;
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
        } else if (number) {
          guide.format = value => number(Number(value));
          guide.pattern = pattern;
        } else ignored.add(`${at}.format`);
      }
      if (source === def || source === def.header) continue;
      if (source.values !== undefined) written.values = `${at}.values`;
      if (Array.isArray(source.values)) guide.values = source.values;
      else if (source.values !== undefined)
        decline(`${at}.values`, 'expected a list.');
      if (source.labelExpr !== undefined)
        guide.label = report.formula(source.labelExpr, `${at}.labelExpr`);
    }
    return guide;
  }

  function readScale(
    value: unknown,
    path: string,
    written: Channel['written']
  ): Scale {
    const def = isRecord(value) ? value : {};
    for (const key of ['zero', 'nice'] as const)
      if (def[key] !== undefined) written[key] = `${path}.${key}`;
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
      scaleStyle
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
        isRecord(def.domain) ? noSelections : 'expected a list.'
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
      const field = fieldOf(value.field, `${path}.field`);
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

function nameOf(op: Aggregate | undefined, field: Field | undefined) {
  if (op === 'count' || !field) return 'Count';
  return op && op !== 'argmin' && op !== 'argmax'
    ? `${op.charAt(0).toUpperCase()}${op.slice(1)} of ${field.name}`
    : field.name;
}
