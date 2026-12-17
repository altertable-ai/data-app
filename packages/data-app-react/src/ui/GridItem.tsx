import { classNames } from '@altertable/data-app-visualization/internal';
import { type ReactNode, type ComponentProps } from 'react';

export type GridItemProps = {
  children: ReactNode;
  /** Maximum tracks occupied; collapses to one when the grid container is narrow. */
  span?: 1 | 2;
} & Omit<ComponentProps<'div'>, 'children'>;

export function GridItem({
  children,
  span = 1,
  className,
  ...props
}: GridItemProps) {
  return (
    <div
      {...props}
      className={classNames('altertable-grid-item', className)}
      data-span={span}
    >
      {children}
    </div>
  );
}
