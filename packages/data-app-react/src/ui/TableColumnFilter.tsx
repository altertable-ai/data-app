import { GradientScroll } from '@altertable/data-app-visualization/internal';
import { PressButton } from '@altertable/data-app-visualization/internal';
import { PopoverSurface } from '@altertable/data-app-visualization/internal';
import { SelectionMark } from '@altertable/data-app-visualization/internal';
import {
  isActiveFilter,
  type ColumnSummary,
  type DistinctValue,
  type TableColumnFilter,
  type TableColumnKind,
} from '@altertable/data-app-visualization/internal';
import { formatNumber } from '@altertable/data-app/format';
import { dateTimeFormat } from '@altertable/data-app/internal';
import { parseDate, today } from '@internationalized/date';
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type RefObject,
} from 'react';
import {
  Dialog,
  ListBox,
  ListBoxItem,
  type Selection,
} from 'react-aria-components';

import { useDateFormatting } from '../date-formatting.ts';
import { DateTimeRangeCalendar } from './DateTimeRangeCalendar.tsx';
import { NumberRangeField } from './NumberField.tsx';
import { SearchInput } from './SearchInput.tsx';

const MAX_LISTED_VALUES = 100;
const EMPTY_VALUE_LABEL = '(Empty)';

export type ColumnFilterPopoverProps = {
  label: string;
  kind: TableColumnKind;
  /** The column header's button, which the popover opens beside. */
  triggerRef: RefObject<Element | null>;
  placement: 'bottom start' | 'bottom end';
  open: boolean;
  onOpenChange: (open: boolean) => void;
  value: TableColumnFilter | undefined;
  /** Read only when the editor opens. */
  summary: () => ColumnSummary;
  onChange: (filter: TableColumnFilter | undefined) => void;
};
/** Edits one column's filter: values, a number range, or a range of days. */
export function ColumnFilterPopover({
  label,
  kind,
  triggerRef,
  placement,
  open,
  onOpenChange,
  value,
  summary,
  onChange,
}: ColumnFilterPopoverProps) {
  const active = isActiveFilter(value);
  const details = open ? summary() : undefined;
  return (
    <PopoverSurface
      triggerRef={triggerRef}
      isOpen={open}
      onOpenChange={onOpenChange}
      className={
        kind === 'text'
          ? 'altertable-choice-picker-popover'
          : 'altertable-number-filter-popover'
      }
      placement={placement}
    >
      <Dialog
        aria-label={`Filter ${label}`}
        className={
          kind === 'text'
            ? 'altertable-choice-picker-dialog'
            : 'altertable-number-filter-dialog'
        }
      >
        {details?.kind === 'text' ? (
          <ValuesFilterEditor
            label={label}
            options={details.values}
            selected={value?.kind === 'values' ? value.values : []}
            onChange={next =>
              onChange(
                next.length ? { kind: 'values', values: next } : undefined
              )
            }
          />
        ) : (
          <div className="altertable-number-filter-editor altertable-table-filter-editor">
            <h3>{label}</h3>
            {details?.kind === 'datetime' ? (
              <DayRangeCalendar
                label={label}
                firstDay={details.firstDay}
                lastDay={details.lastDay}
                value={value?.kind === 'days' ? value : {}}
                onChange={({ from, to }) =>
                  onChange({ kind: 'days', from, to })
                }
              />
            ) : (
              <NumberRangeField
                label={label}
                value={value?.kind === 'range' ? value : {}}
                onChange={({ min, max }) =>
                  onChange(
                    min === undefined && max === undefined
                      ? undefined
                      : { kind: 'range', min, max }
                  )
                }
              />
            )}
          </div>
        )}
        {active && (
          <div className="altertable-choice-picker-actions">
            <PressButton
              variant="ghost"
              size="compact"
              onPress={() => {
                onChange(undefined);
                onOpenChange(false);
              }}
            >
              Clear filter
            </PressButton>
          </div>
        )}
      </Dialog>
    </PopoverSurface>
  );
}

type ValuesFilterEditorProps = {
  label: string;
  options: readonly DistinctValue[];
  selected: readonly string[];
  onChange: (values: string[]) => void;
};
function ValuesFilterEditor({
  label,
  options,
  selected,
  onChange,
}: ValuesFilterEditorProps) {
  const [search, setSearch] = useState('');
  const searchRef = useRef<ComponentRef<'input'>>(null);
  const listRef = useRef<ComponentRef<'div'>>(null);
  const statusId = useId();
  useEffect(() => searchRef.current?.focus(), []);

  const query = search.trim().toLocaleLowerCase();
  const known = new Set(options.map(option => option.key));
  // Keep selections that the current rows no longer contain, so they can be cleared.
  const all = [
    ...options,
    ...selected.filter(key => !known.has(key)).map(key => ({ key, count: 0 })),
  ];
  const matches = query
    ? all.filter(option =>
        valueLabel(option.key).toLocaleLowerCase().includes(query)
      )
    : all;
  const listed = matches.slice(0, MAX_LISTED_VALUES);
  const status =
    matches.length > listed.length
      ? `Showing ${listed.length} of ${matches.length} values. Search to find more.`
      : `${matches.length} ${matches.length === 1 ? 'value' : 'values'}`;

  function select(selection: Selection) {
    if (selection === 'all') return;
    const visible = new Set(listed.map(option => option.key));
    // Selections hidden by the search stay selected.
    onChange([
      ...selected.filter(key => !visible.has(key)),
      ...[...selection].map(String),
    ]);
  }

  return (
    <>
      <SearchInput
        focusRing={false}
        size="compact"
        ref={searchRef}
        aria-label={`Search ${label.toLocaleLowerCase()} values`}
        aria-describedby={statusId}
        placeholder="Search values"
        value={search}
        onChange={event => setSearch(event.currentTarget.value)}
        onKeyDown={event => {
          if (event.key !== 'ArrowDown' || !listed.length) return;
          event.preventDefault();
          listRef.current?.focus();
        }}
      />
      <output
        id={statusId}
        className="altertable-choice-picker-status"
        aria-live="polite"
      >
        {status}
      </output>
      <GradientScroll className="altertable-choice-picker-options">
        {listed.length > 0 ? (
          <ListBox
            ref={listRef}
            items={listed.map(option => ({ ...option, id: option.key }))}
            aria-label={`${label} values`}
            aria-describedby={statusId}
            selectionMode="multiple"
            selectionBehavior="toggle"
            escapeKeyBehavior="none"
            selectedKeys={new Set(selected)}
            onSelectionChange={select}
          >
            {option => (
              <ListBoxItem
                data-atbl-internal-surface="option"
                data-atbl-focus="inset"
                data-atbl-control="action"
                id={option.key}
                textValue={valueLabel(option.key)}
              >
                <SelectionMark
                  selected={selected.includes(option.key)}
                  multiple
                />
                <span className="altertable-table-filter-value">
                  <span data-missing={option.key === '' || undefined}>
                    {valueLabel(option.key)}
                  </span>
                  <small>{formatNumber(option.count)}</small>
                </span>
              </ListBoxItem>
            )}
          </ListBox>
        ) : (
          <div className="altertable-choice-picker-empty">
            No matching values
          </div>
        )}
      </GradientScroll>
    </>
  );
}

type DayRange = { from?: string; to?: string };

type DayRangeCalendarProps = {
  label: string;
  /** The earliest and latest days in the column bound the calendar. */
  firstDay?: string;
  lastDay?: string;
  value: DayRange;
  onChange: (value: { from: string; to: string }) => void;
};
/** Picks inclusive calendar days, applying each completed range. */
function DayRangeCalendar({
  label,
  firstDay,
  lastDay,
  value,
  onChange,
}: DayRangeCalendarProps) {
  const { timeZone } = useDateFormatting();
  const selection = useMemo(
    () =>
      value.from && value.to
        ? { start: parseDate(value.from), end: parseDate(value.to) }
        : null,
    [value.from, value.to]
  );
  const latest = useMemo(
    () => (lastDay ? parseDate(lastDay) : today(timeZone)),
    [lastDay, timeZone]
  );
  const earliest = useMemo(
    () => (firstDay ? parseDate(firstDay) : undefined),
    [firstDay]
  );
  return (
    <DateTimeRangeCalendar
      aria-label={`${label} range`}
      value={selection}
      currentDay={latest}
      minDay={earliest}
      onChange={range => {
        if (range)
          onChange({ from: range.start.toString(), to: range.end.toString() });
      }}
    />
  );
}

function valueLabel(key: string) {
  return key === '' ? EMPTY_VALUE_LABEL : key;
}

/** A short, plain-text description of an active filter. */
export function describeFilter(filter: TableColumnFilter, locale: string) {
  if (filter.kind === 'values') {
    const labels = filter.values.slice(0, 2).map(valueLabel);
    const rest = filter.values.length - labels.length;
    return rest > 0 ? `${labels.join(', ')} +${rest} more` : labels.join(', ');
  }
  if (filter.kind === 'range') {
    const min = formatNumber(filter.min, { locale });
    const max = formatNumber(filter.max, { locale });
    if (filter.min !== undefined && filter.min === filter.max) return min;
    if (filter.min !== undefined && filter.max !== undefined)
      return `${min}–${max}`;
    return filter.min !== undefined ? `≥ ${min}` : `≤ ${max}`;
  }
  const format = dateTimeFormat(locale, {
    dateStyle: 'medium',
    timeZone: 'UTC',
  });
  function day(value: string) {
    return new Date(`${value}T00:00:00Z`);
  }
  if (filter.from && filter.to)
    return format.formatRange(day(filter.from), day(filter.to));
  if (filter.from) return `From ${format.format(day(filter.from))}`;
  // An inactive filter has no description.
  return filter.to ? `Until ${format.format(day(filter.to))}` : '';
}
