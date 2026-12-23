/* eslint-disable jsx-a11y/prefer-tag-over-role -- The popover owns the overlay; the dialog role names its content. */
import { AppIcon, Button } from '@altertable/data-app-visualization/internal';
import {
  resolveDateTimeRange,
  type DateTimeRange,
} from '@altertable/data-app/contract';
import { parseDate, today } from '@internationalized/date';
import { useCallback, useMemo, type ReactNode } from 'react';

import { coversWholeDays } from './date-time-range-label.ts';
import { rangeError, type RangeLimits } from './date-time-range-options.ts';
import type {
  CalendarSelection,
  PickerAction,
} from './date-time-range-picker-state.ts';
import { DateTimeRangeCalendar } from './DateTimeRangeCalendar.tsx';

type DateTimeRangeCalendarPanelProps = {
  id: string;
  label: string;
  selection: CalendarSelection;
  complete: boolean;
  limits: RangeLimits;
  dispatch: (action: PickerAction) => void;
  onApply: (range: DateTimeRange) => void;
  onBack: () => void;
  children?: ReactNode;
};

/** Whole days by default; the optional times narrow the first and last day. */
export function DateTimeRangeCalendarPanel({
  id,
  label,
  selection,
  complete,
  limits,
  dispatch,
  onApply,
  onBack,
  children,
}: DateTimeRangeCalendarPanelProps) {
  const bounds = limits.policy?.bounds();
  // Stable calendar props let the memoized grid skip renders for times and completeness.
  const maxDay = bounds?.maxDate ?? today('UTC').toString();
  const minDay = bounds?.minDate;
  const calendarMaxDay = useMemo(() => parseDate(maxDay), [maxDay]);
  const calendarMinDay = useMemo(
    () => (minDay ? parseDate(minDay) : undefined),
    [minDay]
  );
  const selectDays = useCallback(
    (days: CalendarSelection['days']) =>
      dispatch({ type: 'select', selection: { days } }),
    [dispatch]
  );
  const changeComplete = useCallback(
    (complete: boolean) => dispatch({ type: 'complete', complete }),
    [dispatch]
  );
  const range = selectedRange(selection);
  const error = complete && range ? rangeError(range, limits) : undefined;
  return (
    <div
      id={id}
      role="dialog"
      aria-label={`${label} calendar`}
      className="altertable-datetime-calendar-panel"
    >
      <form
        onSubmit={event => {
          event.preventDefault();
          // React events cross the portal; a form around the picker must not submit.
          event.stopPropagation();
          if (complete && range && !error) onApply(range);
        }}
      >
        <DateTimeRangeCalendar
          value={selection.days}
          currentDay={calendarMaxDay}
          minDay={calendarMinDay}
          maxRangeDays={Math.min(
            limits.maxRangeDays ?? Infinity,
            bounds?.maxRangeDays ?? Infinity
          )}
          onChange={selectDays}
          onCompleteChange={changeComplete}
        />
        <div className="altertable-datetime-times">
          <TimeField
            label="Start time (optional)"
            value={selection.startTime}
            onChange={startTime =>
              dispatch({ type: 'select', selection: { startTime } })
            }
          />
          <TimeField
            label="End time (optional)"
            value={selection.endTime}
            onChange={endTime =>
              dispatch({ type: 'select', selection: { endTime } })
            }
          />
        </div>
        <output className="altertable-datetime-message" data-error>
          {error}
        </output>
        <footer className="altertable-datetime-actions">
          <Button onClick={onBack}>
            <AppIcon name="previous" size={16} /> Presets
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={!complete || !range || !!error}
          >
            Apply
          </Button>
        </footer>
      </form>
      {children}
    </div>
  );
}

type TimeFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
};

function TimeField({ label, value, onChange }: TimeFieldProps) {
  return (
    <label>
      <span>{label}</span>
      <input
        type="time"
        data-atbl-internal-surface="field"
        data-atbl-control="text"
        data-atbl-focus="ring"
        value={value}
        onChange={event => onChange(event.target.value)}
      />
    </label>
  );
}

/** The range ends after the last selected day unless a time ends it earlier. */
export function selectedRange({
  days,
  startTime,
  endTime,
}: CalendarSelection): { from: Date; to: Date } | null {
  if (!days) return null;
  return {
    from: atTime(days.start.toString(), startTime),
    to:
      endTime && endTime !== MIDNIGHT
        ? atTime(days.end.toString(), endTime)
        : days.end.add({ days: 1 }).toDate('UTC'),
  };
}

const MIDNIGHT = '00:00';

function atTime(day: string, time: string) {
  return new Date(`${day}T${time || MIDNIGHT}:00Z`);
}

/** Start from the applied dates. Only fixed ranges have times worth keeping: a rolling
 * range starts at whatever time it is now. */
export function initialCalendarSelection(
  value: DateTimeRange | null,
  { policy }: RangeLimits
): CalendarSelection {
  const empty = { days: null, startTime: '', endTime: '' };
  if (!value) return empty;
  try {
    const now = new Date();
    const { from, to } = policy
      ? policy.resolve(value, now)
      : resolveDateTimeRange(value, now);
    const firstDay = from?.toISOString().slice(0, 10);
    const lastAllowedDay =
      policy?.bounds(now).maxDate ?? now.toISOString().slice(0, 10);
    if (!from || !firstDay || firstDay > lastAllowedDay) return empty;
    const days = {
      start: parseDate(firstDay),
      end: parseDate(new Date(to.getTime() - 1).toISOString().slice(0, 10)),
    };
    const fixed = value.from instanceof Date && value.to instanceof Date;
    return fixed && !coversWholeDays(from, to)
      ? { days, startTime: timeOf(from), endTime: timeOf(to) }
      : { ...empty, days };
  } catch {
    return empty;
  }
}

function timeOf(date: Date) {
  return date.toISOString().slice(11, 16);
}
