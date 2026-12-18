import { use, type CSSProperties, type ReactNode } from 'react';

import { ChartFrameContext } from './chart-frame-context.ts';
import { classNames } from './classNames.ts';
import { nodeText } from './node-text.ts';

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
  const frame = use(ChartFrameContext);
  const full = nodeText(children);
  // Text wider than the whole plot cannot move in: it ends in an ellipsis,
  // and its tooltip keeps the full text.
  const text =
    frame && typeof children === 'string'
      ? fitted(full, frame.width, text => measured(frame, text, variant))
      : full;
  const shortened = text !== full;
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
      x={
        frame ? insidePlot(x, anchor, frame, measured(frame, text, variant)) : x
      }
      y={y + gap[placement]}
      textAnchor={anchor}
      dominantBaseline={baseline[placement]}
    >
      {shortened ? (
        <>
          <title>{full}</title>
          {text}
        </>
      ) : (
        children
      )}
    </text>
  );
}

/** The longest start of `text` that fits `width` with an ellipsis, or all of
 * it when it fits. */
function fitted(
  text: string,
  width: number,
  measure: (text: string) => number
) {
  if (measure(text) <= width) return text;
  let low = 0;
  let high = text.length;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (measure(`${text.slice(0, middle).trimEnd()}…`) <= width) low = middle;
    else high = middle - 1;
  }
  return `${text.slice(0, low).trimEnd()}…`;
}

/** A label's width as drawn: the frame measures at the axis size, so a value's
 * larger, bolder text runs wider, a note's a little wider, and the halo adds
 * a stroke on each side. */
function measured(
  frame: { measure: (text: string) => number },
  text: string,
  variant: 'value' | 'note'
) {
  return frame.measure(text) * (variant === 'value' ? 1.2 : 1.05) + 6;
}

/** Moves a label in from an edge it would cross, so a narrow plot never cuts
 * it off. */
function insidePlot(
  x: number,
  anchor: 'start' | 'middle' | 'end',
  frame: { width: number },
  width: number
) {
  const start =
    anchor === 'start' ? x : anchor === 'end' ? x - width : x - width / 2;
  return x + Math.max(0, -start) - Math.max(0, start + width - frame.width);
}
