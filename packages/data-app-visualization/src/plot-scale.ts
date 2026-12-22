import { valueTicks } from './chart-model.ts';

/** How values spread along a continuous axis. */
export const scaleTypes = [
  'linear',
  'log',
  'pow',
  'sqrt',
  'symlog',
  'time',
] as const;
export type ScaleType = (typeof scaleTypes)[number];
export type ScaleShape = {
  scale: ScaleType;
  exponent?: number | undefined;
  base?: number | undefined;
  constant?: number | undefined;
};

/** The function that makes a scale's steps even. */
function evenly({ scale, exponent = 1, constant = 1 }: ScaleShape) {
  switch (scale) {
    case 'log':
      return (value: number) => Math.sign(value) * Math.log(Math.abs(value));
    case 'symlog':
      return (value: number) =>
        Math.sign(value) * Math.log1p(Math.abs(value / constant));
    case 'sqrt':
    case 'pow': {
      const power = scale === 'sqrt' ? 0.5 : exponent;
      return (value: number) => Math.sign(value) * Math.abs(value) ** power;
    }
    default:
      return (value: number) => value;
  }
}

/** Where a value sits in a domain, from 0 at its first end to 1 at its last. */
export function shareIn(
  shape: ScaleShape,
  [first, last]: readonly [number, number]
) {
  const even = evenly(shape);
  const [start, end] = [even(first), even(last)];
  return (value: number) =>
    end === start ? 0.5 : (even(value) - start) / (end - start);
}

/** Round values across a domain, and the domain they round out to. */
export function scaleTicks(
  shape: ScaleShape,
  [min, max]: readonly [number, number],
  { nice = true, count = 5 }: { nice?: boolean; count?: number } = {}
): { domain: readonly [number, number]; ticks: readonly number[] } {
  if (shape.scale === 'log' && min > 0) {
    const { base = 10 } = shape;
    const low = Math.floor(Math.log(min) / Math.log(base) + 1e-9);
    const high = Math.ceil(Math.log(max) / Math.log(base) - 1e-9);
    const domain = nice
      ? ([base ** low, base ** Math.max(high, low + 1)] as const)
      : ([min, max] as const);
    const powers = Array.from(
      { length: Math.max(high, low + 1) - low + 1 },
      (_, index) => base ** (low + index)
    );
    // A few powers leave room for the steps between them.
    const steps =
      base === 10 && powers.length <= 3
        ? powers.flatMap(power => [power, power * 2, power * 5])
        : powers.filter(
            (_, index) => index % Math.ceil(powers.length / 8) === 0
          );
    return {
      domain,
      ticks: steps
        .map(value => Number(value.toPrecision(12)))
        .filter(value => value >= domain[0] && value <= domain[1]),
    };
  }
  const { domain, ticks } = valueTicks(min, max, count);
  return nice
    ? { domain, ticks }
    : {
        domain: [min, max],
        ticks: ticks.filter(tick => tick >= min && tick <= max),
      };
}
