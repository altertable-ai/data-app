import { classNames } from '@altertable/data-app-visualization/internal';
import { type ComponentProps } from 'react';

export type ShimmerTextProps = Omit<ComponentProps<'span'>, 'children'> & {
  children: string;
};

/** Animated text for custom activity labels. Wrap in `<output>` to announce updates.
 * Respects reduced motion. */
export function ShimmerText({
  children,
  className,
  ...props
}: ShimmerTextProps) {
  return (
    <span
      {...props}
      className={classNames('altertable-shimmer-text', className)}
    >
      <span className="altertable-shimmer-text-base">{children}</span>
      <span className="altertable-shimmer-text-sweep" aria-hidden="true">
        <span data-text={children} />
      </span>
    </span>
  );
}
