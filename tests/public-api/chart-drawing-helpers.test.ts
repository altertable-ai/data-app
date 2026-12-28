import {
  areaPath,
  chartColor,
  divergingColors,
  textColorOn,
  linePath,
  scaleLinear,
  spreadLabels,
} from '@altertable/data-app-react/ui';
import { expect, test } from 'vitest';

test('a line path breaks at missing values, and its area closes on the baseline', () => {
  const points = [
    [0, 10],
    [10, 20],
    [20, NaN],
    [30, 5],
    [40, 15],
  ] as const;
  expect(linePath(points)).toBe('M0,10L10,20M30,5L40,15');
  expect(areaPath(points, 50)).toBe(
    'M0,10L10,20L10,50L0,50ZM30,5L40,15L40,50L30,50Z'
  );
  expect(linePath([])).toBe('');
});

test('a line curves at most a pixel past its points, and an area never crosses its baseline', () => {
  const values = [100, 100, 100, 4, 2, 60, 63, 20, 18, 100, 0, 0, 90, 60, 30];
  const points = values.map((y, index) => [index * 20, y] as const);
  function strays(path: string) {
    const [start, ...curves] = path.split('Z')[0]!.split(/[CL]/);
    let from = start!.slice(1).split(',').map(Number)[1]!;
    return curves.slice(0, points.length - 1).map(curve => {
      const [, a, , b, , to] = curve.split(/[ ,]/).map(Number) as number[];
      const samples = Array.from({ length: 101 }, (_, step) => {
        const t = step / 100;
        const u = 1 - t;
        return (
          u ** 3 * from + 3 * u * u * t * a! + 3 * u * t * t * b! + t ** 3 * to!
        );
      });
      const [low, high] = [Math.min(from, to!), Math.max(from, to!)];
      from = to!;
      return {
        past: Math.max(low - Math.min(...samples), Math.max(...samples) - high),
        lowest: Math.max(...samples),
      };
    });
  }
  const line = strays(linePath(points));
  expect(line).toHaveLength(points.length - 1);
  // A rounded peak sits between its two samples, by a pixel at most.
  expect(Math.max(...line.map(curve => curve.past))).toBeGreaterThan(0.3);
  for (const curve of line) expect(curve.past).toBeLessThanOrEqual(1);
  for (const curve of strays(areaPath(points, 100)))
    expect(curve.lowest).toBeLessThanOrEqual(100 + 1e-9);
});

test('a band fills between two lines, and breaks where either is missing', () => {
  const high = [
    [0, 10],
    [10, 20],
    [20, 15],
    [30, 5],
  ] as const;
  const low = [
    [0, 30],
    [10, 40],
    [20, NaN],
    [30, 25],
  ] as const;
  expect(areaPath(high, low)).toBe('M0,10L10,20L10,40L0,30ZM29,5h2L31,25h-2Z');
});

test('spread labels keep their order, a gap apart, inside the range', () => {
  const rows = [
    { name: 'a', y: 50 },
    { name: 'b', y: 52 },
    { name: 'c', y: 49 },
    { name: 'd', y: 98 },
  ];
  const at = spreadLabels(rows, row => row.y, { gap: 10, within: [0, 100] });
  const placed = rows.map(at).toSorted((a, b) => a - b);
  for (const [index, y] of placed.entries())
    if (index > 0)
      expect(y - (placed[index - 1] ?? 0)).toBeGreaterThanOrEqual(10);
  expect(at(rows[2]!)).toBeLessThan(at(rows[0]!));
  expect(at(rows[0]!)).toBeLessThan(at(rows[1]!));
  expect(Math.max(...rows.map(at))).toBeLessThanOrEqual(100);
  expect(at(rows[3]!)).toBe(98);
});

test('a centered linear scale stays centered, with a zero tick that is not negative', () => {
  const x = scaleLinear({ domain: [-0.62, 0.62], range: [0, 100] });
  expect(x.domain).toEqual([-0.8, 0.8]);
  expect(x(0)).toBe(50);
  expect(Object.is(x.ticks[4], 0)).toBe(true);
});

test('diverging colors run from the low side through a neutral middle to the high side', () => {
  const colors = divergingColors(5);
  expect(colors).toHaveLength(5);
  expect(colors[2]).toBe(chartColor('other'));
  expect(colors[0]).toContain('var(--atbl-chart-4) 100%');
  expect(colors[1]).toContain('var(--atbl-chart-4)');
  expect(colors[4]).toContain('var(--atbl-chart-1) 100%');
  expect(divergingColors(4)).not.toContain(chartColor('other'));
});

test('text on a fill takes its color from that fill', () => {
  expect(textColorOn('var(--atbl-chart-3)')).toMatch(
    /^oklch\(from var\(--atbl-chart-3\) /
  );
});

test('values that differ only by rounding share a flat scale', () => {
  for (const domain of [
    [3.3, 3.3000000000000003],
    [0.3, 0.1 + 0.2],
    [2 ** 60, 2 ** 60 + 256],
  ] as const) {
    const scale = scaleLinear({ domain, range: [0, 100] });
    expect(scale.ticks.length).toBeLessThan(20);
    // Near the middle, as equal values are.
    expect(Math.abs(scale(domain[0]) - 50)).toBeLessThan(10);
  }
});
