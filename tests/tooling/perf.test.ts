import { expect, test } from 'vitest';

import { formatSummary, median, summarize } from '@/scripts/perf.lib';

test('summaries report the median and range of each metric', () => {
  expect(median([3, 1, 2])).toBe(2);
  expect(median([4, 1, 3, 2])).toBe(2.5);
  expect(
    summarize([
      { loadWall: 120, elements: 900 },
      { loadWall: 100, elements: 900 },
      { loadWall: 140, elements: 900 },
    ])
  ).toEqual({
    loadWall: { median: 120, min: 100, max: 140 },
    elements: { median: 900, min: 900, max: 900 },
  });
});

test('a baseline adds the before median and the change', () => {
  const after = summarize([{ loadWall: 50, elements: 1000 }]);
  const before = summarize([{ loadWall: 200, elements: 1000 }]);
  expect(formatSummary(after, before)).toBe(
    [
      '| Metric | Before (median) | After: median (range) | Change |',
      '| --- | ---: | ---: | ---: |',
      '| Load: until every chart shows | 200 ms | 50 ms (50 ms–50 ms) | -75% |',
      '| Elements on the page | 1,000 | 1,000 (1,000–1,000) | 0% |',
    ].join('\n')
  );
});
