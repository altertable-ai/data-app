import { classNames } from '@altertable/data-app-visualization/internal';
import { type ComponentProps } from 'react';

export type FilterBarProps = ComponentProps<'div'>;
export function FilterBar({
  className,
  role = 'group',
  'aria-label': label = 'Filters',
  ...props
}: FilterBarProps) {
  return (
    <div
      {...props}
      role={role}
      aria-label={label}
      className={classNames('altertable-filter-bar', className)}
    />
  );
}
