import { type ReactNode } from 'react';

import { classNames } from './classNames.ts';

/** Every visualization's loading and empty states. */
export type DataStateProps = {
  /** Draws the visualization's shape, pulsing, at its final size until data
   * arrives, so nothing moves when it does. */
  loading?: boolean;
  /** What to say when there is no data, such as why and what to try instead.
   * Defaults to "No data". */
  empty?: ReactNode;
};

export type PlaceholderProps = {
  /** Pulses the shape and reads as loading, instead of showing `empty`. */
  loading: boolean;
  empty?: ReactNode;
  /** The visualization's shape, drawn faint with `altertable-placeholder-shape` parts. */
  shape: ReactNode;
  className?: string;
};

/** Stands in for a visualization that is loading or has nothing to show: its own
 * shape, faint, at its final size, so nothing moves when the data arrives. */
export function Placeholder({
  loading,
  empty,
  shape,
  className,
}: PlaceholderProps) {
  return (
    <div
      className={classNames('altertable-placeholder', className)}
      data-loading={loading || undefined}
    >
      <div className="altertable-placeholder-ghost" aria-hidden="true">
        {shape}
      </div>
      {loading ? (
        <output className="altertable-sr-only">Loading</output>
      ) : (
        <div className="altertable-placeholder-message">
          {empty ?? <p>No data</p>}
        </div>
      )}
    </div>
  );
}
