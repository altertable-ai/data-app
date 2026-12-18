import { queryDateTimeRangeParams } from '@altertable/data-app/contract';

import { breakdown, grain, groupName, periodFilter } from '#app/filters.ts';
import { dataApp } from '#config';

const policy = { maxQueryRows: 500, maxDurationMs: 15000 };
export const operations = dataApp.defineOperations({
  sampleTotals: dataApp.defineOperation({
    filters: { period: periodFilter, groupName },
    policy,
    async run({ query }, { period, groupName }) {
      const bounds = queryDateTimeRangeParams(periodFilter, period, 'period');
      const [current, previous] = await Promise.all([
        query('sampleTotals', { ...bounds.current, groupName }),
        bounds.comparison
          ? query('sampleTotals', { ...bounds.comparison, groupName })
          : null,
      ]);
      const [total] = current.rows;
      const [baseline] = previous?.rows ?? [];
      return {
        observations: total?.observations ?? 0,
        currentCount: total?.sample_count ?? 0,
        // A previous period without observations has no measurement, not zero.
        previousCount: baseline?.observations ? baseline.sample_count : null,
      };
    },
  }),
  samplesOverTime: dataApp.defineOperation({
    filters: { period: periodFilter, groupName, grain },
    policy,
    async run({ query }, { period, groupName, grain }) {
      const bounds = queryDateTimeRangeParams(periodFilter, period, 'period');
      const [current, previous] = await Promise.all([
        query('samplesOverTime', { ...bounds.current, groupName, grain }),
        bounds.comparison
          ? query('samplesOverTime', {
              ...bounds.comparison,
              groupName,
              grain,
            })
          : null,
      ]);
      // Line each bucket up with the one as far into the previous period, so
      // a missing bucket reads as missing instead of shifting the rest.
      const previousCounts = new Map(
        previous?.rows.map(row => [row.offset_days, row.sample_count])
      );
      return current.rows.map(row => ({
        periodStart: row.period_start,
        sampleCount: row.sample_count,
        previousCount: previousCounts.get(row.offset_days) ?? null,
      }));
    },
  }),
  samplesByMember: dataApp.defineOperation({
    filters: { period: periodFilter, groupName, breakdown },
    policy,
    async run({ query }, { period, groupName, breakdown }) {
      const bounds = queryDateTimeRangeParams(periodFilter, period, 'period');
      const [current, previous] = await Promise.all([
        query('samplesByMember', { ...bounds.current, groupName, breakdown }),
        bounds.comparison
          ? query('samplesByMember', {
              ...bounds.comparison,
              groupName,
              breakdown,
            })
          : null,
      ]);
      const currentCounts = new Map(
        current.rows.map(row => [row.member, row.sample_count])
      );
      const previousCounts = new Map(
        previous?.rows.map(row => [row.member, row.sample_count])
      );
      const members = new Set([
        ...currentCounts.keys(),
        ...previousCounts.keys(),
      ]);
      return [...members]
        .map(member => {
          const currentCount = currentCounts.get(member) ?? null;
          const previousCount = previousCounts.get(member) ?? null;
          const change =
            currentCount !== null && previousCount !== null
              ? currentCount - previousCount
              : null;
          return {
            member,
            currentCount,
            previousCount,
            change,
            changeRate:
              change !== null && previousCount !== null && previousCount > 0
                ? change / previousCount
                : null,
          };
        })
        .sort((a, b) => Math.abs(b.change ?? 0) - Math.abs(a.change ?? 0));
    },
  }),
  sampleRows: dataApp.defineOperation({
    filters: { period: periodFilter, groupName },
    policy,
    async run({ query }, { period, groupName }) {
      const bounds = queryDateTimeRangeParams(periodFilter, period, 'period');
      const result = await query('sampleRows', {
        ...bounds.current,
        groupName,
      });
      return result.rows.map(row => ({
        sampleDate: row.sample_date,
        groupName: row.group_name,
        segmentName: row.segment_name,
        sampleCount: row.sample_count,
      }));
    },
  }),
});
