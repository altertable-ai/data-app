import { classNames } from '@altertable/data-app-visualization/internal';
import { type ReactNode, type ComponentProps } from 'react';

export type ControlBarProps = {
  children: ReactNode;
} & Omit<ComponentProps<'div'>, 'children'>;

/** User-controlled inputs below the page header. */
export function ControlBar({
  children,
  className,
  role = 'group',
  'aria-label': ariaLabel = 'View controls',
  ...props
}: ControlBarProps) {
  return (
    <div
      {...props}
      className={classNames('altertable-control-bar', className)}
      role={role}
      aria-label={ariaLabel}
    >
      {children}
    </div>
  );
}
