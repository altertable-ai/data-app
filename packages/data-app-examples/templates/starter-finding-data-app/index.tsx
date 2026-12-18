import { defineDataApp } from '@altertable/data-app';
import {
  createDataContext,
  createDataHooks,
  mountDataApp,
  DataApp,
  DataSection,
  Button,
  Grid,
  GridItem,
  Notice,
  Stack,
  TableWidget,
  VisualizationWidget,
  MetricWidget,
} from '@altertable/data-app-react';
import {
  Tabs,
  TabList,
  Tab,
  TabPanels,
  TabPanel,
  useViewTab,
  Chart,
  useAppFilters,
} from '@altertable/data-app-react/ui';
import {
  choiceFilter,
  dateTimeRangeFilter,
  displayChoice,
  queryDateTimeRangeParams,
} from '@altertable/data-app/contract';
import { formatDateRange, formatNumber } from '@altertable/data-app/format';
export const dataApp = defineDataApp({
  // Replace the demo title, description, and scope labels with the app's identity.
  title: 'Sample finding',
  description:
    'Explore sample volume over time and across groups and segments.',
  scope: { organization: 'demo', environment: 'sample' },
  // starter_demo.daily_samples contains seeded fictional observations.
  // Replace these queries with verified sources before publishing.
  queries: {
    sampleTotals: {
      projections: {
        observations: { type: 'number' },
        sample_count: { type: 'number' },
      },
      // How old a cached result may be: match how often the source data loads.
      maxAge: '1h',
      statement: `
SELECT COUNT(*) AS observations, COALESCE(SUM(sample_count), 0) AS sample_count
FROM starter_demo.daily_samples
WHERE sample_date >= CAST($period_from AS TIMESTAMP) AND sample_date < CAST($period_to AS TIMESTAMP)
  AND ($groupName = 'all' OR group_name = $groupName)`,
      params: {
        groupName: { type: 'string', defaultValue: 'Alpha' },
        period_from: { type: 'string' },
        period_to: { type: 'string' },
      },
    },
    samplesOverTime: {
      projections: {
        period_start: { type: 'string' },
        offset_days: { type: 'number' },
        sample_count: { type: 'number' },
      },
      maxAge: '1h',
      statement: `
SELECT strftime(date_trunc($grain, sample_date), '%Y-%m-%d') AS period_start,
  date_diff('day', CAST(CAST($period_from AS TIMESTAMP) AS DATE), CAST(date_trunc($grain, sample_date) AS DATE)) AS offset_days,
  SUM(sample_count) AS sample_count
FROM starter_demo.daily_samples
WHERE sample_date >= CAST($period_from AS TIMESTAMP) AND sample_date < CAST($period_to AS TIMESTAMP)
  AND ($groupName = 'all' OR group_name = $groupName)
GROUP BY ALL ORDER BY period_start LIMIT 200`,
      params: {
        groupName: { type: 'string', defaultValue: 'Alpha' },
        period_from: { type: 'string' },
        period_to: { type: 'string' },
        grain: { type: 'string', defaultValue: 'day' },
      },
    },
    samplesByMember: {
      projections: {
        member: { type: 'string' },
        sample_count: { type: 'number' },
      },
      maxAge: '1h',
      statement: `
SELECT CASE WHEN $breakdown = 'group' THEN group_name ELSE segment_name END AS member,
  SUM(sample_count) AS sample_count
FROM starter_demo.daily_samples
WHERE sample_date >= CAST($period_from AS TIMESTAMP) AND sample_date < CAST($period_to AS TIMESTAMP)
  AND ($groupName = 'all' OR group_name = $groupName)
GROUP BY ALL ORDER BY sample_count DESC LIMIT 50`,
      params: {
        groupName: { type: 'string', defaultValue: 'Alpha' },
        period_from: { type: 'string' },
        period_to: { type: 'string' },
        breakdown: { type: 'string', defaultValue: 'segment' },
      },
    },
    sampleRows: {
      projections: {
        sample_date: { type: 'string' },
        group_name: { type: 'string' },
        segment_name: { type: 'string' },
        sample_count: { type: 'number' },
      },
      maxAge: '1h',
      statement: `
SELECT strftime(sample_date, '%Y-%m-%d') AS sample_date, group_name, segment_name,
  SUM(sample_count) AS sample_count
FROM starter_demo.daily_samples
WHERE sample_date >= CAST($period_from AS TIMESTAMP) AND sample_date < CAST($period_to AS TIMESTAMP)
  AND ($groupName = 'all' OR group_name = $groupName)
GROUP BY ALL ORDER BY sample_date, group_name, segment_name LIMIT 500`,
      params: {
        groupName: { type: 'string', defaultValue: 'Alpha' },
        period_from: { type: 'string' },
        period_to: { type: 'string' },
      },
    },
  },
});
// Replace this fictional finding period with the period supported by its evidence.
const findingPeriod = {
  from: new Date('2026-03-09T00:00:00Z'),
  to: new Date('2026-03-16T00:00:00Z'),
};
// The period ends at midnight, so its last day is the day before.
const findingPeriodLabel = formatDateRange({
  start: findingPeriod.from.toISOString().slice(0, 10),
  end: new Date(findingPeriod.to.getTime() - 1).toISOString().slice(0, 10),
});
const periodFilter = dateTimeRangeFilter({
  key: 'period',
  defaultValue: findingPeriod,
  comparison: 'on',
  // These bounds match the seeded demo history. Use the real source coverage.
  minDate: '2026-01-05',
  maxDate: '2026-03-29',
  maxRangeDays: 28,
  presets: [{ label: 'Finding period', range: findingPeriod }],
});
const groupName = choiceFilter({
  key: 'group',
  label: 'Group',
  defaultValue: 'Alpha',
  options: [
    { id: 'all', label: 'All groups' },
    { id: 'Alpha', label: 'Alpha' },
    { id: 'Beta', label: 'Beta' },
  ],
});
const grain = displayChoice({
  key: 'grain',
  label: 'Grain',
  defaultValue: 'day',
  options: [
    { id: 'day', label: 'Day' },
    { id: 'week', label: 'Week' },
  ],
  presentation: { control: 'widget' },
});
const breakdown = displayChoice({
  key: 'breakdown',
  label: 'Breakdown',
  defaultValue: 'segment',
  options: [
    { id: 'segment', label: 'Segment' },
    { id: 'group', label: 'Group' },
  ],
  presentation: { control: 'widget' },
});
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
const sampleDataContext = createDataContext(dataApp.queryNames)({
  description:
    'Fictional daily sample counts by group and segment. Comparisons use equal-length periods in UTC.',
  glossary: {
    sampleChange: {
      term: 'Sample change',
      definition:
        'Selected-period samples minus the previous equal-length period in the same scope. Missing observations remain unavailable; they are not measured zeroes.',
      queryNames: [dataApp.queryNames.samplesByMember],
    },
    sampleCount: {
      term: 'Sample count',
      definition:
        'Number of samples recorded for each day, group, and segment.',
      queryNames: Object.values(dataApp.queryNames),
    },
  },
});
const { defineView } = createDataHooks(operations.createDataClient());
const countFormat = { kind: 'count' } as const;
const emptyFallback = {
  title: 'No samples in this period',
  description: 'No observations are available for this period.',
};
const totalsView = defineView({
  dataContext: sampleDataContext,
  operation: 'sampleTotals',
  emptyFallback,
  isEmpty: total => total.observations === 0,
});
// The headline total, beside the previous period's when compared.
const totalSamples = totalsView.metric(
  {
    id: 'total-samples',
    glossaryId: 'sampleCount',
    label: 'Samples',
    format: { kind: 'count', compact: true },
  },
  total => ({ current: total.currentCount, previous: total.previousCount })
);
const trendView = defineView({
  dataContext: sampleDataContext,
  operation: 'samplesOverTime',
  emptyFallback,
});
const trend = trendView.dataset({
  name: 'Samples over time',
  rowKey: row => row.periodStart,
  columns: {
    periodStart: { label: 'Period start', format: { kind: 'date' } },
    sampleCount: { label: 'Selected period', format: countFormat },
    previousCount: { label: 'Previous period', format: countFormat },
  },
  evidence: { id: 'samples-over-time', glossaryIds: ['sampleCount'] },
});
const memberView = defineView({
  dataContext: sampleDataContext,
  operation: 'samplesByMember',
  emptyFallback,
});
const byMember = memberView.dataset({
  name: 'Member comparison',
  rowKey: row => row.member,
  columns: {
    member: { label: 'Member' },
    currentCount: {
      label: 'Selected period',
      format: countFormat,
    },
    previousCount: {
      label: 'Previous period',
      format: countFormat,
    },
    change: {
      label: 'Change',
      format: row => formatNumber(row.change, { signDisplay: 'exceptZero' }),
    },
    changeRate: {
      label: 'Change %',
      format: { kind: 'ratio', signed: true },
    },
  },
  evidence: {
    id: 'samples-by-member',
    glossaryIds: ['sampleCount', 'sampleChange'],
  },
});
const selectedMembers = memberView.dataset({
  name: 'Selected-period samples',
  rowKey: row => row.member,
  columns: {
    member: { label: 'Member' },
    currentCount: {
      label: 'Samples',
      format: countFormat,
    },
  },
  evidence: { id: 'selected-members', glossaryIds: ['sampleCount'] },
});
const rowsView = defineView({
  dataContext: sampleDataContext,
  operation: 'sampleRows',
  emptyFallback,
});
const sampleRows = rowsView.dataset({
  name: 'Daily samples',
  rowKey: row => `${row.sampleDate}:${row.groupName}:${row.segmentName}`,
  columns: {
    sampleDate: { label: 'Date', format: { kind: 'date' } },
    groupName: { label: 'Group' },
    segmentName: { label: 'Segment' },
    sampleCount: { format: countFormat },
  },
  evidence: { id: 'samples', glossaryIds: ['sampleCount'] },
});
const totalsContent = totalsView.content(result => (
  <MetricWidget metric={totalSamples} source={result} />
));
const trendContent = trendView.content(result => (
  <VisualizationWidget
    dataset={trend}
    source={result}
    title="Samples over time"
    breakdown={trendView.breakdown('grain')}
  >
    {rows => (
      <Chart
        ariaLabel="Samples over time"
        rows={rows}
        x="periodStart"
        valueFormat={countFormat}
        series={[
          {
            id: 'samples',
            label: 'Samples',
            mark: 'line',
            value: 'sampleCount',
            // A dashed line shows the previous period under this one.
            previous:
              !result.loading && result.input.period.comparison
                ? 'previousCount'
                : undefined,
          },
        ]}
      />
    )}
  </VisualizationWidget>
));
const memberContent = memberView.content(result => (
  <VisualizationWidget
    dataset={byMember}
    source={result}
    title={
      result.loading || result.input.period.comparison
        ? 'Where volume changed'
        : 'Samples by member'
    }
    breakdown={memberView.breakdown('breakdown')}
  >
    {rows => (
      <Chart
        ariaLabel="Samples by member"
        rows={rows}
        x="member"
        valueFormat={countFormat}
        series={[
          {
            id: 'samples',
            label: 'Selected period',
            mark: 'bar',
            value: 'currentCount',
            // Paired bars compare each member with the previous period.
            previous:
              !result.loading && result.input.period.comparison
                ? 'previousCount'
                : undefined,
          },
        ]}
      />
    )}
  </VisualizationWidget>
));
const memberTableContent = memberView.content(result => (
  <TableWidget
    dataset={
      result.loading || result.input.period.comparison
        ? byMember
        : selectedMembers
    }
    source={result}
    title={
      result.loading || result.input.period.comparison
        ? 'Change by member'
        : 'Samples by member'
    }
  />
));
const rowsContent = rowsView.content(result => (
  <TableWidget
    dataset={sampleRows}
    source={result}
    title="Daily samples in the selected period"
  />
));
// Show this notice when scope or display choices differ from the original finding.
// Back to finding restores both scope filters and display choices to their defaults.
function FindingScope() {
  const filters = useAppFilters({
    period: periodFilter,
    groupName,
    grain,
    breakdown,
  });
  const scopeChanged =
    !periodFilter.same(filters.values.period, periodFilter.defaultValue) ||
    !groupName.same(filters.values.groupName, groupName.defaultValue);
  const displayChanged =
    !grain.same(filters.values.grain, grain.defaultValue) ||
    !breakdown.same(filters.values.breakdown, breakdown.defaultValue);
  if (!scopeChanged && !displayChanged) return null;
  return (
    <Notice
      title={
        scopeChanged
          ? 'Exploring a different scope'
          : 'Viewing a different breakdown'
      }
      description={
        <>
          Original finding · {findingPeriodLabel} {periodFilter.policy.timeZone}{' '}
          vs previous period ·{' '}
          {groupName.describe?.(groupName.defaultValue) ??
            groupName.defaultValue}
        </>
      }
      action={
        <Button size="compact" onClick={() => filters.resetAll()}>
          Back to finding
        </Button>
      }
    />
  );
}
const views = ['overview', 'data'] as const;
function App() {
  const [view, setView] = useViewTab(views, 'overview');
  return (
    // A Finding document is embedded without page actions; a standalone app
    // keeps the toolbar for Refresh, About data, and export.
    <DataApp view={trendView} showToolbar={false}>
      <Stack>
        <FindingScope />
        <Tabs selectedKey={view} onSelectionChange={setView}>
          <TabList aria-label="Finding views">
            <Tab id="overview">Overview</Tab>
            <Tab id="data">Data</Tab>
          </TabList>
          <TabPanels>
            <TabPanel id="overview">
              <Stack>
                <Grid columns={3}>
                  <GridItem span={2}>
                    <DataSection content={trendContent} />
                  </GridItem>
                  <GridItem>
                    <DataSection content={totalsContent} />
                  </GridItem>
                </Grid>
                <DataSection content={memberContent} />
              </Stack>
            </TabPanel>
            <TabPanel id="data">
              <Stack>
                <DataSection content={memberTableContent} />
                <DataSection content={rowsContent} />
              </Stack>
            </TabPanel>
          </TabPanels>
        </Tabs>
      </Stack>
    </DataApp>
  );
}

mountDataApp({ app: dataApp, component: App });
