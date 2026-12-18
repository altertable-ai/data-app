import { formatMetric, formatPercent } from '@altertable/data-app/format';
import { expect, test } from 'vitest';

test('a signed percent marks gains and losses but not zero', () => {
  expect(formatPercent(0.024, { signed: true })).toBe('+2.4%');
  expect(formatPercent(-0.024, { signed: true })).toBe('-2.4%');
  expect(formatPercent(0, { signed: true })).toBe('0%');
  expect(formatPercent(0.00001, { signed: true })).toBe('<+0.01%');
  expect(formatMetric(0.1, { kind: 'ratio', signed: true })).toBe('+10%');
  expect(formatPercent(0.024)).toBe('2.4%');
});

test('currency formats write large amounts short or round to whole units', () => {
  const usd = { kind: 'currency', currency: 'USD' } as const;
  expect(formatMetric(1250, usd)).toBe('$1,250.00');
  expect(formatMetric(1250, { ...usd, compact: true })).toBe('$1.3K');
  expect(formatMetric(1234.5, { ...usd, maximumFractionDigits: 0 })).toBe(
    '$1,235'
  );
});
