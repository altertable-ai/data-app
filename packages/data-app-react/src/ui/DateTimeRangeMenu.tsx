/* eslint-disable jsx-a11y/prefer-tag-over-role -- The combobox drives a custom listbox with virtual focus, not a native select. */
import {
  AppIcon,
  Button,
  type AppIconName,
} from '@altertable/data-app-visualization/internal';
import type { DateTimeRange } from '@altertable/data-app/contract';
import {
  parseDateTimeRangeInput,
  type DateFormatOptions,
} from '@altertable/data-app/format';
import { Fragment, useMemo, type ReactNode } from 'react';

import {
  dateTimeRangeBadge,
  dateTimeRangeDates,
  dateTimeRangeLabel,
} from './date-time-range-label.ts';
import {
  rangeError,
  type RangeLimits,
  type RangeOption,
} from './date-time-range-options.ts';

/** Every row of the menu, in keyboard order. */
export type MenuItem =
  | ({ kind: 'range' } & RangeOption)
  | { kind: 'calendar' }
  | { kind: 'text' }
  | { kind: 'comparison'; enabled: boolean; range: DateTimeRange | null };

export type MenuGroup = { label?: string; items: MenuItem[] };

type DateTimeRangeMenuProps = {
  id: string;
  groups: readonly MenuGroup[];
  /** Rows that stay in view while the groups scroll. */
  actions: readonly MenuItem[];
  highlight: number;
  selected: RangeOption | undefined;
  /** Bounds of a range at the time the menu opened. */
  resolve: (range: DateTimeRange) => { from: Date; to: Date } | null;
  now: Date;
  dateFormatting: DateFormatOptions;
  onHighlight: (index: number) => void;
  onChoose: (item: MenuItem) => void;
};

export function DateTimeRangeMenu({
  id,
  groups,
  actions,
  highlight,
  selected,
  resolve,
  now,
  dateFormatting,
  onHighlight,
  onChoose,
}: DateTimeRangeMenuProps) {
  let nextIndex = 0;
  function renderItem(item: MenuItem) {
    const index = nextIndex++;
    const isSelected =
      item.kind === 'comparison'
        ? item.enabled
        : item.kind === 'range' &&
          !!selected &&
          item.range === selected.range &&
          item.live === selected.live;
    const { label, badge, detail } = describeItem(item);
    return (
      <button
        data-atbl-internal-surface="option"
        data-atbl-focus="inset"
        data-atbl-control="action"
        type="button"
        role="option"
        tabIndex={-1}
        id={`${id}-option-${index}`}
        key={index}
        aria-labelledby={`${id}-label-${index}`}
        aria-describedby={detail ? `${id}-detail-${index}` : undefined}
        aria-selected={isSelected}
        disabled={item.kind === 'comparison' && !item.range}
        data-selected={isSelected || undefined}
        data-stacked={item.kind === 'comparison' || undefined}
        data-highlighted={highlight === index || undefined}
        onMouseDown={event => event.preventDefault()}
        onMouseMove={() => onHighlight(index)}
        onClick={() => onChoose(item)}
      >
        <RangeBadge>{badge}</RangeBadge>
        <span
          id={`${id}-label-${index}`}
          className="altertable-datetime-option-label"
        >
          {label}
        </span>
        {detail && (
          <span
            id={`${id}-detail-${index}`}
            className="altertable-datetime-option-detail"
          >
            {detail}
          </span>
        )}
        <span className="altertable-datetime-check" aria-hidden="true">
          {isSelected && <AppIcon name="check" />}
        </span>
      </button>
    );
  }
  function describeItem(item: MenuItem): {
    label: string;
    badge: ReactNode;
    detail?: ReactNode;
  } {
    switch (item.kind) {
      case 'range': {
        // Authors name fixed dates themselves; other labels leave them unsaid.
        const fixed =
          item.range.from instanceof Date && item.range.to instanceof Date;
        const resolved = fixed ? null : resolve(item.range);
        return {
          label: item.label,
          badge: item.live
            ? 'Live'
            : (item.shortcut ?? dateTimeRangeBadge(item.range)),
          detail: resolved && dateTimeRangeDates(resolved, now, dateFormatting),
        };
      }
      case 'calendar':
        return {
          label: 'Select from calendar…',
          badge: <ItemIcon name="calendar" />,
        };
      case 'text':
        return {
          label: 'Type a range…',
          badge: <ItemIcon name="moreActions" />,
        };
      case 'comparison':
        return {
          label: 'Compare with previous period',
          badge: 'vs',
          detail: item.range
            ? dateTimeRangeLabel(item.range, dateFormatting)
            : 'Outside available source coverage',
        };
    }
  }
  return (
    <div
      id={`${id}-popup`}
      role="listbox"
      aria-label="Date range presets"
      aria-multiselectable={
        actions.some(item => item.kind === 'comparison') || undefined
      }
      className="altertable-datetime-presets"
    >
      <div role="presentation" className="altertable-datetime-groups">
        {groups.map((group, index) => (
          <Fragment key={index}>
            {group.label ? (
              <div role="group" aria-label={group.label}>
                <div
                  aria-hidden="true"
                  className="altertable-datetime-group-label"
                >
                  {group.label}
                </div>
                {group.items.map(renderItem)}
              </div>
            ) : (
              <div role="presentation">{group.items.map(renderItem)}</div>
            )}
          </Fragment>
        ))}
      </div>
      <div role="presentation" className="altertable-datetime-menu-actions">
        {actions.map(renderItem)}
      </div>
    </div>
  );
}

type ItemIconProps = { name: AppIconName };

function ItemIcon({ name }: ItemIconProps) {
  return <AppIcon name={name} size={14} />;
}

type RangeBadgeProps = { children?: ReactNode };

/** A range without a length, such as "any time", keeps the slot with a calendar. */
export function RangeBadge({ children }: RangeBadgeProps) {
  return (
    <span className="altertable-datetime-shortcut" aria-hidden="true">
      {typeof children === 'string' ? (
        <span>{children}</span>
      ) : (
        (children ?? <ItemIcon name="calendar" />)
      )}
    </span>
  );
}

type RangeStepperProps = {
  /** The applied range, in words. */
  dates: string;
  previous: DateTimeRange | null;
  next: DateTimeRange | null;
  onStep: (range: DateTimeRange) => void;
};

/** The applied dates between the ranges before and after them. */
export function RangeStepper({
  dates,
  previous,
  next,
  onStep,
}: RangeStepperProps) {
  return (
    <div className="altertable-datetime-stepper">
      <Button
        size="icon"
        variant="ghost"
        aria-label="Previous period"
        aria-keyshortcuts="PageUp"
        title="Previous period (Page Up)"
        disabled={!previous}
        onMouseDown={event => event.preventDefault()}
        onClick={() => previous && onStep(previous)}
      >
        <AppIcon name="previousMonth" size={16} />
      </Button>
      <output aria-label="Applied dates">{dates}</output>
      <Button
        size="icon"
        variant="ghost"
        aria-label="Next period"
        aria-keyshortcuts="PageDown"
        title="Next period (Page Down)"
        disabled={!next}
        onMouseDown={event => event.preventDefault()}
        onClick={() => next && onStep(next)}
      >
        <AppIcon name="nextMonth" size={16} />
      </Button>
    </div>
  );
}

const syntax = {
  Recent: ['45m', '12 hours', '10d', '2 weeks', 'yesterday'],
  Calendar: [
    'month to date',
    'previous month',
    'July 2024',
    'Q2 2024',
    '2023 to 2024',
    'Jul 1 - Jul 2',
    '10:00 - 16:00',
  ],
  Since: ['since 7/1', 'Jul 2 12pm to now'],
  Unix: ['1783003329 - 1783608129', '1783609703 to now'],
};

type RangeSyntaxHelpProps = {
  side: 'left' | 'right' | 'inline';
  timeZone: string;
  limits: RangeLimits;
  onChoose: (example: string) => void;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
};

/** Examples that apply when chosen; those outside the limits are left out. */
export function RangeSyntaxHelp({
  side,
  timeZone,
  limits: { maxRangeDays, policy },
  onChoose,
  onMouseEnter,
  onMouseLeave,
}: RangeSyntaxHelpProps) {
  const groups = useMemo(
    () =>
      Object.entries(syntax)
        .map(
          ([group, examples]) =>
            [
              group,
              examples.filter(example => {
                const parsed = parseDateTimeRangeInput(example);
                return (
                  parsed.ok &&
                  !rangeError(parsed.range, { maxRangeDays, policy })
                );
              }),
            ] as const
        )
        .filter(([, examples]) => examples.length),
    [maxRangeDays, policy]
  );
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Hover retains the help panel while crossing the popup gap.
    <aside
      aria-label="Date range syntax help"
      className="altertable-datetime-help"
      data-side={side}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <strong>Date range syntax</strong>
      <p>Times are in {timeZone}.</p>
      {groups.map(([group, examples]) => (
        <section key={group}>
          <h4>{group}</h4>
          <div>
            {examples.map(example => (
              <button
                data-atbl-internal-surface="control"
                data-atbl-focus="inset"
                data-atbl-control="action"
                type="button"
                key={example}
                onMouseDown={event => event.preventDefault()}
                onClick={() => onChoose(example)}
              >
                {example}
              </button>
            ))}
          </div>
        </section>
      ))}
    </aside>
  );
}
