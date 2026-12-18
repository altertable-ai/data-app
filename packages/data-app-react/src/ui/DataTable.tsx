import { classNames } from '@altertable/data-app-visualization/internal';
import { formatDateTime, parseDateTime } from '@altertable/data-app/format';
import { numberFormat } from '@altertable/data-app/internal';
import { type ReactNode, type ComponentProps } from 'react';

import { useDateFormatting } from '../date-formatting.ts';
import { DateTimeTooltip } from './DateTimeTooltip.tsx';
import { EmptyState } from './EmptyState.tsx';
import { type EmptyContent } from './presentation.ts';
import { SearchField, type SearchFieldProps } from './SearchField.tsx';

export type DataTableSearch = Pick<
  SearchFieldProps,
  'label' | 'placeholder' | 'value' | 'onChange' | 'resetValue' | 'inputProps'
> & {
  /** Number of available records before filtering or a display limit. */
  itemCount: number;
};
export type DataTableProps = ComponentProps<'table'> & {
  searchable?: DataTableSearch;
};

/** Scrollable native table. Mark quantitative th/td cells with data-type="number";
 * the runtime aligns them to the end and uses tabular digits. */
export function DataTable({
  className,
  ref,
  searchable,
  ...props
}: DataTableProps) {
  return (
    <>
      {searchable && <DataTableSearchField searchable={searchable} />}
      <div className="altertable-data-table-scroll">
        <table
          {...props}
          ref={ref}
          className={classNames('altertable-data-table', className)}
        />
      </div>
    </>
  );
}

type DataTableSearchFieldProps = {
  searchable: DataTableSearch;
  /** Read out as the matches change, such as "12 of 340 rows". */
  status?: ReactNode;
  busy?: boolean;
};
/** Search appears once there are enough records to need it, and stays while it filters. */
export function DataTableSearchField({
  searchable,
  status,
  busy,
}: DataTableSearchFieldProps) {
  if (
    searchable.itemCount <= 5 &&
    searchable.value === (searchable.resetValue ?? '')
  )
    return null;
  return (
    <SearchField
      label={searchable.label}
      placeholder={searchable.placeholder}
      value={searchable.value}
      onChange={searchable.onChange}
      resetValue={searchable.resetValue}
      inputProps={searchable.inputProps}
      status={status}
      busy={busy}
      size="compact"
      className="altertable-data-table-search"
    />
  );
}

export type DataTableShareProps = { value: number };

/** Accepts a fraction of the stated whole, using `formatPercent` semantics. */
export function DataTableShare({ value }: DataTableShareProps) {
  const ratio = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
  const label = numberFormat('en-US', {
    style: 'percent',
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(ratio);

  return <span className="altertable-data-table-share">{label}</span>;
}

export type DataTableEmptyRowProps = EmptyContent & {
  colSpan: number;
};

export function DataTableEmptyRow({
  colSpan,
  title,
  description,
  action,
}: DataTableEmptyRowProps) {
  return (
    <tr className="altertable-data-table-empty-row">
      <td colSpan={colSpan}>
        <EmptyState
          title={title}
          description={description}
          action={action}
          variant="table"
        />
      </td>
    </tr>
  );
}

export type DataTableTimestampProps = {
  value: string | Date | number;
  children?: ReactNode;
  timeZone?: string;
  locale?: string;
  precision?: 'minute' | 'second';
};

export function DataTableTimestamp({
  value,
  children,
  timeZone,
  locale,
  precision,
}: DataTableTimestampProps) {
  const defaults = useDateFormatting({ timeZone, locale });
  const date = parseDateTime(value);
  if (!date) return <>{children ?? '—'}</>;
  const timestamp = date.toISOString();

  return (
    <DateTimeTooltip
      date={date}
      {...defaults}
      triggerProps={{
        className: 'altertable-data-table-timestamp',
      }}
    >
      <time dateTime={timestamp}>
        {children ?? formatDateTime(date, { ...defaults, precision })}
      </time>
    </DateTimeTooltip>
  );
}
