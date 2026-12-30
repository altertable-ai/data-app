import { Skeleton } from '@altertable/data-app-visualization';
import {
  formatMetric,
  formatPercent,
  type MetricFormat,
} from '@altertable/data-app/format';
import type { CSSProperties } from 'react';

import {
  driversOf,
  uneven,
  type DriverPart,
  type Drivers,
} from '../drivers.ts';

type WhatChangedProps = {
  format: MetricFormat;
  favorableDirection?: 'up' | 'down';
  /** The number in both periods; `previous` is null when nothing can be compared. */
  total: { current: number; previous: number | null } | undefined;
  dimensions: readonly { label: string; parts: readonly DriverPart[] }[];
};

/** Which breakdown explains a number's change: the one whose parts moved least alike. */
export function WhatChanged({
  format,
  favorableDirection,
  total,
  dimensions,
}: WhatChangedProps) {
  if (!total) return <Skeleton />;
  const { current, previous } = total;
  if (previous === null)
    return (
      <p className="altertable-explore-note">
        The period before has no data to compare with.
      </p>
    );
  const explained = dimensions
    .flatMap(({ label, parts }) => {
      const drivers = driversOf(parts, { current, previous });
      return drivers ? [{ label, drivers }] : [];
    })
    .toSorted((a, b) => b.drivers.unevenness - a.drivers.unevenness);
  const change = current - previous;
  const best = explained.at(0);
  const telling = explained.filter(
    ({ drivers }) => drivers.unevenness >= uneven
  );
  const even = explained.filter(({ drivers }) => drivers.unevenness < uneven);
  function list({ label, drivers }: (typeof explained)[number]) {
    return (
      <DriverList
        key={label}
        label={label}
        drivers={drivers}
        format={format}
        favorableDirection={favorableDirection}
      />
    );
  }
  return (
    <div className="altertable-changes">
      <p className="altertable-changes-answer">
        {best
          ? answer(best.drivers, change, format)
          : 'No breakdown here adds up to this number.'}
      </p>
      {telling.map(list)}
      {even.length > 0 && (
        <details>
          <summary>
            Changed evenly: {even.map(({ label }) => label).join(', ')}
          </summary>
          {even.map(list)}
        </details>
      )}
    </div>
  );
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
    ? `, while ${against.label} ${against.change > 0 ? 'rose' : 'fell'} by ${formatMetric(Math.abs(against.change), format)}`
    : '';
  if (change === 0 || Math.sign(lead.change) !== Math.sign(change))
    return `${lead.label} changed by ${signed(lead.change, format)}${offset}.`;
  const share = lead.change / change;
  const direction = change > 0 ? 'rise' : 'drop';
  if (share < 0.5) {
    const largest = parts.find(part => part.change / change > 0) ?? lead;
    return `The ${direction} is spread out: ${largest.label} is the largest part, at ${formatPercent(largest.change / change)}.`;
  }
  const amount = share >= 0.995 ? 'all' : formatPercent(share);
  return `${lead.label} accounts for ${amount} of the ${direction}${offset}.`;
}

type DriverListProps = Pick<
  WhatChangedProps,
  'format' | 'favorableDirection'
> & { label: string; drivers: Drivers };

function DriverList({
  label,
  drivers: { parts },
  format,
  favorableDirection,
}: DriverListProps) {
  const largest = Math.max(...parts.map(part => Math.abs(part.change)), 1e-9);
  return (
    <section aria-label={`Change by ${label}`}>
      <header>
        <h3>{label}</h3>
      </header>
      <ul>
        {parts.map(({ id, label: name, current, previous, change, drill }) => {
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
                style={
                  {
                    '--size': `${(Math.abs(change) / largest) * 50}%`,
                  } as CSSProperties
                }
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
              <span className="altertable-changes-values">
                {formatMetric(previous, format)} →{' '}
                {formatMetric(current, format)}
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
        })}
      </ul>
    </section>
  );
}

function signed(value: number, format: MetricFormat) {
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}${formatMetric(Math.abs(value), format)}`;
}
