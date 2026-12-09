import { type ComponentProps } from 'react';

import { classNames } from './classNames.ts';

/** Shared surface for floating hints and chart value inspection. */
export function TooltipSurface({
  className,
  ...props
}: ComponentProps<'span'>) {
  return (
    <span
      {...props}
      className={classNames('altertable-tooltip-content', className)}
    />
  );
}
