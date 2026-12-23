import {
  AppIcon,
  classNames,
  PopoverSurface,
  useAuthoringWarning,
} from '@altertable/data-app-visualization/internal';
/* eslint-disable jsx-a11y/prefer-tag-over-role -- The editable combobox owns a custom listbox and calendar popup, not a native select. */
import {
  formatDateTimeBound,
  resolveDateTimeRange,
  type DateTimeRange,
  type DateTimeRangePolicy,
  type DateTimeRangePresetEntry,
} from '@altertable/data-app/contract';
import { fromDate, toCalendarDateTime, today } from '@internationalized/date';
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ComponentRef,
  type KeyboardEvent,
  type ReactNode,
} from 'react';

import { useDateFormatting } from '../date-formatting.ts';
import {
  editDateTimeRangeInputSegment,
  formatDateTimeRangeInput,
  getDateTimeRangeInputSegmentSelection,
  type DateTimeInputFormat,
} from './date-time-range-input.ts';
import {
  dateTimeRangeBadge,
  dateTimeRangeKey,
  dateTimeRangeLabel,
  describeDateTimeRange,
} from './date-time-range-label.ts';
import {
  completeRange,
  interpretRange,
  rangeError,
  readPresets,
  type InterpretedRange,
  type RangeLimits,
  type RangeOption,
  type RangeOptionGroup,
} from './date-time-range-options.ts';
import {
  dateTimeRangePickerReducer,
  type OpenPicker,
} from './date-time-range-picker-state.ts';
import { stepDateTimeRange } from './date-time-range-step.ts';
import {
  DateTimeRangeCalendarPanel,
  initialCalendarSelection,
  selectedRange,
} from './DateTimeRangeCalendarPanel.tsx';
import { DateTimeRangeInput } from './DateTimeRangeInput.tsx';
import {
  DateTimeRangeMenu,
  RangeBadge,
  RangeStepper,
  RangeSyntaxHelp,
  type MenuGroup,
  type MenuItem,
} from './DateTimeRangeMenu.tsx';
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
  /** Suggestions in display order: range text such as "7d", labeled presets, or groups
   * with a heading. Omit for defaults; [] retains calendar and text entry.
   * Invalid or over-limit suggestions are omitted; typed input is not restricted to the menu.
   */
  presets?: readonly DateTimeRangePresetEntry[];
  disabled?: boolean;
  isDefault?: boolean;
  onReset?: () => void;
  /** Content below the calendar's actions, such as a note about data coverage. */
  calendarFooter?: ReactNode;
  /** Optional controlled comparison with the immediately preceding equal-length interval. */
  comparison?: {
    enabled: boolean;
    range: DateTimeRange | null;
    onChange: (enabled: boolean) => void;
  };
};

const HELP_WIDTH = 312;
const HELP_CLOSE_DELAY = 300;

/** A datetime picker with presets, natural-language input, and a calendar.
 * Presets apply immediately. Typing previews what the text selects and completes it;
 * Enter or calendar Apply commits, and dismissal discards. Page Up and Page Down step to
 * the adjacent period. Unmodified arrows navigate options or edit date segments. Escape
 * returns from the calendar to presets or closes the picker. Whole-day ranges read as
 * inclusive days; their value ends at the exclusive next UTC midnight.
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
  presets,
  disabled,
}: DateTimeRangePickerProps) {
  const id = useId();
  const dateFormatting = useDateFormatting();
  const { locale } = dateFormatting;
  const limits = useMemo(
    (): RangeLimits => ({ maxRangeDays, policy }),
    [maxRangeDays, policy]
  );
  const trigger = useRef<ComponentRef<'div'>>(null);
  const input = useRef<ComponentRef<'input'>>(null);
  const popup = useRef<ComponentRef<'div'>>(null);
  /** An edited date segment, until the input shows it. */
  const pending = useRef<{ value: string; start: number; end: number } | null>(
    null
  );
  const helpTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined
  );
  useEffect(() => () => clearTimeout(helpTimer.current), []);
  const [state, dispatch] = useReducer(dateTimeRangePickerReducer, {
    status: 'closed',
  });
  const open = state.status !== 'closed';
  const draft = state.status === 'menu' ? state.draft : null;
  const error = state.status === 'menu' ? state.error : '';

  const [selectionRevision, setSelectionRevision] = useState(0);
  useLayoutEffect(() => {
    if (selectionRevision) {
      input.current?.focus({ preventScroll: true });
      input.current?.select();
    }
  }, [selectionRevision]);
  function selectInput() {
    setSelectionRevision(revision => revision + 1);
  }

  const { groups: presetGroups, unreadable } = useMemo(
    () => readPresets(presets, { locale }),
    [presets, locale]
  );
  useAuthoringWarning(
    `${label} picker`,
    unreadable.length
      ? `DateTimeRangePicker cannot read the range of these presets: ${unreadable.join(', ')}; leaving them out. Use text such as "7d", "MTD", or "Q3 2026", or { from, to }.`
      : undefined
  );
  const liveRange = liveOption?.dateTimeRange;
  const valueKey = value && dateTimeRangeKey(value);
  const live = !!(
    liveRange &&
    liveOption.isLive &&
    valueKey === dateTimeRangeKey(liveRange)
  );
  const selected: RangeOption | undefined = live
    ? { label: 'Live', range: liveRange, live }
    : presetGroups
        .flatMap(group => group.options)
        .find(option => dateTimeRangeKey(option.range) === valueKey);

  // The popup resolves every date it shows from the instant it opened.
  const openedAt = open ? state.now : undefined;
  const format = useMemo(
    (): DateTimeInputFormat | undefined =>
      openedAt && { locale, now: wallClock(openedAt, policy) },
    [openedAt, locale, policy]
  );
  const menu = useMemo((): {
    interpretation?: InterpretedRange;
    groups: RangeOptionGroup[];
  } => {
    if (!format) return { groups: [] };
    const liveKey = liveRange && dateTimeRangeKey(liveRange);
    const allowed: RangeOptionGroup[] = [
      ...(liveRange
        ? [{ options: [{ label: 'Live', range: liveRange, live: true }] }]
        : []),
      ...presetGroups,
    ].map(group => ({
      ...group,
      options: group.options.filter(
        option =>
          // Live already offers its range, moving with the present.
          (option.live || dateTimeRangeKey(option.range) !== liveKey) &&
          !rangeError(option.range, limits)
      ),
    }));
    if (!draft?.trim()) return { groups: allowed };
    const options = allowed.flatMap(group => group.options);
    const interpretation = interpretRange(draft, { ...format, limits });
    const completions = completeRange(draft, options).filter(
      option => !rangeError(option.range, limits)
    );
    if (interpretation.status !== 'valid')
      return { interpretation, groups: [{ options: completions }] };
    const key = dateTimeRangeKey(interpretation.range);
    function isInterpreted(option: RangeOption) {
      return !option.live && dateTimeRangeKey(option.range) === key;
    }
    return {
      interpretation,
      groups: [
        {
          options: [
            options.find(isInterpreted) ?? {
              label: describeDateTimeRange(interpretation.range, { locale }),
              range: interpretation.range,
            },
          ],
        },
        { options: completions.filter(option => !isInterpreted(option)) },
      ],
    };
  }, [format, draft, liveRange, presetGroups, limits, locale]);
  const { interpretation } = menu;
  const menuGroups: MenuGroup[] = menu.groups
    .filter(group => group.options.length)
    .map(({ label, options }) => ({
      label,
      items: options.map(option => ({ kind: 'range', ...option })),
    }));
  // Comparing applies at once; the rows after it open another step.
  const footer: MenuItem[][] = [
    ...(comparison
      ? [
          [
            {
              kind: 'comparison' as const,
              enabled: comparison.enabled,
              range: comparison.range,
            },
          ],
        ]
      : []),
    [{ kind: 'calendar' }, { kind: 'text' }],
  ];
  const optionCount = menuGroups.reduce(
    (count, group) => count + group.items.length,
    0
  );
  const items = [...menuGroups.flatMap(group => group.items), ...footer.flat()];
  const lastIndex = items.length - 1;
  // Enter commits what the text says, or its first completion when it says nothing yet.
  // Text naming a range outside the limits commits nothing, so readers see why.
  const defaultHighlight =
    interpretation && interpretation.status !== 'rejected' && optionCount
      ? 0
      : -1;
  const highlight =
    (state.status === 'menu' ? state.highlight : null) ?? defaultHighlight;

  function resolve(range: DateTimeRange) {
    return openedAt ? resolveRange(range, openedAt, policy) : null;
  }
  const applied = open && value ? resolve(value) : null;
  const appliedText = !value
    ? ''
    : applied && format
      ? formatDateTimeRangeInput(applied, format)
      : value.from
        ? `${formatDateTimeBound(value.from)} to ${formatDateTimeBound(value.to)}`
        : '';
  const calendarRange =
    state.status === 'calendar' ? selectedRange(state.selection) : null;

  function step(direction: -1 | 1) {
    if (!value || !applied || !format) return null;
    const next = stepDateTimeRange({
      value,
      resolved: applied,
      direction,
      now: format.now,
    });
    return next && !rangeError(next, limits) ? next : null;
  }
  function applyStep(range: DateTimeRange | null) {
    if (!range) return;
    pending.current = null;
    onChange(range, false);
    dispatch({ type: 'step' });
    selectInput();
  }

  function openMenu() {
    pending.current = null;
    dispatch({ type: 'open', ...opening(trigger.current) });
    selectInput();
  }
  function close(focus = false) {
    clearTimeout(helpTimer.current);
    dispatch({ type: 'close' });
    pending.current = null;
    if (focus) input.current?.focus();
  }
  function commit(range: DateTimeRange, isLive = false) {
    onChange(range, isLive);
    close(true);
  }
  function submit(text: string) {
    if (!format) return;
    const result = interpretRange(text, { ...format, limits });
    if (result.status === 'valid') commit(result.range);
    else
      dispatch({
        type: 'reject',
        error:
          result.status === 'rejected'
            ? result.error
            : "Couldn't parse that date range.",
      });
  }
  function choose(item: MenuItem) {
    switch (item.kind) {
      case 'range':
        commit(item.range, item.live);
        return;
      case 'calendar':
        dispatch({
          type: 'calendar',
          selection: initialCalendarSelection(
            value,
            applied,
            policy?.bounds().maxDate ?? today('UTC').toString()
          ),
        });
        return;
      case 'text':
        highlightOption(items.indexOf(item));
        selectInput();
        return;
      case 'comparison':
        if (!comparison?.range) return;
        comparison.onChange(!comparison.enabled);
        close(true);
        return;
    }
  }
  function back() {
    dispatch({
      type: 'back',
      highlight: items.findIndex(item => item.kind === 'calendar'),
    });
    selectInput();
  }
  function showHelp(visible: boolean) {
    clearTimeout(helpTimer.current);
    if (visible) dispatch({ type: 'help', visible });
    else
      helpTimer.current = setTimeout(
        () => dispatch({ type: 'help', visible }),
        HELP_CLOSE_DELAY
      );
  }
  function highlightOption(index: number) {
    dispatch({ type: 'highlight', index });
    showHelp(items[index]?.kind === 'text');
  }
  function navigateOption(index: number) {
    highlightOption(index);
    // Typing then replaces the applied dates, but keeps text being completed.
    if (draft === null) input.current?.select();
    requestAnimationFrame(() =>
      document
        .getElementById(`${id}-option-${index}`)
        ?.scrollIntoView({ block: 'nearest' })
    );
  }

  function submitInput(inputText: string) {
    const text = pending.current?.value ?? inputText;
    const edited = text !== appliedText;
    pending.current = null;
    const item = items[highlight];
    const movedTo = state.status === 'menu' && state.highlight !== null;
    if (item && (movedTo || interpretation?.status === 'unreadable'))
      choose(item);
    // Submitting the applied dates unchanged keeps a relative range relative.
    else if (!edited) close(true);
    else submit(text);
  }
  function moveSegment(event: KeyboardEvent<ComponentRef<'input'>>) {
    if (!format) return false;
    const current = pending.current ?? {
      value: event.currentTarget.value,
      start: event.currentTarget.selectionStart ?? 0,
      end: event.currentTarget.selectionEnd ?? 0,
    };
    const forward = event.key === 'ArrowRight' || event.key === 'ArrowUp';
    const args = {
      value: current.value,
      format,
      selectionStart: current.start,
      selectionEnd: current.end,
      direction: forward ? (1 as const) : (-1 as const),
    };
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      dispatch({ type: 'highlight', index: null });
      const selection = getDateTimeRangeInputSegmentSelection(args);
      if (!selection) return false;
      pending.current = { value: current.value, ...selection };
      input.current?.setSelectionRange(selection.start, selection.end);
      return true;
    }
    const edit = editDateTimeRangeInputSegment(args);
    if (!edit) return false;
    pending.current = edit;
    dispatch({ type: 'edit', draft: edit.value });
    requestAnimationFrame(() => {
      const next = pending.current;
      if (next) input.current?.setSelectionRange(next.start, next.end);
    });
    return true;
  }
  function onKeyDown(event: KeyboardEvent<ComponentRef<'input'>>) {
    const { key } = event;
    const isArrow = key.startsWith('Arrow');
    const modified =
      event.shiftKey || event.ctrlKey || event.altKey || event.metaKey;
    if (isArrow ? modified : key !== 'Enter') pending.current = null;
    if (isArrow && modified) return;
    if (!open) {
      if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(key)) {
        event.preventDefault();
        openMenu();
      }
      return;
    }
    switch (key) {
      case 'Escape':
        event.preventDefault();
        if (state.status === 'calendar') back();
        else close(true);
        return;
      case 'Tab':
        close();
        return;
      case 'Enter':
        event.preventDefault();
        if (state.status === 'menu') submitInput(event.currentTarget.value);
        else if (state.complete && calendarRange) commit(calendarRange);
        return;
      default:
        // Other keys either move through the menu below or edit the text.
        break;
    }
    if (isArrow && moveSegment(event)) {
      event.preventDefault();
      return;
    }
    if (state.status !== 'menu') return;
    switch (key) {
      case 'ArrowDown':
        event.preventDefault();
        navigateOption(highlight >= lastIndex ? 0 : highlight + 1);
        return;
      case 'ArrowUp':
        event.preventDefault();
        navigateOption(highlight <= 0 ? lastIndex : highlight - 1);
        return;
      case 'Home':
      case 'End':
        // The keys move the caret once readers place it to edit the text.
        if (draft !== null || !isAllSelected(event.currentTarget)) return;
        event.preventDefault();
        navigateOption(key === 'Home' ? 0 : lastIndex);
        return;
      case 'PageUp':
      case 'PageDown':
        event.preventDefault();
        if (draft === null) applyStep(step(key === 'PageUp' ? -1 : 1));
        return;
      default:
        // Every other key edits the text.
        break;
    }
  }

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
        state.status === 'calendar' &&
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
  }, [open, state.status]);

  // The badge describes what the field shows: a preview, or the applied range.
  const preview =
    state.status === 'calendar'
      ? calendarRange
      : interpretation?.status === 'valid'
        ? interpretation.range
        : null;
  const badge =
    state.status === 'calendar' || draft !== null
      ? preview && dateTimeRangeBadge(preview)
      : live
        ? 'Live'
        : (selected?.shortcut ?? (value && dateTimeRangeBadge(value)));
  const message =
    error ||
    (interpretation?.status === 'rejected'
      ? interpretation.error
      : interpretation?.status === 'unreadable' && !optionCount
        ? 'No matching range. Try “10d”, “previous month”, or “Jul 1 – Jul 2”.'
        : '');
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
          if (!disabled && !open) openMenu();
        }}
      >
        <RangeBadge>{badge}</RangeBadge>
        <DateTimeRangeInput
          inputRef={input}
          format={format}
          onSelectPart={part => {
            pending.current = part;
            dispatch({ type: 'highlight', index: null });
          }}
          data-atbl-control="text"
          onPointerDown={() => {
            pending.current = null;
          }}
          role="combobox"
          aria-label={label}
          aria-expanded={open}
          aria-controls={open ? `${id}-popup` : undefined}
          aria-haspopup={state.status === 'calendar' ? 'dialog' : 'listbox'}
          aria-autocomplete={state.status === 'calendar' ? 'none' : 'list'}
          aria-activedescendant={
            state.status === 'menu' && highlight >= 0
              ? `${id}-option-${highlight}`
              : undefined
          }
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          autoComplete="off"
          spellCheck={false}
          disabled={disabled}
          readOnly={!open}
          placeholder={placeholder}
          value={
            state.status === 'calendar'
              ? calendarRange && format
                ? formatDateTimeRangeInput(calendarRange, format)
                : ''
              : open
                ? (draft ?? appliedText)
                : value
                  ? `${selected?.label ?? describeDateTimeRange(value, dateFormatting)}${comparison?.enabled ? ' · vs previous' : ''}`
                  : ''
          }
          onChange={event => {
            pending.current = null;
            dispatch({ type: 'edit', draft: event.target.value });
          }}
          onKeyDown={onKeyDown}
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
            // Escape in the month and year lists, which render elsewhere, closes those.
            if (
              event.key !== 'Escape' ||
              !(event.target instanceof Node) ||
              !event.currentTarget.contains(event.target)
            )
              return;
            event.preventDefault();
            event.stopPropagation();
            if (state.status === 'calendar') back();
            else close(true);
          }}
        >
          {state.status === 'calendar' && (
            <DateTimeRangeCalendarPanel
              id={`${id}-popup`}
              label={label}
              selection={state.selection}
              complete={state.complete}
              limits={limits}
              dispatch={dispatch}
              onApply={commit}
              onBack={back}
            >
              {calendarFooter}
            </DateTimeRangeCalendarPanel>
          )}
          {state.status === 'menu' && format && (
            <>
              {draft === null && applied && (
                <RangeStepper
                  dates={dateTimeRangeLabel(applied, dateFormatting)}
                  previous={step(-1)}
                  next={step(1)}
                  onStep={applyStep}
                />
              )}
              {message && (
                <p
                  id={`${id}-error`}
                  role={error ? 'alert' : undefined}
                  className="altertable-datetime-message"
                  data-error={!!error || undefined}
                >
                  {message}
                </p>
              )}
              <DateTimeRangeMenu
                id={id}
                groups={menuGroups}
                footer={footer}
                highlight={highlight}
                selected={selected}
                resolve={resolve}
                now={format.now}
                dateFormatting={dateFormatting}
                onHighlight={highlightOption}
                onChoose={choose}
              />
              {state.help && (
                <RangeSyntaxHelp
                  side={state.helpSide}
                  timeZone={policy?.timeZone ?? 'UTC'}
                  format={format}
                  limits={limits}
                  resolve={resolve}
                  dateFormatting={dateFormatting}
                  onChoose={submit}
                  onMouseEnter={() => clearTimeout(helpTimer.current)}
                  onMouseLeave={() => {
                    if (!error && items[highlight]?.kind !== 'text')
                      showHelp(false);
                  }}
                />
              )}
            </>
          )}
        </div>
      </PopoverSurface>
    </PickerField>
  );
}

/** The time the popup opens, and the side of it with room for the syntax help. */
function opening(trigger: ComponentRef<'div'> | null): OpenPicker {
  const bounds = trigger?.getBoundingClientRect();
  const fitsLeft = !!bounds && bounds.left >= HELP_WIDTH;
  const fitsRight = !!bounds && window.innerWidth - bounds.right >= HELP_WIDTH;
  return {
    now: new Date(),
    helpSide: fitsLeft ? 'left' : fitsRight ? 'right' : 'inline',
  };
}

function isAllSelected({
  value,
  selectionStart,
  selectionEnd,
}: ComponentRef<'input'>) {
  return selectionStart === 0 && selectionEnd === value.length;
}

/** The reporting zone's clock, encoded in UTC like every range bound. */
function wallClock(now: Date, policy?: DateTimeRangePolicy) {
  return policy
    ? toCalendarDateTime(fromDate(now, policy.timeZone)).toDate('UTC')
    : now;
}

function resolveRange(
  range: DateTimeRange,
  now: Date,
  policy?: DateTimeRangePolicy
) {
  try {
    const { from, to } = policy
      ? policy.resolve(range, now)
      : resolveDateTimeRange(range, now);
    return from ? { from, to } : null;
  } catch {
    // A UTC-only preview may be inverted even when valid in the reporting zone.
    return null;
  }
}
