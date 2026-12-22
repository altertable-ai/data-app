import {
  isRecord,
  titleOf,
  type Fields,
  type Report,
} from './vega-lite-report.ts';
import type { Raw } from './vega-lite-view.ts';

const composites = ['boxplot', 'errorbar', 'errorband'] as const;
type Composite = (typeof composites)[number];

export function isComposite(type: unknown): type is Composite {
  return composites.some(name => name === type);
}

type Part = { view: Fields; channels: Raw };
type Def = { def: Fields; path: string };

/** Rewrite a composite mark as the plain marks that draw it, as Vega-Lite does. */
export function expandMark(
  { type, options, path }: { type: Composite; options: Fields; path: string },
  channels: Raw,
  report: Report
): Part[] | undefined {
  report.checkKeys(
    options,
    path,
    ['type', 'extent', 'center', 'orient', 'ticks'],
    new Set([
      'aria',
      'borders',
      'box',
      'clip',
      'color',
      'description',
      'interpolate',
      'invalid',
      'median',
      'opacity',
      'outliers',
      'rule',
      'size',
      'tension',
      'thickness',
    ])
  );
  const [x, y] = [recordAt(channels, 'x'), recordAt(channels, 'y')];
  const across =
    options.orient === 'horizontal' ||
    (options.orient !== 'vertical' &&
      isMeasure(x) &&
      (!isMeasure(y) || (isAggregate(x) && !isAggregate(y))));
  const axis = across ? 'x' : 'y';
  const measure = across ? x : y;
  const field = measure?.def.field;
  if (!measure || !isMeasure(measure) || typeof field !== 'string')
    return report.decline(
      path,
      `"${type}" marks need a column of numbers on x or y.`
    );

  // Everything but the measured axis splits the rows into groups.
  const steps: Fields[] = [];
  const groupby: string[] = [];
  const outer: Raw = new Map();
  for (const [name, raw] of channels) {
    if (
      [axis, `${axis}2`, `${axis}Error`, `${axis}Error2`, 'tooltip'].includes(
        name
      )
    )
      continue;
    const { def } = raw;
    outer.set(name, raw);
    if (isRecord(def) && isRecord(def.sort) && def.sort.field !== undefined)
      report.decline(
        `${raw.path}.sort.field`,
        `"${type}" marks summarize their rows. Sort by a list, or set sort to null to follow the rows.`
      );
    if (!isRecord(def) || typeof def.field !== 'string' || def.aggregate)
      continue;
    if (def.timeUnit === undefined || def.timeUnit === null) {
      groupby.push(def.field);
      continue;
    }
    const as = `unit_${name}`;
    steps.push({ timeUnit: def.timeUnit, field: def.field, as });
    groupby.push(as);
    outer.set(name, {
      ...raw,
      def: {
        title: def.field,
        ...def,
        field: as,
        timeUnit: isRecord(def.timeUnit)
          ? { ...def.timeUnit, binned: true }
          : { unit: def.timeUnit, binned: true },
      },
    });
  }

  const title = titleOf(measure.def) ?? field;
  const base: Fields = { ...measure.def, aggregate: undefined };
  const datum = `datum[${JSON.stringify(field)}]`;

  function place(column: string, extra: Fields = {}) {
    return {
      def: { ...base, field: column, ...extra },
      path: measure?.path ?? '',
      name: field as string,
    };
  }
  function reading(names: [title: string, field: string][]) {
    const dims = [...outer].flatMap(([name, { def }]) =>
      isRecord(def) && def.field && !['detail', 'order'].includes(name)
        ? [def]
        : []
    );
    const { format } = isRecord(base.axis) ? base.axis : base;
    return {
      def: [
        ...dims.map(def =>
          Object.fromEntries(
            Object.entries(def).filter(
              ([key]) => !['axis', 'legend', 'scale', 'sort'].includes(key)
            )
          )
        ),
        ...names.map(([name, column]) => ({
          field: column,
          type: 'quantitative',
          title: name,
          ...(format !== undefined && { format }),
        })),
      ],
      path: measure?.path ?? '',
    };
  }
  function part(
    mark: Fields,
    own: [name: string, raw: { def: unknown; path: string }][],
    transform: Fields[]
  ): Part {
    return {
      view: {
        mark: {
          orient: across ? 'horizontal' : 'vertical',
          color: options.color,
          ...mark,
        },
        transform,
      },
      channels: new Map([...outer, ...own]),
    };
  }

  if (type === 'boxplot') {
    const extent = options.extent ?? 1.5;
    if (extent !== 'min-max' && !(typeof extent === 'number' && extent > 0))
      return report.decline(
        `${path}.extent`,
        'expected "min-max" or a number.'
      );
    const reach =
      extent === 'min-max'
        ? 'true'
        : `${datum} >= datum.q1 - ${extent} * (datum.q3 - datum.q1) && ${datum} <= datum.q3 + ${extent} * (datum.q3 - datum.q1)`;
    const quartiles = [
      ...steps,
      {
        joinaggregate: ['q1', 'median', 'q3'].map(op => ({
          op,
          field,
          as: op,
        })),
        groupby,
      },
    ];
    const box = [
      ...quartiles,
      { calculate: `${reach} ? ${datum} : null`, as: 'inside' },
      {
        aggregate: [
          { op: 'min', field: 'inside', as: 'lower' },
          { op: 'min', field: 'q1', as: 'q1' },
          { op: 'min', field: 'median', as: 'median' },
          { op: 'min', field: 'q3', as: 'q3' },
          { op: 'max', field: 'inside', as: 'upper' },
        ],
        groupby,
      },
    ];
    const scale = {
      scale: { zero: false, ...(isRecord(base.scale) && base.scale) },
    };
    const tooltip: [string, { def: unknown; path: string }] = [
      'tooltip',
      reading([
        ['Upper whisker', 'upper'],
        ['Upper quartile', 'q3'],
        ['Median', 'median'],
        ['Lower quartile', 'q1'],
        ['Lower whisker', 'lower'],
      ]),
    ];
    return [
      part(
        { type: 'rule', part: 'whisker' },
        [[axis, place('lower', scale)], [`${axis}2`, place('upper')], tooltip],
        box
      ),
      part(
        { type: 'bar' },
        [[axis, place('q1', scale)], [`${axis}2`, place('q3')], tooltip],
        box
      ),
      part(
        { type: 'tick', part: 'median' },
        [[axis, place('median', scale)], tooltip],
        box
      ),
      ...(extent === 'min-max'
        ? []
        : [
            part(
              { type: 'point' },
              [[axis, place(field, scale)]],
              [...quartiles, { filter: `isValid(${datum}) && !(${reach})` }]
            ),
          ]),
    ];
  }

  const range = readRange();
  if (!range) return undefined;
  const { transform, names } = range;
  const ends: [string, { def: unknown; path: string }][] = [
    [axis, place('lower')],
    [`${axis}2`, place('upper')],
    ['tooltip', reading(names)],
  ];
  if (type === 'errorband')
    return [part({ type: 'area', part: 'band' }, ends, transform)];
  return [
    part({ type: 'rule' }, ends, transform),
    ...(options.ticks
      ? ['lower', 'upper'].map(end =>
          part(
            { type: 'tick' },
            [
              [axis, place(end)],
              ['tooltip', reading(names)],
            ],
            transform
          )
        )
      : []),
  ];

  /** The band's ends: measured from raw rows, or given by the query. */
  function readRange():
    | { transform: Fields[]; names: [string, string][] }
    | undefined {
    const second = recordAt(channels, `${axis}2`)?.def.field;
    const above = recordAt(channels, `${axis}Error`)?.def.field;
    const below = recordAt(channels, `${axis}Error2`)?.def.field;
    const ends: [string, string][] = [
      ['Upper', 'upper'],
      ['Lower', 'lower'],
    ];
    if (typeof second === 'string')
      return {
        transform: [
          ...steps,
          { calculate: datum, as: 'lower' },
          { calculate: `datum[${JSON.stringify(second)}]`, as: 'upper' },
        ],
        names: ends,
      };
    if (typeof above === 'string') {
      const up = `datum[${JSON.stringify(above)}]`;
      const down =
        typeof below === 'string'
          ? `datum[${JSON.stringify(below)}]`
          : `-${up}`;
      return {
        transform: [
          ...steps,
          { calculate: `${datum} + ${up}`, as: 'upper' },
          { calculate: `${datum} + ${down}`, as: 'lower' },
          { calculate: datum, as: 'middle' },
        ],
        names: [[title, 'middle'], ...ends],
      };
    }
    const center =
      options.center ?? (options.extent === 'iqr' ? 'median' : 'mean');
    const extent = options.extent ?? (center === 'median' ? 'iqr' : 'stderr');
    if (center !== 'mean' && center !== 'median')
      return report.decline(`${path}.center`, 'expected "mean" or "median".');
    const direct = extent === 'ci' ? ['ci0', 'ci1'] : ['q1', 'q3'];
    if (extent === 'ci' || extent === 'iqr')
      return {
        transform: [
          ...steps,
          {
            aggregate: [
              { op: center, field, as: 'middle' },
              { op: direct[0], field, as: 'lower' },
              { op: direct[1], field, as: 'upper' },
            ],
            groupby,
          },
        ],
        names: [[center === 'mean' ? 'Mean' : 'Median', 'middle'], ...ends],
      };
    if (extent !== 'stderr' && extent !== 'stdev')
      return report.decline(
        `${path}.extent`,
        'expected "ci", "stderr", "stdev" or "iqr".'
      );
    return {
      transform: [
        ...steps,
        {
          aggregate: [
            { op: center, field, as: 'middle' },
            { op: extent, field, as: 'spread' },
          ],
          groupby,
        },
        { calculate: 'datum.middle - datum.spread', as: 'lower' },
        { calculate: 'datum.middle + datum.spread', as: 'upper' },
      ],
      names: [[center === 'mean' ? 'Mean' : 'Median', 'middle'], ...ends],
    };
  }
}

function recordAt(channels: Raw, name: string): Def | undefined {
  const raw = channels.get(name);
  return raw && isRecord(raw.def)
    ? { def: raw.def, path: raw.path }
    : undefined;
}

function isMeasure(channel: Def | undefined) {
  return channel?.def.type === 'quantitative' && !channel.def.bin;
}

function isAggregate(channel: Def | undefined) {
  return channel?.def.aggregate !== undefined;
}
