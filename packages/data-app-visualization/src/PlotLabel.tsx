import { type CSSProperties, type ReactNode } from 'react';

import { classNames } from './classNames.ts';

export type PlotLabelProps = {
  x: number;
  y: number;
  children: ReactNode;
  /** Which end of the text sits at `x`. Defaults to `middle`. */
  anchor?: 'start' | 'middle' | 'end';
  /** Where the text sits from `y`: `above` ends a small gap over it, `below`
   * starts a small gap under it, `center` straddles it. Defaults to `center`. */
  placement?: 'above' | 'below' | 'center';
  /** `value` reads a number on the plot; `note` names a line or a region, in
   * the axis size. Defaults to `value`. */
  variant?: 'value' | 'note';
  /** `series` takes the element's `color`, as a series it labels. Defaults to
   * `text` for values and `muted` for notes. */
  tone?: 'text' | 'muted' | 'series';
  /** Draws the text inside a mark instead of over the plot: pass the mark's
   * fill, the same CSS color, and the text takes the light or dark ink that
   * reads on it, in every theme and palette. */
  inside?: string;
  className?: string;
};

const baseline = {
  above: 'auto',
  below: 'hanging',
  center: 'central',
} as const;

/** Keeps text off the mark it labels, clear of the mark's edge and the halo. */
const gap = { above: -6, below: 6, center: 0 } as const;

/** Text drawn over marks, such as a value or a reference line's name. A halo of
 * the surface keeps it readable over lines, bars, and fills in every theme, so
 * every chart labels its plot the same way. */
export function PlotLabel({
  x,
  y,
  children,
  anchor = 'middle',
  placement = 'center',
  variant = 'value',
  tone = variant === 'note' ? 'muted' : 'text',
  inside,
  className,
}: PlotLabelProps) {
  return (
    <text
      className={classNames('altertable-plot-label', className)}
      data-variant={variant}
      data-tone={tone}
      data-inside={inside === undefined ? undefined : ''}
      style={
        inside === undefined
          ? undefined
          : ({ '--atbl-internal-plot-label-ground': inside } as CSSProperties)
      }
      x={x}
      y={y + gap[placement]}
      textAnchor={anchor}
      dominantBaseline={baseline[placement]}
    >
      {children}
    </text>
  );
}
