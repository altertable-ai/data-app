import {
  areaPath,
  linePath,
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
