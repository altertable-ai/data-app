/* eslint-disable jsx-a11y/prefer-tag-over-role -- The popover owns the overlay; the dialog role names its content. */
import { AppIcon, Button } from '@altertable/data-app-visualization/internal';
import type { DateTimeRange } from '@altertable/data-app/contract';
import { parseDate, today, type CalendarDate } from '@internationalized/date';
import { useCallback, useMemo, useState, type ReactNode } from 'react';

import { coversWholeDays } from './date-time-range-label.ts';
import { rangeError, type RangeLimits } from './date-time-range-options.ts';
import type {
  CalendarSelection,
  PickerAction,
} from './date-time-range-picker-state.ts';
import { DateTimeRangeCalendar } from './DateTimeRangeCalendar.tsx';
import { DAY_MINUTES, isTime, parseTime, TimeField } from './TimeField.tsx';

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

/** Whole days by default; times narrow the first and last day. */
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
  // A time is unreadable while it is half typed, so wait before saying so.
  const [isTyping, setIsTyping] = useState(false);
  const range = selectedRange(selection);
  const isReadable = isTime(selection.startTime) && isTime(selection.endTime);
  const error = !isReadable
    ? !isTyping && 'Use a time such as 9:30, 930, or 9pm.'
    : complete && range && rangeError(range, limits);
  return (
    <div
      id={id}
      role="dialog"
      aria-label={`${label} calendar`}
      className="altertable-datetime-calendar-panel"
    >
      {/* Outside the form, where Enter would press its hidden month buttons. */}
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
      <form>
        <div
          className="altertable-datetime-times"
          onInput={() => setIsTyping(true)}
          onBlur={() => setIsTyping(false)}
        >
          <TimeField
            label="Start time"
            wholeDay="00:00"
            invalid={!isTyping && !isTime(selection.startTime)}
            value={selection.startTime}
            onChange={startTime =>
              dispatch({ type: 'select', selection: { startTime } })
            }
          />
          <TimeField
            label="End time"
            wholeDay="24:00"
            invalid={!isTyping && !isTime(selection.endTime)}
            value={selection.endTime}
            onChange={endTime =>
              dispatch({ type: 'select', selection: { endTime } })
            }
          />
        </div>
        <output className="altertable-datetime-message" data-error>
          {error}
        </output>
        <div className="altertable-datetime-actions">
          <Button onClick={onBack}>
            <AppIcon name="previous" size={16} /> Presets
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={!complete || !range || !!error}
            // Enter in a time clicks this too. Sandboxed frames without
            // `allow-forms` never fire submit.
            onClick={event => {
              event.preventDefault();
              if (range) onApply(range);
            }}
          >
            Apply
          </Button>
        </div>
      </form>
      {children}
    </div>
  );
}

/** The range ends after the last selected day unless a time ends it earlier. */
export function selectedRange({
  days,
  startTime,
  endTime,
}: CalendarSelection): { from: Date; to: Date } | null {
  if (!days || !isTime(startTime) || !isTime(endTime)) return null;
  return {
    from: atMinute(days.start, parseTime(startTime) ?? 0),
    // Midnight ends the last day; it does not come before it.
    to: atMinute(days.end, parseTime(endTime) || DAY_MINUTES),
  };
}

function atMinute(day: CalendarDate, minutes: number) {
  return new Date(day.toDate('UTC').getTime() + minutes * 60_000);
}

/** Start from the applied dates. Only fixed ranges have times worth keeping: a rolling
 * range starts at whatever time it is now. */
export function initialCalendarSelection(
  value: DateTimeRange | null,
  applied: { from: Date; to: Date } | null,
  lastDay: string
): CalendarSelection {
  const empty = { days: null, startTime: '', endTime: '' };
  if (!value || !applied) return empty;
  const { from, to } = applied;
  if (dayOf(from) > lastDay) return empty;
  const days = {
    start: parseDate(dayOf(from)),
    end: parseDate(dayOf(new Date(to.getTime() - 1))),
  };
  const fixed = value.from instanceof Date && value.to instanceof Date;
  return fixed && !coversWholeDays(from, to)
    ? { days, startTime: timeOf(from), endTime: timeOf(to) }
    : { ...empty, days };
}

function dayOf(date: Date) {
  return date.toISOString().slice(0, 10);
}

function timeOf(date: Date) {
  return date.toISOString().slice(11, 16);
}
