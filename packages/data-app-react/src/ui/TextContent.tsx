import { type ComponentProps } from 'react';

import { classNames } from './classNames.ts';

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
