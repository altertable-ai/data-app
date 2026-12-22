import {
  isSeriesShown,
  sampleLabel,
  sampleRows,
  type ChartData,
  type ChartMark,
  type SeriesData,
} from './chart-model.ts';

/** What the reader is inspecting: one sample, read across the series they left on. */
export type ChartReading<Row> = {
  /** The sample's row, or the first of its `rows`. */
  row: Row;
  /** Every row of the sample: one, or one per group with a grouped `series`. */
  rows: readonly Row[];
  /** The sample's position among the chart's rows. */
  index: number;
  /** The sample's name, such as "Mon, Nov 9, 2026" or a category. */
  label: string;
  /** Names the period that `previous` values come from. */
  comparisonLabel: string;
  /** One value per shown series, in chart order. */
  values: readonly ChartReadingValue[];
};

export type ChartReadingValue = {
  id: string;
  label: string;
  /** The series color, as a CSS color. */
  color: string;
  /** How the series draws: `line`, `area`, or `bar`. */
  mark: ChartMark;
  /** The value, or null where the sample has none. */
  value: number | null;
  /** The value formatted with its unit. */
  text: string;
  /** The comparison value, or null without one. */
  previous: number | null;
  previousText: string | null;
  /** Change from `previous`, such as "+12.4%", or null when either is missing. */
  change: string | null;
  /** The series' `detail` for this sample, such as "120 of 400 users". */
  detail: string | null;
  /** Whether the sample is still accumulating, as the current period does. */
  partial: boolean;
};

/** Reads one sample across the shown series. */
export function readSample<Row>(
  data: ChartData<Row>,
  index: number,
  hidden: ReadonlySet<string>,
  comparisonLabel: string
): ChartReading<Row> {
  return {
    row: data.rows[index] as Row,
    rows: sampleRows(data, index),
    index,
    label: sampleLabel(data, index),
    comparisonLabel,
    values: readValues(data, index, hidden),
  };
}

/** One sample's value in each shown series. */
export function readValues(
  data: Pick<ChartData<unknown>, 'series'>,
  index: number,
  hidden: ReadonlySet<string>
) {
  return data.series
    .filter(series => isSeriesShown(series, hidden))
    .map(series => readValue(series, index));
}

function readValue(series: SeriesData, index: number): ChartReadingValue {
  const value = finite(series.values[index]);
  const previous = series.previous ? finite(series.previous[index]) : null;
  return {
    id: series.id,
    label: series.label,
    color: series.color,
    mark: series.mark,
    value,
    text: value === null ? '—' : series.read(value),
    previous,
    previousText:
      series.previous === null
        ? null
        : previous === null
          ? '—'
          : series.format(previous),
    change: changeText(value, previous),
    detail: series.details?.[index] ?? null,
    partial: Boolean(series.partial?.[index]),
  };
}

function finite(value: number | undefined) {
  return value !== undefined && Number.isFinite(value) ? value : null;
}

/** "+12.4%" from the comparison value to the current one, or null when either is missing. */
function changeText(value: number | null, before: number | null) {
  if (value === null || before === null || before === 0) return null;
  const change = (value - before) / Math.abs(before);
  const rounded = Math.round(change * 1000) / 10;
  return `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${Math.abs(rounded)}%`;
}

/** A reading as one sentence, for screen readers, sample names, and copying. */
export function describeReading({
  values,
}: Pick<ChartReading<unknown>, 'values'>) {
  return values
    .map(item => {
      const text = item.value === null ? 'no data' : item.text;
      const named = values.length === 1 ? text : `${item.label} ${text}`;
      const detail = item.detail ? ` (${item.detail})` : '';
      const partial = item.partial ? ', incomplete' : '';
      const change = item.change ? ` (${item.change} vs previous)` : '';
      return `${named}${detail}${partial}${change}`;
    })
    .join(', ');
}

/** A reading to paste into a message or a doc: the chart, the sample, then one
 * line per series with its comparison. */
export function readingText(chart: string, reading: ChartReading<unknown>) {
  const lines = reading.values.map(item => {
    const parts = [item.detail, item.partial ? 'incomplete' : null];
    if (item.previousText !== null)
      parts.push(
        `${reading.comparisonLabel} ${item.previousText}${item.change ? `, ${item.change}` : ''}`
      );
    const notes = parts.filter(Boolean).join('; ');
    return `${item.label}: ${item.text}${notes ? ` (${notes})` : ''}`;
  });
  return [`${chart} · ${reading.label}`, ...lines].join('\n');
}

/** The samples in view as rows of cells under a header row, for "Copy data". Values stay unformatted so they remain numbers. */
export function chartTable<Row>(
  data: ChartData<Row>,
  hidden: ReadonlySet<string>,
  comparisonLabel: string,
  start: number,
  end: number,
  xLabel = data.scale === 'time' ? 'Date' : 'Category'
) {
  const shown = data.series.filter(series => isSeriesShown(series, hidden));
  const header = [
    xLabel,
    ...shown.flatMap(series =>
      series.previous
        ? [series.label, `${series.label} (${comparisonLabel})`]
        : [series.label]
    ),
  ];
  const rows = Array.from({ length: end - start }, (_, offset) => {
    const index = start + offset;
    return [
      sampleLabel(data, index),
      ...shown.flatMap(series => {
        const cells = [cell(series.values[index])];
        if (series.previous) cells.push(cell(series.previous[index]));
        return cells;
      }),
    ];
  });
  return [header, ...rows];
}

function cell(value: number | undefined) {
  return value !== undefined && Number.isFinite(value) ? String(value) : '';
}

const TOOLTIP_ROW_LIMIT = 8;

export type ChartTooltipContentProps = {
  reading: ChartReading<unknown>;
};

/** The chart's own tooltip content, for custom tooltips that add to it. Many series
 * read best as the largest values and a count of the rest. */
export function ChartTooltipContent({ reading }: ChartTooltipContentProps) {
  const { values, comparisonLabel } = reading;
  const showComparison = values.some(item => item.previousText !== null);
  const rows =
    values.length > TOOLTIP_ROW_LIMIT + 1
      ? values
          .toSorted((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity))
          .slice(0, TOOLTIP_ROW_LIMIT)
      : values;
  const single = values.length === 1 && !showComparison;
  return (
    <>
      <span className="altertable-chart-tooltip-title">{reading.label}</span>
      <span
        className="altertable-chart-tooltip-rows"
        // One value needs no name beside it: it reads as the tooltip's figure.
        data-single={single || undefined}
      >
        {rows.map(item => (
          <span key={item.id} className="altertable-chart-tooltip-row">
            <span
              className="altertable-chart-tooltip-swatch"
              data-mark={item.mark}
              style={{ color: item.color }}
            />
            {!single && (
              <span className="altertable-chart-tooltip-label">
                {item.label}
              </span>
            )}
            <span className="altertable-chart-tooltip-value">{item.text}</span>
            {(item.detail || item.partial) && (
              <span className="altertable-chart-tooltip-detail">
                {[item.detail, item.partial ? 'Incomplete' : null]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            )}
            {showComparison && item.previousText !== null && (
              <span className="altertable-chart-tooltip-previous">
                <span>
                  {comparisonLabel} {item.previousText}
                </span>
                {item.change && (
                  <span
                    className="altertable-chart-change"
                    data-direction={
                      item.change.startsWith('+')
                        ? 'up'
                        : item.change.startsWith('−')
                          ? 'down'
                          : 'flat'
                    }
                  >
                    {item.change}
                  </span>
                )}
              </span>
            )}
          </span>
        ))}
        {rows.length < values.length && (
          <span className="altertable-chart-tooltip-more">
            +{values.length - rows.length} more
          </span>
        )}
      </span>
    </>
  );
}
