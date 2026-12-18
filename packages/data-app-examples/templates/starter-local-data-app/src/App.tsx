import {
  createDataHooks,
  DataApp,
  DataSection,
  VisualizationWidget,
} from '@altertable/data-app-react';
import { Chart } from '@altertable/data-app-react/ui';

import { dataContext } from '#app/data-context.ts';
import { operations } from '#app/operations.ts';

const { defineView } = createDataHooks(operations.createDataClient());
const sampleCountsView = defineView({
  dataContext,
  operation: 'sampleCountsByGroup',
  emptyFallback: {
    title: 'No matching groups',
    description: 'Choose another group.',
  },
});
const sampleCounts = sampleCountsView.dataset({
  name: 'Sample counts',
  rowKey: row => row.groupName,
  columns: {
    groupName: { label: 'Group' },
    sampleCount: { format: { kind: 'count' } },
  },
  evidence: { id: 'counts-by-group', glossaryIds: ['sampleCount'] },
});
const countsContent = sampleCountsView.content(
  result => (
    <VisualizationWidget
      dataset={sampleCounts}
      source={result}
      title="Samples by group"
    >
      {rows => (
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
        />
      )}
    </VisualizationWidget>
  ),
  // A stable ID lets a host show this widget alone, with ?_widget=samples-by-group.
  { id: 'samples-by-group' }
);

export function App() {
  return (
    <DataApp view={sampleCountsView} datasets={[sampleCounts]}>
      <DataSection content={countsContent} />
    </DataApp>
  );
}
