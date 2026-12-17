import { Button } from '@altertable/data-app-visualization/internal';
import { AppIcon } from '@altertable/data-app-visualization/internal';
import {
  fixedUnitMilliseconds,
  dateTimeFormat,
} from '@altertable/data-app/internal';
import { type CalendarDate } from '@internationalized/date';
import {
  memo,
  use,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from 'react';
import {
  RangeCalendar,
  RangeCalendarStateContext,
  CalendarGrid,
  CalendarGridHeader,
  CalendarHeaderCell,
  CalendarGridBody,
  CalendarCell,
  type RangeValue,
} from 'react-aria-components';

import { useDateFormatting } from '../date-formatting.ts';
import { Select } from './Select.tsx';

type DateTimeRangeCalendarProps = {
  'aria-label'?: string;
  value: RangeValue<CalendarDate> | null;
  maxRangeDays?: number;
  currentDay: CalendarDate;
  minDay?: CalendarDate;
  /** Reports whether a start and an end are both chosen. */
  onCompleteChange?: (complete: boolean) => void;
  onChange: (value: RangeValue<CalendarDate> | null) => void;
};

/** Memoized so picker-only state, such as range completeness, skips the day grid. */
export const DateTimeRangeCalendar = memo(function DateTimeRangeCalendar({
  'aria-label': ariaLabel = 'Select date range',
  value,
  maxRangeDays,
  currentDay,
  minDay,
  onChange,
  onCompleteChange,
}: DateTimeRangeCalendarProps) {
  const [focused, setFocused] = useState(value?.start ?? currentDay);
  const ref = useRef<ComponentRef<'div'>>(null);
  useEffect(() => {
    // Opening the calendar is an explicit action; focus its selected day, not its header.
    ref.current
      ?.querySelector<HTMLElement>(
        '[role="gridcell"][tabindex="0"], [role="gridcell"] [tabindex="0"]'
      )
      ?.focus();
  }, []);
  return (
    <RangeCalendar
      ref={ref}
      aria-label={ariaLabel}
      className="altertable-datetime-calendar"
      value={value}
      focusedValue={focused}
      onFocusChange={setFocused}
      maxValue={currentDay}
      minValue={minDay}
      isDateUnavailable={(date, anchor) =>
        !!maxRangeDays &&
        !!anchor &&
        Math.abs(
          date.toDate('UTC').getTime() - anchor.toDate('UTC').getTime()
        ) >=
          maxRangeDays * fixedUnitMilliseconds.DAY
      }
      onChange={onChange}
    >
      {onCompleteChange && <CalendarCompleteness onChange={onCompleteChange} />}
      <CalendarHeader
        month={focused.month}
        year={focused.year}
        currentDay={currentDay}
        onFocusChange={setFocused}
      />
      <CalendarGrid>
        <CalendarGridHeader>
          {day => <CalendarHeaderCell>{day}</CalendarHeaderCell>}
        </CalendarGridHeader>
        <CalendarGridBody>
          {date => (
            <CalendarCell
              date={date}
              data-atbl-focus="inset"
              data-atbl-control="action"
            />
          )}
        </CalendarGridBody>
      </CalendarGrid>
    </RangeCalendar>
  );
});

type CalendarHeaderProps = {
  month: number;
  year: number;
  currentDay: CalendarDate;
  onFocusChange: (update: (focused: CalendarDate) => CalendarDate) => void;
};

/** Month and year pickers rebuild their option collections only when the visible month changes. */
const CalendarHeader = memo(function CalendarHeader({
  month,
  year,
  currentDay,
  onFocusChange,
}: CalendarHeaderProps) {
  const { locale } = useDateFormatting();
  const monthOptions = useMemo(() => {
    const format = dateTimeFormat(locale, {
      month: 'long',
      timeZone: 'UTC',
    });
    return Array.from({ length: 12 }, (_, index) => ({
      id: String(index + 1),
      label: format.format(new Date(Date.UTC(2000, index, 1))),
    }));
  }, [locale]);
  const lastYear = currentDay.year;
  const firstYear = Math.min(lastYear - 100, year);
  const yearOptions = useMemo(
    () =>
      Array.from({ length: lastYear - firstYear + 1 }, (_, index) => {
        const option = String(lastYear - index);
        return { id: option, label: option };
      }),
    [firstYear, lastYear]
  );
  return (
    <header>
      <Button
        size="icon"
        aria-label="Previous month"
        onClick={() =>
          onFocusChange(focused => focused.subtract({ months: 1 }))
        }
      >
        <AppIcon name="previousMonth" size={16} />
      </Button>
      <Select
        label="Month"
        labelPlacement="inline"
        value={String(month)}
        options={monthOptions}
        onChange={next =>
          onFocusChange(focused => focused.set({ month: Number(next) }))
        }
      />
      <Select
        label="Year"
        labelPlacement="inline"
        value={String(year)}
        options={yearOptions}
        onChange={next =>
          onFocusChange(focused => focused.set({ year: Number(next) }))
        }
      />
      <Button
        size="icon"
        aria-label="Next month"
        disabled={year >= currentDay.year && month >= currentDay.month}
        onClick={() => onFocusChange(focused => focused.add({ months: 1 }))}
      >
        <AppIcon name="nextMonth" size={16} />
      </Button>
    </header>
  );
});

type CalendarCompletenessProps = {
  onChange: (complete: boolean) => void;
};

function CalendarCompleteness({ onChange }: CalendarCompletenessProps) {
  const state = use(RangeCalendarStateContext);
  const complete = !!state?.value && !state.anchorDate;
  const notifyChange = useEffectEvent(onChange);
  useEffect(() => {
    notifyChange(complete);
  }, [complete]);
  return null;
}
