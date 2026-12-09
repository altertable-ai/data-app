import {
  formatDateTime,
  formatTime,
  parseDateTime,
} from '@altertable/data-app/format';
import { relativeTimeFormat } from '@altertable/data-app/internal';
import { useEffect, useState, type ReactNode } from 'react';

import { useDateFormatting } from '../date-formatting.ts';
import {
  DateTimeTooltip,
  type DateTimeTooltipProps,
} from './DateTimeTooltip.tsx';

export type UpdatedAtProps = {
  timestamp: number;
  locale?: string;
  label?: string;
  children?: ReactNode;
} & Omit<DateTimeTooltipProps, 'date' | 'children'>;

export function UpdatedAt({
  timestamp,
  locale,
  label = 'Updated',
  children,
  triggerProps,
  ...props
}: UpdatedAtProps) {
  const defaults = useDateFormatting({ locale, timeZone: props.timeZone });
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 30_000);

    return () => window.clearInterval(interval);
  }, []);

  const elapsedMinutes = Math.floor(Math.max(0, now - timestamp) / 60_000);
  const relative = relativeTimeFormat(defaults.locale, {
    numeric: 'auto',
  });
  let age = 'just now';
  if (elapsedMinutes >= 1_440)
    age = relative.format(-Math.floor(elapsedMinutes / 1_440), 'day');
  else if (elapsedMinutes >= 60)
    age = relative.format(-Math.floor(elapsedMinutes / 60), 'hour');
  else if (elapsedMinutes >= 1)
    age = relative.format(-elapsedMinutes, 'minute');

  const date = parseDateTime(timestamp);
  if (!date) return <span>{children ?? `${label} —`}</span>;

  return (
    <DateTimeTooltip
      {...props}
      {...defaults}
      date={date}
      triggerProps={{
        ...triggerProps,
        className: ['altertable-updated-at', triggerProps?.className]
          .filter(Boolean)
          .join(' '),
      }}
    >
      {children ?? (
        <time dateTime={date.toISOString()}>
          {label} {age}
        </time>
      )}
    </DateTimeTooltip>
  );
}

type DataAsOfProps = {
  timestamp: number;
  locale?: string;
  timeZone?: string;
};

/** The time a rounded relative date range resolved from, shown as a time rather
 * than an age: it bounds the data, which may have been read since. Earlier days
 * include their date. */
export function DataAsOf({ timestamp, locale, timeZone }: DataAsOfProps) {
  const defaults = useDateFormatting({ locale, timeZone });
  const [now] = useState(Date.now);
  const date = new Date(timestamp);
  const text =
    calendarDay(date, defaults.timeZone) ===
    calendarDay(new Date(now), defaults.timeZone)
      ? formatTime(date, defaults)
      : formatDateTime(date, defaults);

  return <time dateTime={date.toISOString()}>As of {text}</time>;
}

function calendarDay(date: Date, timeZone: string) {
  return date.toLocaleDateString('en-CA', { timeZone });
}
