import { classNames } from '@altertable/data-app-visualization/internal';
import { type ComponentProps } from 'react';

export type TextContentProps = ComponentProps<'div'>;

/** Prose typography for page introductions, widget bodies, and inspection content. */
export function TextContent({ className, ...props }: TextContentProps) {
  return (
    <div
      data-atbl-internal-prose
      {...props}
      className={classNames('altertable-text-content', className)}
    />
  );
}
