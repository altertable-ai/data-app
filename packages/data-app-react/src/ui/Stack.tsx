import { classNames } from '@altertable/data-app-visualization/internal';
import { type ReactNode, type ComponentProps } from 'react';

export type StackProps = {
  children: ReactNode;
  gap?: 'sm' | 'md' | 'lg';
} & Omit<ComponentProps<'div'>, 'children'>;

/** Vertical layout for peer sections or request boundaries, with the page's section gap. */
export function Stack({
  children,
  gap = 'lg',
  className,
  ...props
}: StackProps) {
  return (
    <div
      {...props}
      className={classNames('altertable-stack', className)}
      data-gap={gap}
    >
      {children}
    </div>
  );
}
