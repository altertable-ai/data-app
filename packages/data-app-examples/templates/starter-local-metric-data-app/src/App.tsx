import {
  createDataHooks,
  DataApp,
  DataSection,
  VisualizationWidget,
  Grid,
  GridItem,
} from '@altertable/data-app-react';
import { Chart, RankedList } from '@altertable/data-app-react/ui';

import { sampleDataContext } from '#app/data-context.ts';
import { operations } from '#app/operations.ts';
const { defineView } = createDataHooks(operations.createDataClient());
const sampleCountsView = defineView({
  dataContext: sampleDataContext,
  operation: 'sampleCountsByGroup',
  emptyFallback: {
    title: 'No matching groups',
    description: 'No observations are available for this query.',
  },
});
const sampleCounts = sampleCountsView.dataset({
  name: 'Sample counts',
  rowKey: row => row.groupName,
  columns: {
    groupName: { label: 'Group' },
    sampleCount: { format: { kind: 'count' } },
  },
  evidence: {
    id: 'counts-by-group',
    glossaryIds: ['sampleCount'],
  },
});
const segmentCountsView = defineView({
  dataContext: sampleDataContext,
  operation: 'sampleCountsBySegment',
  emptyFallback: {
    title: 'No matching segments',
    description: 'No observations are available for this query.',
  },
});
const segmentCounts = segmentCountsView.dataset({
  name: 'Counts by segment',
  rowKey: row => row.segmentName,
  columns: {
    segmentName: { label: 'Segment' },
    sampleCount: { format: { kind: 'count' } },
  },
  evidence: { id: 'counts-by-segment', glossaryIds: ['sampleCount'] },
});
// Selecting a group applies the shared group filter to both charts.
const groupActions = sampleCounts.actions(
  action => ({
    drill: action.filter({
      label: 'Drill into group',
      target: sampleCountsView.filter(),
      values: row => ({ groupName: row.groupName }),
    }),
  }),
  { primary: 'drill' }
);
const groupContent = sampleCountsView.content(result => (
  <VisualizationWidget
    dataset={sampleCounts}
    source={result}
    title="Samples by group"
    actions={groupActions}
  >
    {(rows, actions) => (
      <Chart
        ariaLabel="Sample counts by group"
        rows={rows}
        x="groupName"
        valueFormat={{ kind: 'count' }}
        series={[
          {
            id: 'samples',
            label: 'Samples',
            unit: 'samples',
            mark: 'bar',
            value: 'sampleCount',
          },
        ]}
        itemActions={actions}
      />
    )}
  </VisualizationWidget>
));
const segmentContent = segmentCountsView.content(result => (
  <VisualizationWidget
    dataset={segmentCounts}
    source={result}
    title="Samples by segment"
  >
    {rows => (
      <RankedList
        ariaLabel="Sample counts by segment"
        rows={rows}
        id="segmentName"
        label="segmentName"
        value="sampleCount"
        valueFormat={{ kind: 'count' }}
        unit="samples"
      />
    )}
  </VisualizationWidget>
));
export function App() {
  return (
    // A metric illustration is embedded without page actions; a standalone
    // app keeps the toolbar for Refresh, About data, and export.
    <DataApp view={sampleCountsView} showToolbar={false}>
      <Grid columns={3}>
        <GridItem span={2}>
          <DataSection content={groupContent} />
        </GridItem>
        <GridItem>
          <DataSection content={segmentContent} />
        </GridItem>
      </Grid>
    </DataApp>
  );
}
