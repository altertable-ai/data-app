import { classNames } from '@altertable/data-app-visualization/internal';
import { type CSSProperties, type ReactNode, type ComponentProps } from 'react';

export type GridItemProps = {
  children: ReactNode;
  /** Maximum tracks occupied; shrinks to the tracks that fit when the grid container is narrow. */
  span?: 1 | 2 | 3 | 4 | 5 | 6;
} & Omit<ComponentProps<'div'>, 'children'>;

export function GridItem({
  children,
  span = 1,
  className,
  style,
  ...props
}: GridItemProps) {
  return (
    <div
      {...props}
      className={classNames('altertable-grid-item', className)}
      style={{ ...style, '--atbl-grid-span': span } as CSSProperties}
      data-span={span}
    >
      {children}
    </div>
  );
}
