/* eslint-disable jsx-a11y/prefer-tag-over-role -- The combobox drives a custom listbox with virtual focus, not a native select. */
import {
  AppIcon,
  Button,
  GradientScroll,
  type AppIconName,
} from '@altertable/data-app-visualization/internal';
import type { DateTimeRange } from '@altertable/data-app/contract';
import type { DateFormatOptions } from '@altertable/data-app/format';
import {
  dateTimeFormat,
  fixedUnitMilliseconds,
} from '@altertable/data-app/internal';
import { Fragment, useMemo, type ReactNode } from 'react';

import type { DateTimeInputFormat } from './date-time-range-input.ts';
import {
  dateTimeRangeBadge,
  dateTimeRangeDates,
  dateTimeRangeLabel,
} from './date-time-range-label.ts';
import {
  interpretRange,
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
  /** Groups that stay in view while the ones above scroll. */
  footer: readonly MenuItem[][];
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
  footer,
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
          {isSelected && <AppIcon name="check" size={14} />}
        </span>
        {detail && (
          <span
            id={`${id}-detail-${index}`}
            className="altertable-datetime-option-detail"
          >
            {detail}
          </span>
        )}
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
        footer.flat().some(item => item.kind === 'comparison') || undefined
      }
      className="altertable-datetime-presets"
    >
      <GradientScroll
        role="presentation"
        className="altertable-datetime-groups"
      >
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
      </GradientScroll>
      {footer.map((items, index) => (
        <div
          key={index}
          role="presentation"
          className="altertable-datetime-menu-footer"
        >
          {items.map(renderItem)}
        </div>
      ))}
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
        <AppIcon name="previousMonth" size={14} />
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
        <AppIcon name="nextMonth" size={14} />
      </Button>
    </div>
  );
}

/** Text readers can type, one per form. Dates stay close to the last day with data, so
 * examples are worth choosing; the parser reads English month names. */
function syntaxExamples(now: Date, { policy }: RangeLimits) {
  const lastDay = policy && new Date(policy.bounds().maxDate);
  const end = lastDay && lastDay < now ? lastDay : now;
  function daysBefore(days: number) {
    return new Date(end.getTime() - days * fixedUnitMilliseconds.DAY);
  }
  const day = dateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
  const weekAgo = daysBefore(7);
  const quarter = new Date(
    Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - 3)
  );
  return {
    Recent: ['45m', '12 hours', '2 weeks'],
    Calendar: [
      'Previous month',
      `Q${Math.floor(quarter.getUTCMonth() / 3) + 1} ${quarter.getUTCFullYear()}`,
      `${day.format(weekAgo)} to ${day.format(daysBefore(3))}`,
    ],
    'Dates and times': [
      'Yesterday 9am to 5pm',
      `Since ${day.format(weekAgo)}`,
      `${Math.floor(weekAgo.getTime() / 1000)} to now`,
    ],
  };
}

type RangeSyntaxHelpProps = {
  side: 'left' | 'right' | 'inline';
  timeZone: string;
  format: DateTimeInputFormat;
  limits: RangeLimits;
  resolve: (range: DateTimeRange) => { from: Date; to: Date } | null;
  dateFormatting: DateFormatOptions;
  onChoose: (example: string) => void;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
};

/** Examples beside the dates they select. Choosing one applies it; those outside the
 * limits are left out. */
export function RangeSyntaxHelp({
  side,
  timeZone,
  format,
  limits,
  resolve,
  dateFormatting,
  onChoose,
  onMouseEnter,
  onMouseLeave,
}: RangeSyntaxHelpProps) {
  const groups = useMemo(
    () =>
      Object.entries(syntaxExamples(format.now, limits))
        .map(([label, examples]) => ({
          label,
          examples: examples.flatMap(text => {
            const result = interpretRange(text, { ...format, limits });
            return result.status === 'valid'
              ? [{ text, range: result.range }]
              : [];
          }),
        }))
        .filter(({ examples }) => examples.length),
    [format, limits]
  );
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Hover retains the help panel while crossing the popup gap.
    <div
      role="group"
      aria-label="Date range syntax help"
      className="altertable-datetime-help"
      data-side={side}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <strong>Ranges you can type</strong>
      <p>Times are in {timeZone}.</p>
      {groups.map(({ label, examples }) => (
        <section key={label}>
          <h4>{label}</h4>
          {examples.map(({ text, range }) => {
            const dates = resolve(range);
            return (
              <button
                data-atbl-internal-surface="option"
                data-atbl-focus="inset"
                data-atbl-control="action"
                type="button"
                key={text}
                onMouseDown={event => event.preventDefault()}
                onClick={() => onChoose(text)}
              >
                <span>{text}</span>
                <span className="altertable-datetime-option-detail">
                  {dates &&
                    dateTimeRangeDates(dates, format.now, dateFormatting)}
                </span>
              </button>
            );
          })}
        </section>
      ))}
    </div>
  );
}
