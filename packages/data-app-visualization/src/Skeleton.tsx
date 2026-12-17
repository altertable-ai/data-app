import { classNames } from '@altertable/data-app-visualization/internal';
import { type ComponentProps } from 'react';

export type SkeletonProps = Omit<
  ComponentProps<'span'>,
  'children' | 'aria-hidden'
> & {
  /** Align a text-sized placeholder with surrounding prose. */
  inline?: boolean;
};

/** Decorative loading placeholder that fades in only when loading takes a moment.
 * Put the accessible status on its container. */
export function Skeleton({ inline, className, ...props }: SkeletonProps) {
  return (
    <span
      {...props}
      aria-hidden="true"
      data-inline={inline || undefined}
      className={classNames('altertable-skeleton', className)}
    />
  );
}
