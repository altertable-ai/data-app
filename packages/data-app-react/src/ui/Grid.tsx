import { classNames } from '@altertable/data-app-visualization/internal';
import { type CSSProperties, type ReactNode, type ComponentProps } from 'react';

export type GridProps = {
  children: ReactNode;
  /** Maximum columns, reached on wide screens; cards wrap sooner when the container
   * cannot fit their minimum width. Match the peers in a row, such as one column per KPI. */
  columns?: 1 | 2 | 3 | 4 | 5 | 6;
  minItemWidth?: 'compact' | 'regular' | 'wide';
  gap?: 'sm' | 'md' | 'lg';
  /** `stretch` gives widgets in each row the same height. */
  align?: 'stretch' | 'start';
} & Omit<ComponentProps<'div'>, 'children'>;

/** Responsive layout for peer cards and panels. Cards keep their content height by default. */
export function Grid({
  children,
  columns = 1,
  minItemWidth = 'regular',
  gap = 'lg',
  align = 'start',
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
