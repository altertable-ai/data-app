import { Button } from '@altertable/data-app-visualization/internal';
import { classNames } from '@altertable/data-app-visualization/internal';
import { AppIcon } from '@altertable/data-app-visualization/internal';
import { PopoverSurface } from '@altertable/data-app-visualization/internal';
/* eslint-disable jsx-a11y/prefer-tag-over-role -- The editable combobox owns a custom listbox and calendar popup, not a native select. */
import {
  parseDateTimeBound,
  parseDateTimeRange,
  formatDateTimeBound,
  formatDateTimeRange,
  resolveDateTimeRange,
  serializeDateTimeRange,
  type DateTimeRange,
  type DateTimeRangePreset,
  type DateTimeRangePolicy,
} from '@altertable/data-app/contract';
import {
  formatDateTime,
  type DateFormatOptions,
  parseDateTimeRangeInput,
} from '@altertable/data-app/format';
import { parseDate, today } from '@internationalized/date';
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useReducer,
  type ReactNode,
  type ComponentRef,
} from 'react';

import { useDateFormatting } from '../date-formatting.ts';
import {
  formatDateTimeRangeInputDate,
  editDateTimeRangeInputSegment,
  normalizeDateTimeRangeInput,
  getDateTimeRangeInputSegmentSelection,
} from './date-time-range-input.ts';
import { dateTimeRangeLabel } from './date-time-range-label.ts';
import {
  dateTimeRangePickerReducer,
  initialPickerState,
  type PickerCalendarSelection,
} from './date-time-range-picker-state.ts';
import { DateTimeRangeCalendar } from './DateTimeRangeCalendar.tsx';
import { PickerField, type ControlLabelPlacement } from './PickerField.tsx';

export type DateTimeRangePickerProps = {
  value: DateTimeRange | null;
  /** Commits a selection; the optional second argument indicates host-owned Live mode. */
  onChange: (value: DateTimeRange, live?: boolean) => void;
  /** Adds a Live preset using dateTimeRange; isLive reflects the applied mode. The host owns refresh scheduling. */
  liveOption?: { dateTimeRange: DateTimeRange; isLive: boolean };
  className?: string;
  placeholder?: string;
  label?: string;
  labelPlacement?: ControlLabelPlacement;
  /** Client limit for determinate durations; validate timezone-dependent ranges on the backend. */
  maxRangeDays?: number;
  /** Shared reporting policy; generated controls inherit it from their filter. */
  policy?: DateTimeRangePolicy;
  /** Suggestions in display order. Omit for defaults; [] retains calendar and text entry.
   * Invalid or over-limit suggestions are omitted; typed input is not restricted to the menu.
   */
  presets?: readonly DateTimeRangePreset[];
  disabled?: boolean;
  isDefault?: boolean;
  onReset?: () => void;
  calendarFooter?: ReactNode;
  /** Optional controlled comparison with the immediately preceding equal-length interval. */
  comparison?: {
    enabled: boolean;
    range: DateTimeRange | null;
    onChange: (enabled: boolean) => void;
  };
};

const presetInputs = [
  ['15m', 'Past 15 minutes'],
  ['4h', 'Past 4 hours'],
  ['1d', 'Past 24 hours'],
  ['2d', 'Past 2 days'],
  ['3d', 'Past 3 days'],
  ['7d', 'Past 7 days'],
  ['1mo', 'Past 1 month'],
  ['today', 'Today'],
  ['yesterday', 'Yesterday'],
] as const;
function shortcutLabel(shortcut?: string) {
  return !shortcut || /^(today|yesterday)$/i.test(shortcut) ? '-' : shortcut;
}
const examples = {
  Recent: [
    '45m',
    '12 hours',
    '10d',
    '2 weeks',
    'last month',
    'yesterday',
    'today',
    'month to date',
  ],
  Calendar: [
    '2022',
    '2023 to 2024',
    'July 2024',
    'Jul 1',
    'Jul 1 - Jul 2',
    '7/1',
    '10:00 - 16:00',
  ],
  Since: ['since 7/1', 'Jul 2 12pm to now'],
  Unix: ['1783003329 - 1783608129', '1783609703 to now'],
};
function resolvedLabel(
  value: DateTimeRange | null,
  policy?: DateTimeRangePolicy,
  options: DateFormatOptions = {}
) {
  if (!value) return '';
  try {
    const { from, to } = policy
      ? policy.resolve(value)
      : resolveDateTimeRange(value);
    return from
      ? `${formatDateTimeRangeInputDate(from, options.locale ?? 'en-US')} – ${formatDateTimeRangeInputDate(to, options.locale ?? 'en-US')}`
      : '';
  } catch {
    // A UTC-only preview may be inverted even when valid in the reporting zone.
    return value.from
      ? `${formatDateTimeBound(value.from)} to ${formatDateTimeBound(value.to)}`
      : '';
  }
}
function summaryLabel(value: DateTimeRange | null, options: DateFormatOptions) {
  if (!value) return '';
  for (const [input, label] of presetInputs) {
    const parsed = parseDateTimeRangeInput(input);
    if (
      parsed.ok &&
      serializeDateTimeRange(parsed.range) === serializeDateTimeRange(value)
    )
      return label;
  }
  if (
    value.from &&
    !(value.from instanceof Date) &&
    !value.to &&
    value.from.offset.length === 0
  ) {
    switch (value.from.anchor) {
      case 'RELATIVE_ANCHOR_START_OF_WEEK':
        return 'Week to date';
      case 'RELATIVE_ANCHOR_START_OF_MONTH':
        return 'Month to date';
      case 'RELATIVE_ANCHOR_START_OF_YEAR':
        return 'Year to date';
      case 'RELATIVE_ANCHOR_NOW':
      case 'RELATIVE_ANCHOR_START_OF_TODAY':
      case 'RELATIVE_ANCHOR_START_OF_YESTERDAY':
      case 'RELATIVE_ANCHOR_START_OF_TOMORROW':
        // The labels below describe these anchors.
        break;
    }
  }
  if (
    value.from &&
    !(value.from instanceof Date) &&
    !value.to &&
    value.from.anchor === 'RELATIVE_ANCHOR_NOW' &&
    value.from.offset.length === 1
  ) {
    const [offset] = value.from.offset;
    if (offset && offset.amount < 0)
      return `Past ${-offset.amount} ${offset.unit.toLowerCase()}${offset.amount === -1 ? '' : 's'}`;
  }
  if (value.from instanceof Date) {
    return value.to instanceof Date
      ? dateTimeRangeLabel(value, options)
      : !value.to
        ? `Since ${formatDateTime(value.from, { ...options, timeZone: 'UTC' })}`
        : formatDateTimeRange(value);
  }
  return formatDateTimeRange(value);
}

function rangeError(
  range: DateTimeRange,
  maxRangeDays?: number,
  policy?: DateTimeRangePolicy
) {
  try {
    parseDateTimeRange(range, { maxRangeDays });
    policy?.resolve(range);
    return '';
  } catch (error) {
    return error instanceof Error ? error.message : 'Invalid date range.';
  }
}

function initialCalendarSelection(
  value: DateTimeRange | null,
  policy?: DateTimeRangePolicy
) {
  if (!value) return null;
  try {
    const now = new Date();
    const resolved = policy
      ? policy.resolve(value, now)
      : resolveDateTimeRange(value, now);
    const firstDay = resolved.from?.toISOString().slice(0, 10);
    const lastAllowedDay =
      policy?.bounds(now).maxDate ?? now.toISOString().slice(0, 10);
    if (!firstDay || firstDay > lastAllowedDay) return null;
    return {
      start: parseDate(firstDay),
      end: parseDate(
        new Date(resolved.to.getTime() - 1).toISOString().slice(0, 10)
      ),
    };
  } catch {
    return null;
  }
}

/** A datetime picker with presets, natural-language input, and a calendar.
 * Presets apply immediately; Enter or calendar Apply commits edits; dismissal discards them.
 * Unmodified arrows navigate presets or edit date segments. Escape returns from the
 * calendar to presets or closes the picker. Calendar days end at exclusive next UTC midnight.
 */
export function DateTimeRangePicker({
  value,
  onChange,
  liveOption,
  comparison,
  isDefault,
  onReset,
  calendarFooter,
  className,
  placeholder = 'Select date range…',
  label = 'Date range',
  labelPlacement = 'inline',
  maxRangeDays,
  policy,
  presets: configuredPresets,
  disabled,
}: DateTimeRangePickerProps) {
  const id = useId();
  const dateFormatting = useDateFormatting();
  const trigger = useRef<ComponentRef<'div'>>(null);
  const input = useRef<ComponentRef<'input'>>(null);
  const pending = useRef<{ value: string; start: number; end: number } | null>(
    null
  );
  const helpTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined
  );
  const [state, dispatch] = useReducer(
    dateTimeRangePickerReducer,
    initialPickerState
  );
  const {
    status,
    draft,
    edited,
    highlight,
    error,
    help,
    helpSide,
    calendarSelection,
    complete,
  } = state;
  const open = status !== 'closed';
  // The calendar includes both selected days. The filter ends at the next UTC midnight.
  const calendarRange =
    status === 'calendar' && calendarSelection
      ? {
          from: calendarSelection.start.toDate('UTC'),
          to: calendarSelection.end.add({ days: 1 }).toDate('UTC'),
        }
      : null;
  const calendarBounds = status === 'calendar' ? policy?.bounds() : undefined;
  // Stable calendar props let the memoized grid skip picker-only renders.
  const maxDay = calendarBounds?.maxDate ?? today('UTC').toString();
  const minDay = calendarBounds?.minDate;
  const calendarMaxDay = useMemo(() => parseDate(maxDay), [maxDay]);
  const calendarMinDay = useMemo(
    () => (minDay ? parseDate(minDay) : undefined),
    [minDay]
  );
  const changeCalendarSelection = useCallback(
    (calendarSelection: PickerCalendarSelection) =>
      dispatch({ type: 'update', value: { calendarSelection } }),
    []
  );
  const changeCalendarComplete = useCallback(
    (complete: boolean) => dispatch({ type: 'update', value: { complete } }),
    []
  );
  const [selectionRevision, setSelectionRevision] = useState(0);
  useLayoutEffect(() => {
    if (selectionRevision) {
      input.current?.focus({ preventScroll: true });
      input.current?.select();
    }
  }, [selectionRevision]);
  const popup = useRef<ComponentRef<'div'>>(null);
  useEffect(() => {
    if (!open) return;
    function dismissOutside(event: Event) {
      const target = event.target;
      if (
        !(target instanceof Element) ||
        trigger.current?.contains(target) ||
        popup.current?.contains(target)
      )
        return;
      // Calendar month/year selects render their own overlay in a portal, with
      // an underlay over the page: while one is open, an outside press only
      // dismisses that nested overlay.
      if (
        status === 'calendar' &&
        [...document.querySelectorAll('.altertable-popover-surface')].some(
          surface => !surface.contains(popup.current)
        )
      )
        return;
      dispatch({ type: 'close' });
      pending.current = null;
    }
    document.addEventListener('pointerdown', dismissOutside, true);
    document.addEventListener('focusin', dismissOutside, true);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside, true);
      document.removeEventListener('focusin', dismissOutside, true);
    };
  }, [open, status]);

  useEffect(() => () => clearTimeout(helpTimer.current), []);

  // Parsing and validating suggestions is stable across highlight, typing, and calendar renders.
  const presets = useMemo<
    (DateTimeRangePreset & { range: DateTimeRange; live: boolean })[]
  >(
    () =>
      [
        ...(liveOption
          ? [
              {
                shortcut: 'Live',
                label: 'Live',
                range: liveOption.dateTimeRange,
                live: true,
              },
            ]
          : []),
        ...(
          configuredPresets ??
          presetInputs.map(([shortcut, label]) => ({
            shortcut,
            label,
            range: shortcut,
          }))
        ).flatMap(preset => {
          if (typeof preset.range !== 'string')
            return [{ ...preset, range: preset.range, live: false }];
          const result = parseDateTimeRangeInput(preset.range);
          return result.ok
            ? [{ ...preset, range: result.range, live: false }]
            : [];
        }),
      ].filter(preset => !rangeError(preset.range, maxRangeDays, policy)),
    [liveOption, configuredPresets, maxRangeDays, policy]
  );
  const syntaxExamples = useMemo(
    () =>
      Object.entries(examples).map(
        ([group, items]) =>
          [
            group,
            items.filter(example => {
              const parsed = parseDateTimeRangeInput(example);
              return (
                parsed.ok && !rangeError(parsed.range, maxRangeDays, policy)
              );
            }),
          ] as const
      ),
    [maxRangeDays, policy]
  );
  const calendarIndex = presets.length;
  const moreIndex = calendarIndex + 1;
  const comparisonIndex = moreIndex + 1;
  const lastIndex = comparison?.range ? comparisonIndex : moreIndex;
  const live = !!(
    value &&
    liveOption?.isLive &&
    serializeDateTimeRange(value) ===
      serializeDateTimeRange(liveOption.dateTimeRange)
  );
  const selected = presets.find(
    preset =>
      value &&
      preset.live === live &&
      serializeDateTimeRange(preset.range) === serializeDateTimeRange(value)
  );
  function selectInput() {
    setSelectionRevision(revision => revision + 1);
  }
  function openPresets() {
    pending.current = null;
    const bounds = trigger.current?.getBoundingClientRect();
    dispatch({
      type: 'open',
      draft: resolvedLabel(value, policy, dateFormatting),
      helpSide:
        bounds && bounds.left >= 280
          ? 'left'
          : bounds && window.innerWidth - bounds.right >= 280
            ? 'right'
            : 'inline',
    });
    selectInput();
  }
  function close(focus = false) {
    dispatch({ type: 'close' });
    pending.current = null;
    if (focus) input.current?.focus();
  }
  function commit(range: DateTimeRange, isLive = false) {
    const issue = rangeError(range, maxRangeDays, policy);
    if (issue) {
      dispatch({ type: 'error', error: issue });
      return;
    }
    onChange(range, isLive);
    close(true);
  }
  function submit(text: string) {
    const normalized = normalizeDateTimeRangeInput(text, dateFormatting.locale);
    const result = parseDateTimeRangeInput(normalized);
    if (result.ok) {
      commit(result.range);
      return;
    }
    // Explicit bound expressions retain anchors on either side of the range.
    const [fromText, toText, ...extraBounds] =
      normalized.split(/\s+(?:to|–)\s+/i);
    if (
      fromText !== undefined &&
      toText !== undefined &&
      extraBounds.length === 0
    ) {
      try {
        const from = parseDateTimeBound(fromText);
        const to = parseDateTimeBound(toText);
        commit({ from, to });
        return;
      } catch {
        /* Show the same recoverable parse error as natural language. */
      }
    }
    dispatch({ type: 'error', error: "Couldn't parse that date range." });
  }
  function choose(index: number) {
    if (index === comparisonIndex) {
      if (comparison?.range) {
        comparison.onChange(!comparison.enabled);
        close(true);
      }
      return;
    }
    const preset = presets[index];
    if (preset) {
      commit(preset.range, preset.live);
      return;
    }
    if (index === calendarIndex) {
      dispatch({
        type: 'calendar',
        selection: initialCalendarSelection(value, policy),
      });
    } else {
      dispatch({ type: 'update', value: { highlight: moreIndex, help: true } });
      selectInput();
    }
  }
  function back() {
    dispatch({ type: 'highlight-preset', index: calendarIndex });
    selectInput();
  }
  function highlightOption(index: number) {
    dispatch({ type: 'highlight-preset', index });
    clearTimeout(helpTimer.current);
    if (index === moreIndex)
      dispatch({ type: 'update', value: { help: true } });
    else
      helpTimer.current = setTimeout(
        () => dispatch({ type: 'update', value: { help: false } }),
        300
      );
    requestAnimationFrame(() =>
      document
        .getElementById(`${id}-option-${index}`)
        ?.scrollIntoView({ block: 'nearest' })
    );
  }
  function navigateOption(index: number) {
    highlightOption(index);
    input.current?.focus();
    input.current?.select();
  }
  return (
    <PickerField label={label} labelPlacement={labelPlacement}>
      {/* The input owns keyboard activation; the surrounding padding shares its click target. */}
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
      <div
        ref={trigger}
        className={classNames('altertable-datetime-input', className)}
        data-disabled={disabled || undefined}
        data-invalid={!!error || undefined}
        data-atbl-focus="group"
        data-atbl-internal-surface="field"
        onClick={() => {
          if (!disabled && !open) openPresets();
        }}
      >
        <span className="altertable-datetime-shortcut" aria-hidden="true">
          <span>{shortcutLabel(selected?.shortcut)}</span>
        </span>
        <input
          ref={input}
          data-atbl-control="text"
          onPointerDown={() => {
            pending.current = null;
          }}
          role="combobox"
          aria-label={label}
          aria-expanded={open}
          aria-controls={open ? `${id}-popup` : undefined}
          aria-haspopup={status === 'calendar' ? 'dialog' : 'listbox'}
          aria-autocomplete={!open || status === 'presets' ? 'list' : 'none'}
          aria-activedescendant={
            open && status !== 'calendar' && highlight >= 0
              ? `${id}-option-${highlight}`
              : undefined
          }
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          disabled={disabled}
          readOnly={!open}
          placeholder={placeholder}
          value={
            open
              ? draft
              : live
                ? 'Live'
                : `${selected?.label ?? summaryLabel(value, dateFormatting)}${comparison?.enabled ? ' · vs previous' : ''}`
          }
          onFocus={() => dispatch({ type: 'update', value: { error: '' } })}
          onChange={event => {
            pending.current = null;
            dispatch({ type: 'edit', draft: event.target.value });
          }}
          onKeyDown={event => {
            if (!event.key.startsWith('Arrow') && event.key !== 'Enter')
              pending.current = null;
            if (
              event.key.startsWith('Arrow') &&
              (event.shiftKey || event.ctrlKey || event.altKey || event.metaKey)
            ) {
              pending.current = null;
              return;
            }
            if (!open) {
              if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(event.key)) {
                event.preventDefault();
                openPresets();
              }
              return;
            }
            if (event.key === 'Escape') {
              event.preventDefault();
              if (status === 'calendar') back();
              else close(true);
              return;
            }
            if (event.key === 'Tab') {
              close();
              return;
            }
            if (event.key === 'Enter') {
              event.preventDefault();
              if (status === 'presets' && highlight >= 0 && !edited)
                choose(highlight);
              else if (status === 'calendar') {
                if (complete && calendarRange) commit(calendarRange);
              } else {
                submit(pending.current?.value ?? event.currentTarget.value);
                pending.current = null;
              }
              return;
            }
            const current = pending.current ?? {
              value: event.currentTarget.value,
              start: event.currentTarget.selectionStart ?? 0,
              end: event.currentTarget.selectionEnd ?? 0,
            };
            const args = {
              value: current.value,
              locale: dateFormatting.locale,
              selectionStart: current.start,
              selectionEnd: current.end,
              direction: (event.key === 'ArrowLeft' || event.key === 'ArrowDown'
                ? -1
                : 1) as -1 | 1,
            };
            if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
              dispatch({ type: 'edit-segment' });
              const selection = getDateTimeRangeInputSegmentSelection(args);
              if (selection) {
                event.preventDefault();
                pending.current = { value: current.value, ...selection };
                input.current?.setSelectionRange(
                  selection.start,
                  selection.end
                );
              }
            }
            if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
              const edit = editDateTimeRangeInputSegment(args);
              if (edit) {
                event.preventDefault();
                pending.current = edit;
                dispatch({ type: 'edit', draft: edit.value });
                requestAnimationFrame(() => {
                  const next = pending.current;
                  if (next)
                    input.current?.setSelectionRange(next.start, next.end);
                });
              } else if (status === 'presets') {
                event.preventDefault();
                navigateOption(
                  highlight < 0
                    ? event.key === 'ArrowDown'
                      ? 0
                      : lastIndex
                    : (highlight +
                        (event.key === 'ArrowDown' ? 1 : -1) +
                        lastIndex +
                        1) %
                        (lastIndex + 1)
                );
              }
            }
            if (
              status === 'presets' &&
              (event.key === 'Home' || event.key === 'End')
            ) {
              event.preventDefault();
              navigateOption(event.key === 'Home' ? 0 : lastIndex);
            }
          }}
        />
        {!disabled && onReset && !isDefault && value && (
          <button
            type="button"
            className="altertable-datetime-reset"
            data-atbl-internal-surface="control"
            data-atbl-focus="ring"
            data-atbl-control="action"
            aria-label="Reset date range"
            onClick={event => {
              event.stopPropagation();
              onReset();
            }}
          >
            <AppIcon name="reset" size={14} />
          </button>
        )}
        {error && (
          <span id={`${id}-error`} role="alert" className="altertable-sr-only">
            {error}
          </span>
        )}
        <AppIcon name="disclosure" size={14} />
      </div>
      <PopoverSurface
        triggerRef={trigger}
        isOpen={open}
        onOpenChange={next => {
          if (!next) close();
        }}
        isNonModal
        placement="bottom start"
        shouldCloseOnInteractOutside={element =>
          !trigger.current?.contains(element)
        }
        className="altertable-datetime-popover"
      >
        <div
          ref={popup}
          onKeyDownCapture={event => {
            if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              if (status === 'calendar') back();
              else close(true);
            }
            if (
              event.key === 'Tab' &&
              event.shiftKey &&
              event.target instanceof HTMLButtonElement &&
              event.target.getAttribute('role') === 'checkbox'
            ) {
              event.preventDefault();
              input.current?.focus();
            }
          }}
        >
          {status === 'calendar' ? (
            <div
              id={`${id}-popup`}
              role="dialog"
              aria-label={`${label} calendar`}
              className="altertable-datetime-calendar-panel"
            >
              <DateTimeRangeCalendar
                value={calendarSelection}
                currentDay={calendarMaxDay}
                minDay={calendarMinDay}
                maxRangeDays={Math.min(
                  maxRangeDays ?? Infinity,
                  calendarBounds?.maxRangeDays ?? Infinity
                )}
                onChange={changeCalendarSelection}
                onCompleteChange={changeCalendarComplete}
              />
              <footer className="altertable-datetime-actions">
                <Button onClick={back}>
                  <AppIcon name="previous" size={16} /> Presets
                </Button>
                <Button
                  variant="primary"
                  disabled={
                    !complete ||
                    !calendarRange ||
                    !!rangeError(calendarRange, maxRangeDays, policy)
                  }
                  onClick={() => {
                    if (calendarRange) commit(calendarRange);
                  }}
                >
                  Apply
                </Button>
              </footer>
              {calendarFooter}
            </div>
          ) : (
            <>
              <div
                id={`${id}-popup`}
                role="listbox"
                aria-label="Date range presets"
                aria-multiselectable={comparison ? true : undefined}
                className="altertable-datetime-presets"
              >
                {[
                  ...presets.map(preset => preset.label),
                  'Select from calendar…',
                  'More',
                  ...(comparison ? ['Compare with previous period'] : []),
                ].map((text, index) => {
                  const preset = presets[index];
                  const isComparison = index === comparisonIndex;
                  const isSelected = isComparison
                    ? comparison?.enabled
                    : preset === selected && !!preset;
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
                      aria-selected={isSelected}
                      disabled={isComparison && !comparison?.range}
                      data-selected={isSelected || undefined}
                      data-highlighted={highlight === index || undefined}
                      data-divider={
                        index === calendarIndex ||
                        isComparison ||
                        preset?.shortcut === 'today' ||
                        (index === 1 && !!liveOption) ||
                        undefined
                      }
                      onMouseDown={event => event.preventDefault()}
                      onMouseMove={() => highlightOption(index)}
                      onClick={() => choose(index)}
                    >
                      <span
                        className="altertable-datetime-shortcut"
                        aria-hidden="true"
                      >
                        {isComparison ? (
                          <span>vs</span>
                        ) : preset ? (
                          <span>{shortcutLabel(preset.shortcut)}</span>
                        ) : (
                          <AppIcon
                            name={
                              index === calendarIndex
                                ? 'calendar'
                                : 'moreActions'
                            }
                            size={14}
                          />
                        )}
                      </span>
                      <span>
                        {text}
                        {isComparison && (
                          <small>
                            {comparison?.range
                              ? dateTimeRangeLabel(
                                  comparison.range,
                                  dateFormatting
                                )
                              : 'Outside available source coverage'}
                          </small>
                        )}
                      </span>
                      <span
                        className="altertable-datetime-check"
                        aria-hidden="true"
                      >
                        {isSelected && <AppIcon name="check" />}
                      </span>
                    </button>
                  );
                })}
              </div>
              {/* Pointer retention lets users cross the gap to the keyboard-accessible example buttons. */}
              {(help || !!error) && (
                // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Hover retains the help panel while crossing the popup gap.
                <aside
                  aria-label="Date range syntax help"
                  className="altertable-datetime-help"
                  data-side={helpSide}
                  onMouseEnter={() => clearTimeout(helpTimer.current)}
                  onMouseLeave={() => {
                    if (!error && highlight !== moreIndex)
                      helpTimer.current = setTimeout(
                        () =>
                          dispatch({ type: 'update', value: { help: false } }),
                        300
                      );
                  }}
                >
                  <strong>Date range syntax</strong>
                  {syntaxExamples.map(([group, items]) => (
                    <section key={group}>
                      <h4>{group}</h4>
                      <div>
                        {items.map(example => (
                          <button
                            data-atbl-internal-surface="control"
                            data-atbl-focus="inset"
                            data-atbl-control="action"
                            type="button"
                            key={example}
                            onMouseDown={event => event.preventDefault()}
                            onClick={() => submit(example)}
                          >
                            {example}
                          </button>
                        ))}
                      </div>
                    </section>
                  ))}
                </aside>
              )}
            </>
          )}
        </div>
      </PopoverSurface>
    </PickerField>
  );
}
