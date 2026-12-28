import { classNames } from '@altertable/data-app-visualization/internal';
import { type CSSProperties, type ReactNode, type ComponentProps } from 'react';

export type GridProps = {
  children: ReactNode;
  /** Maximum columns, reached on wide screens; cards wrap sooner when the container
   * cannot fit their minimum width. Match the peers in a row, such as one column per KPI. */
  columns?: 1 | 2 | 3 | 4 | 5 | 6;
  minItemWidth?: 'compact' | 'regular' | 'wide';
  /** Separate the widgets. Without it, a grid of only widgets joins them into one panel. */
  gap?: 'sm' | 'md' | 'lg';
  /** `start` keeps each widget at its content height, and apart, instead of filling its row. */
  align?: 'stretch' | 'start';
} & Omit<ComponentProps<'div'>, 'children'>;

/** Responsive layout for peer widgets, joined into one panel. Nest grids to join rows with
 * different columns, and use `<Stack>` to keep groups apart. */
export function Grid({
  children,
  columns = 1,
  minItemWidth = 'regular',
  gap,
  align = 'stretch',
  className,
  style,
  ...props
}: GridProps) {
  return (
    <div
      {...props}
      className={classNames('altertable-grid', className)}
      style={{ ...style, '--atbl-grid-max-columns': columns } as CSSProperties}
      data-columns={columns}
      data-min-item-width={minItemWidth}
      data-gap={gap}
      data-align={align}
    >
      {children}
    </div>
  );
}
