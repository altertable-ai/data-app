import type { ComponentRef, KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';

type TimeFieldProps = {
  label: string;
  /** The day's own bound, which an empty field keeps. */
  wholeDay: string;
  invalid: boolean;
  value: string;
  onChange: (value: string) => void;
};

/** Reads times however they are typed; arrows change the hour or minute at the caret. */
export function TimeField({
  label,
  wholeDay,
  invalid,
  value,
  onChange,
}: TimeFieldProps) {
  function onKeyDown(event: KeyboardEvent<ComponentRef<'input'>>) {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    const input = event.currentTarget;
    const inMinutes = (input.selectionStart ?? 0) >= HOUR_LENGTH + 1;
    const step = (event.key === 'ArrowUp' ? 1 : -1) * (inMinutes ? 1 : 60);
    const minutes = (parseTime(value || wholeDay) ?? 0) + step;
    // Select at once: a later selection could land in the middle of typing.
    flushSync(() =>
      onChange(formatTime((minutes + DAY_MINUTES) % DAY_MINUTES))
    );
    const start = inMinutes ? HOUR_LENGTH + 1 : 0;
    input.setSelectionRange(start, start + HOUR_LENGTH);
  }
  return (
    <label>
      <span>{label}</span>
      <input
        inputMode="numeric"
        autoComplete="off"
        placeholder={wholeDay}
        data-atbl-internal-surface="field"
        data-atbl-control="text"
        data-atbl-focus="ring"
        aria-invalid={invalid}
        value={value}
        onFocus={event => event.currentTarget.select()}
        onChange={event => onChange(event.target.value)}
        onBlur={() => {
          const minutes = parseTime(value);
          if (minutes !== null) onChange(formatTime(minutes));
        }}
        onKeyDown={onKeyDown}
      />
    </label>
  );
}

const HOUR_LENGTH = 2;
export const DAY_MINUTES = 24 * 60;

/** Minutes into the day for text such as "9", "930", "9:30", "14h", or "9pm". */
export function parseTime(text: string): number | null {
  const [, hourText, minuteText = '', period] =
    /^(\d{1,2})\s*[:.h]?\s*(\d{2})?\s*(am?|pm?)?$/i.exec(text.trim()) ?? [];
  if (!hourText) return null;
  const hour = Number(hourText);
  if (period && (hour < 1 || hour > 12)) return null;
  const hours = period ? (hour % 12) + (/^p/i.test(period) ? 12 : 0) : hour;
  const minutes = hours * 60 + Number(minuteText);
  return Number(minuteText) < 60 && minutes <= DAY_MINUTES ? minutes : null;
}

function formatTime(minutes: number) {
  const [hour, minute] = [Math.floor(minutes / 60), minutes % 60].map(part =>
    String(part).padStart(2, '0')
  );
  return `${hour}:${minute}`;
}

/** Empty text keeps the whole day. */
export function isTime(text: string) {
  return !text.trim() || parseTime(text) !== null;
}
