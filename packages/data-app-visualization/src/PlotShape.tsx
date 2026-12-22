import type { ChartMark } from './chart-model.ts';

// A gentle rise, in a 100 by 100 box, for lines and areas.
const placeholderCurve =
  'M0 55C2 54.2 8 52 12 50C16 48 20 42.8 24 43C28 43.2 32 48.7 36 51C40 53.3 44 58.8 48 57C52 55.2 56 44.2 60 40C64 35.8 68 33.8 72 32C76 30.2 80 29.5 84 29C88 28.5 93.3 28.3 96 29C98.7 29.7 99.3 32.3 100 33';

// Heights that read as a chart without suggesting a trend.
const placeholderBars = [46, 62, 54, 72, 58, 80, 66, 52, 70, 60, 76, 64];

type PlotShapeProps = { mark: ChartMark; horizontal?: boolean };

/** A plot's gridlines and marks, without values. */
export function PlotShape({ mark, horizontal = false }: PlotShapeProps) {
  return (
    <div
      className="altertable-chart-placeholder"
      data-mark={mark}
      data-horizontal={horizontal || undefined}
    >
      {mark === 'bar' ? (
        (horizontal ? placeholderBars.slice(0, 6) : placeholderBars).map(
          (height, index) => (
            <span
              key={index}
              className="altertable-placeholder-shape"
              style={{ [horizontal ? 'width' : 'height']: `${height}%` }}
            />
          )
        )
      ) : (
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <path
            className="altertable-placeholder-shape"
            d={
              mark === 'area' ? `${placeholderCurve}V100H0Z` : placeholderCurve
            }
          />
        </svg>
      )}
    </div>
  );
}
