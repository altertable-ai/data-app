import { classNames } from '@altertable/data-app-visualization/internal';
import { formatDateTime, parseDateTime } from '@altertable/data-app/format';
import { relativeTimeFormat } from '@altertable/data-app/internal';
import { type ReactNode } from 'react';

import { useDateFormatting } from '../date-formatting.ts';
import { HelpPopover, type HelpPopoverProps } from './HelpPopover.tsx';
import { useNow } from './useNow.ts';

export type DateTimeTooltipProps = {
  date: Date;
  timeZone?: string;
  locale?: string;
  /** Visible trigger content, which names the trigger. Defaults to the exact date and time. */
  children?: ReactNode;
} & Omit<HelpPopoverProps, 'trigger' | 'triggerLabel' | 'label' | 'children'>;

/** Exact-time disclosure uses the same reporting zone and locale as other date displays. */
export function DateTimeTooltip({
  date,
  timeZone,
  locale,
  children,
  panelProps,
  ...props
}: DateTimeTooltipProps) {
  const defaults = useDateFormatting({ locale, timeZone });
  if (!parseDateTime(date)) return <span>{children ?? '—'}</span>;
  const rows = [
    { label: `Time zone · ${defaults.timeZone}`, zone: defaults.timeZone },
    ...(defaults.timeZone === 'UTC' ? [] : [{ label: 'UTC', zone: 'UTC' }]),
  ];
  const timestamp = date.toISOString();
  const exact = formatDateTime(date, { ...defaults, precision: 'second' });

  return (
    <HelpPopover
      {...props}
      placement={props.placement ?? 'bottom'}
      panelProps={{
        ...panelProps,
        className: classNames(
          'altertable-date-time-tooltip',
          panelProps?.className
        ),
      }}
      label="Date and time details"
      triggerProps={{
        'aria-label': children
          ? undefined
          : `Show exact date and time: ${exact}`,
        ...props.triggerProps,
      }}
      trigger={children ?? <time dateTime={timestamp}>{exact}</time>}
    >
      <div className="altertable-date-time-rows">
        {rows.map(({ label, zone }) => (
          <span className="altertable-date-time-row" key={label}>
            <span className="altertable-date-time-label">{label}</span>
            <time dateTime={timestamp}>
              {formatDateTime(date, {
                locale: defaults.locale,
                timeZone: zone,
                precision: 'second',
              })}
            </time>
          </span>
        ))}
        <span className="altertable-date-time-row">
          <span className="altertable-date-time-label">Relative</span>
          <time dateTime={timestamp}>
            <RelativeTime date={date} locale={defaults.locale} />
          </time>
        </span>
        <span className="altertable-date-time-row">
          <span className="altertable-date-time-label">Timestamp</span>
          <time dateTime={timestamp}>{date.getTime()}</time>
        </span>
      </div>
    </HelpPopover>
  );
}

type RelativeTimeProps = { date: Date; locale: string };

/** Mounts with the open panel, so only open panels keep a clock running. */
function RelativeTime({ date, locale }: RelativeTimeProps) {
  return relativeDate(date, useNow(), locale);
}

function relativeDate(date: Date, now: number, locale: string): string {
  const seconds = Math.round((date.getTime() - now) / 1000);
  const absolute = Math.abs(seconds);
  const [value, unit]: [number, Intl.RelativeTimeFormatUnit] =
    absolute < 60
      ? [seconds, 'second']
      : absolute < 3600
        ? [Math.round(seconds / 60), 'minute']
        : absolute < 86_400
          ? [Math.round(seconds / 3600), 'hour']
          : [Math.round(seconds / 86_400), 'day'];

  return relativeTimeFormat(locale, { numeric: 'auto' }).format(value, unit);
}
