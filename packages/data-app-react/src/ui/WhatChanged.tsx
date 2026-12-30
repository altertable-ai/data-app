import { Skeleton } from '@altertable/data-app-visualization';
import {
  AppIcon,
  Button,
  changeOf,
} from '@altertable/data-app-visualization/internal';
import {
  formatMetric,
  formatPercent,
  type MetricFormat,
} from '@altertable/data-app/format';
import type { MetricReading } from '@altertable/data-app/internal';
import { use, useId, useState, type CSSProperties } from 'react';

import { changesOf, driversOf, uneven, type Drivers } from '../drivers.ts';
import type { LoadedBreakdown } from '../explore-bindings.ts';
import { FilterScopeContext } from '../filter-scope.ts';
import { breakdownRows, roundedFormat } from './BreakdownChart.tsx';
import type { MetricDefinition } from './metric.ts';

type WhatChangedProps = {
  metric: MetricDefinition;
  reading: MetricReading;
  /** The request behind the reading. */
  result: LoadedBreakdown['result'];
  breakdowns: readonly LoadedBreakdown[];
};

/** Which breakdown explains a number's change: the one whose parts moved least alike.
 * Breakdowns load on their own; the answer waits for all of them. */
export function WhatChanged({
  metric,
  reading,
  result,
  breakdowns,
}: WhatChangedProps) {
  const scope = use(FilterScopeContext);
  const waiting =
    result.view.kind === 'loading' ||
    [result, ...breakdowns.map(breakdown => breakdown.result)].some(
      ({ refreshing }) => refreshing
    );
  if (waiting)
    return (
      <output className="altertable-changes">
        <span className="altertable-changes-pending">Comparing periods…</span>
        <Skeleton />
      </output>
    );
  // The number above says why it has no answer for these filters.
  if (reading.loading || result.view.kind !== 'ready') return null;
  const { current, previous } = reading.value;
  if (previous === null || previous === undefined)
    return (
      <p className="altertable-explore-note">
        The earlier period has no data to compare with. Breakdown shows how this
        period splits.
      </p>
    );
  const failed = breakdowns.filter(
    ({ result: { view } }) =>
      view.kind === 'error' || view.kind === 'stale-error'
  );
  const loaded = breakdowns
    .filter(breakdown => !failed.includes(breakdown))
    .map(breakdown => {
      const parts = breakdownRows(breakdown, scope).map(row => ({
        ...row,
        current: row.current ?? 0,
        previous: row.previous ?? 0,
        isNew: row.previous === null,
      }));
      return {
        breakdown,
        parts,
        drivers: driversOf(parts, { current, previous }),
      };
    });
  // One part alone repeats the number, so it is left out while others split it.
  const several = loaded.filter(({ parts }) => changesOf(parts).length > 1);
  const compared = several.length > 0 ? several : loaded;
  const explained = compared
    .flatMap(({ breakdown, drivers }) =>
      drivers ? [{ breakdown, drivers }] : []
    )
    .toSorted((a, b) => b.drivers.unevenness - a.drivers.unevenness);
  // A rate or a distinct count is not the sum of its parts, but each part has its own.
  // Lists whose parts moved least alike come first.
  const apart = compared
    .flatMap(({ breakdown, parts, drivers }) =>
      drivers ? [] : [{ breakdown, parts: changesOf(parts) }]
    )
    .filter(({ parts }) => parts.length > 0)
    .toSorted((a, b) => spread(b.parts) - spread(a.parts));
  const all = [
    ...explained.flatMap(({ drivers }) => drivers.parts),
    ...apart.flatMap(({ parts }) => parts),
  ];
  const format = roundedFormat(
    metric.format,
    all.map(part => part.change)
  );
  return (
    <div className="altertable-changes" style={scaleOf(all)}>
      {loaded.length > 0 && (
        <p className="altertable-changes-answer">
          {/* A change from zero has no percentage for the number above to show. */}
          {previous === 0 && current > 0 && 'Up from 0. '}
          {explained[0]
            ? answer(explained[0].drivers, current - previous, format)
            : apart.length > 0
              ? `${metric.label} is not the sum of its parts, so compare how each one changed.`
              : 'The breakdowns have no data in either period.'}
        </p>
      )}
      {explained.map(({ breakdown, drivers }) => {
        const List =
          drivers.unevenness < uneven ? CollapsedDriverList : DriverList;
        return (
          <List
            key={breakdown.name}
            label={breakdown.label}
            parts={drivers.parts}
            format={format}
            favorableDirection={metric.favorableDirection}
          />
        );
      })}
      {apart.map(({ breakdown, parts }) => (
        <DriverList
          key={breakdown.name}
          label={breakdown.label}
          note={
            explained.length > 0
              ? `These don’t add up to ${metric.label}.`
              : undefined
          }
          parts={parts}
          format={format}
          favorableDirection={metric.favorableDirection}
        />
      ))}
      {failed.length > 0 && (
        <p className="altertable-explore-note" role="alert">
          {failed.map(({ label }) => label).join(', ')} couldn’t be loaded.{' '}
          <Button
            size="compact"
            onClick={() => {
              for (const { result } of failed) result.refetch();
            }}
          >
            Retry
          </Button>
        </p>
      )}
    </div>
  );
}

/** One scale for every list, so a bar's length means the same in each. */
function scaleOf(parts: Drivers['parts']) {
  const changes = parts.map(part => part.change);
  const down = Math.max(0, ...changes.map(change => -change));
  const range = down + Math.max(0, ...changes);
  return {
    '--zero': range ? down / range : 0,
    '--range': range || 1,
  } as CSSProperties;
}

function spread(parts: Drivers['parts']) {
  const changes = parts.map(part => part.change);
  return changes.length ? Math.max(...changes) - Math.min(...changes) : 0;
}

function answer(
  { lead, parts, unevenness }: Drivers,
  change: number,
  format: MetricFormat
): string {
  if (unevenness < uneven)
    return change === 0
      ? 'Little changed, in total or underneath.'
      : 'Nothing stands out: every part changed about as much as the total.';
  const against = parts.find(
    part => part.change && Math.sign(part.change) !== Math.sign(lead.change)
  );
  const offset = against
    ? `, while ${against.label} ${against.change > 0 ? 'rose' : 'fell'} by ${amountOf(against.change, format)}`
    : '';
  if (change === 0 || Math.sign(lead.change) !== Math.sign(change))
    return `${lead.label} changed by ${signed(lead.change, format)}${offset}.`;
  const direction = change > 0 ? 'rise' : 'drop';
  // Parts come largest change first.
  const largest = parts.find(part => part.change / change > 0) ?? lead;
  const main = lead.change / change < 0.5 ? largest : lead;
  const share = main.change / change;
  if (share < 0.5)
    return `The ${direction} is spread out: ${main.label} is the largest part, at ${formatPercent(share)}.`;
  const portion = share >= 0.995 ? 'all' : formatPercent(share);
  return `${main.label} accounts for ${portion} of the ${direction}${offset}.`;
}

/** Parts shown before a reader asks for the rest, largest change first. */
const maxParts = 8;

type DriverListProps = Pick<
  MetricDefinition,
  'format' | 'favorableDirection'
> & { label: string; note?: string; parts: Drivers['parts'] };

function DriverList({ label, note, ...parts }: DriverListProps) {
  return (
    <section aria-label={`Change by ${label}`}>
      <header>
        <h3>{label}</h3>
        {note}
      </header>
      <DriverRows {...parts} />
    </section>
  );
}

/** A breakdown whose parts all moved like the total explains little, so it starts closed. */
function CollapsedDriverList({ label, ...parts }: DriverListProps) {
  const [open, setOpen] = useState(false);
  const rows = useId();
  return (
    <section aria-label={`Change by ${label}`}>
      <h3>
        <button
          type="button"
          className="altertable-changes-toggle"
          aria-expanded={open}
          aria-controls={open ? rows : undefined}
          onClick={() => setOpen(!open)}
        >
          {label}
          <span>Nothing stands out</span>
          <AppIcon name="disclosure" size={14} />
        </button>
      </h3>
      {open && (
        <div id={rows}>
          <DriverRows {...parts} />
        </div>
      )}
    </section>
  );
}

function DriverRows({
  parts,
  format,
  favorableDirection,
}: Omit<DriverListProps, 'label' | 'note'>) {
  const [showsAll, setShowsAll] = useState(false);
  const shown = showsAll ? parts : parts.slice(0, maxParts);
  return (
    <>
      <ul>
        {shown.map(
          ({ id, label: name, current, previous, isNew, change, drill }) => {
            const good =
              favorableDirection &&
              change !== 0 &&
              change > 0 === (favorableDirection === 'up');
            const content = (
              <>
                <span className="altertable-changes-name">{name}</span>
                <span
                  aria-hidden
                  className="altertable-changes-bar"
                  data-direction={change < 0 ? 'down' : 'up'}
                  style={{ '--change': Math.abs(change) } as CSSProperties}
                />
                <span
                  className="altertable-changes-change"
                  data-tone={
                    good === undefined || !change
                      ? undefined
                      : good
                        ? 'good'
                        : 'bad'
                  }
                >
                  {signed(change, format)}
                </span>
                <span className="altertable-changes-from">
                  {format.kind === 'ratio'
                    ? isNew
                      ? 'New'
                      : `from ${formatMetric(previous, format)}`
                    : changeOf(current, previous, undefined)?.text}
                </span>
              </>
            );
            return (
              <li key={id}>
                {drill ? (
                  <button type="button" onClick={drill.onSelect}>
                    {content}
                  </button>
                ) : (
                  <div>{content}</div>
                )}
              </li>
            );
          }
        )}
      </ul>
      {shown.length < parts.length && (
        <Button size="compact" onClick={() => setShowsAll(true)}>
          Show all {parts.length}
        </Button>
      )}
    </>
  );
}

function signed(value: number, format: MetricFormat) {
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}${amountOf(value, format)}`;
}

/** A change between two percentages is in points; "%" would read as relative. */
function amountOf(change: number, format: MetricFormat) {
  const size = formatMetric(Math.abs(change), format);
  return format.kind === 'ratio' ? size.replaceAll('%', ' pts') : size;
}
