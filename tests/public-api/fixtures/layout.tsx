import { defineDataApp } from '@altertable/data-app';
import {
  createDataHooks,
  createDataContext,
  DataApp,
  DataSection,
  Grid,
  GridItem,
  Stack,
  TextContent,
  SectionHeading,
  MetricWidget,
  injectDataAppStyles,
  mountDataApp,
} from '@altertable/data-app-react';
import type { DataOperation } from '@altertable/data-app/contract';

import {
  createTransportFixtureClient,
  fixtureHttpTransport,
} from '@/tests/public-api/fixtures/transport-client';
const dataApp = defineDataApp({
  title: 'Responsive report',
  description: 'Explore the report across screen sizes.',
  scope: { organization: 'test', environment: 'test' },
  queries: {},
});
const { defineView } = createDataHooks(
  createTransportFixtureClient<{
    activity: DataOperation<Record<string, never>, number[]>;
  }>({
    transport: fixtureHttpTransport('/layout-data'),
  })
);
const context = createDataContext({ activity: 'activity' })({
  description: 'Responsive activity report',
  glossary: {
    activity: {
      term: 'Events',
      definition: 'Recorded events',
      queryNames: ['activity'],
    },
  },
});
const view = defineView({
  dataContext: context,
  operation: 'activity',
  isEmpty: rows => rows.length === 0,
  emptyFallback: { title: 'No activity' },
});
// One metric per card, so each landmark has its own name.
const metrics = Array.from({ length: 23 }, (_, index) =>
  view.metric(
    {
      id: `activity-${index + 1}`,
      // One longer name, as real metrics in a row differ in length.
      label: index === 6 ? 'Average events 7' : `Events ${index + 1}`,
      format: { kind: 'count' },
      glossaryId: 'activity',
    },
    rows => ({ current: rows[0]! })
  )
);
const dataset = view.dataset({
  name: 'Activity',
  select: rows => rows.map((count, index) => ({ count, index })),
  rowKey: row => row.index,
  columns: { count: { value: row => row.count } },
  evidence: { id: 'activity', glossaryIds: ['activity'] },
});
const content = view.content(result => (
  <Stack>
    <Grid columns={2} minItemWidth="compact" aria-label="Activity cards">
      <GridItem span={2}>
        <MetricWidget metric={metrics[0]!} source={result} headingLevel={3} />
      </GridItem>
      <GridItem>
        <MetricWidget metric={metrics[1]!} source={result} headingLevel={3} />
      </GridItem>
    </Grid>
    <Grid columns={6} minItemWidth="compact" aria-label="Wide cards">
      <GridItem span={4}>
        <MetricWidget metric={metrics[2]!} source={result} headingLevel={3} />
      </GridItem>
      <MetricWidget metric={metrics[3]!} source={result} headingLevel={3} />
      <MetricWidget metric={metrics[4]!} source={result} headingLevel={3} />
    </Grid>
    <Grid columns={4} minItemWidth="compact" aria-label="Odd cards">
      <MetricWidget metric={metrics[5]!} source={result} headingLevel={3} />
      <MetricWidget metric={metrics[6]!} source={result} headingLevel={3} />
      <MetricWidget metric={metrics[7]!} source={result} headingLevel={3} />
    </Grid>
    <Grid aria-label="Joined rows">
      <Grid columns={2} minItemWidth="compact">
        <MetricWidget metric={metrics[8]!} source={result} headingLevel={3} />
        <MetricWidget
          metric={metrics[9]!}
          source={result}
          headingLevel={3}
          description="A taller card"
        />
      </Grid>
      <MetricWidget metric={metrics[10]!} source={result} headingLevel={3} />
    </Grid>
    <Grid columns={2} minItemWidth="compact" aria-label="Captioned cards">
      <Stack gap="sm">
        <p>Caption</p>
        <MetricWidget metric={metrics[11]!} source={result} headingLevel={3} />
      </Stack>
      <MetricWidget metric={metrics[12]!} source={result} headingLevel={3} />
    </Grid>
    <Grid columns={4} minItemWidth="compact" aria-label="Four cards">
      {metrics.slice(17, 21).map((metric, index) => (
        <MetricWidget
          key={index}
          metric={metric}
          source={result}
          headingLevel={3}
        />
      ))}
    </Grid>
    <Grid
      columns={2}
      minItemWidth="compact"
      align="start"
      aria-label="Natural heights"
    >
      <MetricWidget metric={metrics[21]!} source={result} headingLevel={3} />
      <MetricWidget metric={metrics[22]!} source={result} headingLevel={3} />
    </Grid>
    <Grid aria-label="Nested caption">
      <MetricWidget metric={metrics[15]!} source={result} headingLevel={3} />
      <Grid columns={2} minItemWidth="compact">
        <MetricWidget metric={metrics[16]!} source={result} headingLevel={3} />
        <p>Caption</p>
      </Grid>
    </Grid>
    <Grid
      columns={2}
      minItemWidth="compact"
      gap="md"
      aria-label="Separate cards"
    >
      <MetricWidget metric={metrics[13]!} source={result} headingLevel={3} />
      <MetricWidget metric={metrics[14]!} source={result} headingLevel={3} />
    </Grid>
  </Stack>
));
function App() {
  return (
    <DataApp view={view} datasets={[dataset]}>
      <Stack aria-label="Report sections">
        <SectionHeading>Activity overview</SectionHeading>
        <TextContent>
          <p>Activity at every screen size.</p>
        </TextContent>
        <DataSection content={content} />
        <TextContent>
          <p>Following section</p>
        </TextContent>
      </Stack>
    </DataApp>
  );
}
injectDataAppStyles();
mountDataApp({ app: dataApp, component: App });
