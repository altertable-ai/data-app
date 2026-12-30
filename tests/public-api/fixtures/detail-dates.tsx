import { defineDataApp } from '@altertable/data-app';
import {
  createDataContext,
  createDataHooks,
  DataApp,
  DataSection,
  injectDataAppStyles,
  MetricWidget,
  mountDataApp,
  TableWidget,
} from '@altertable/data-app-react';
import { createDataClient } from '@altertable/data-app/client';
import { dateTimeRangeFilter } from '@altertable/data-app/contract';

const app = defineDataApp({
  title: 'Detail dates',
  description: 'Open the records behind a period.',
  scope: { organization: 'test', environment: 'test' },
  queries: {
    sales: {
      statement: 'SELECT sales',
      params: {},
      projections: { sales: { type: 'number' } },
    },
  },
});
const period = dateTimeRangeFilter({
  key: 'period',
  label: 'Period',
  comparison: 'on',
  defaultValue: 'Mar 1 2026 to Mar 3 2026',
});
const operations = {
  sales: app.defineOperation({
    filters: { period },
    policy: { maxQueryRows: 10, maxDurationMs: 10_000 },
    async run({ query }, input) {
      await query('sales');
      // The bounds a query would bind.
      const { range, comparison } = input.period;
      return [
        {
          id: 'sale',
          from: range.from.toISOString(),
          to: range.to.toISOString(),
          before: comparison?.from.toISOString() ?? 'none',
        },
      ];
    },
  }),
};
const { defineView, defineDetailView } = createDataHooks(
  createDataClient({
    operations,
    lakehouse: {
      async queryAllById() {
        return { columns: [], rows: [] };
      },
    },
  })
);
const dataContext = createDataContext({ sales: 'sales' })({
  description: 'Sales',
  glossary: {
    sales: { term: 'Sales', definition: 'Sales made.', queryNames: ['sales'] },
  },
});
const view = defineView({ operation: 'sales', dataContext });
const salesDetail = defineDetailView({
  id: 'sales',
  title: 'Matching sales',
  operation: 'sales',
  dataContext,
  parseInput: operations.sales.input,
});
const matching = salesDetail.dataset({
  name: 'Matching',
  rowKey: row => row.id,
  columns: { id: {}, from: {}, to: {}, before: {} },
  evidence: { id: 'matching', glossaryIds: ['sales'] },
});
const detail = salesDetail.content(source => (
  <TableWidget dataset={matching} source={source} />
));
const count = view.metric(
  {
    id: 'count',
    glossaryId: 'sales',
    label: 'Sales',
    format: { kind: 'count' },
  },
  rows => ({ current: rows.length })
);
const records = count.records({ target: salesDetail, input: () => ({}) });
const sales = view.dataset({
  name: 'Sales list',
  rowKey: row => row.id,
  columns: { id: {} },
  evidence: { id: 'sales-list', glossaryIds: ['sales'] },
});
const actions = sales.actions(action => ({
  matching: action.detail({
    label: 'View matching sales',
    target: salesDetail,
    input: () => ({}),
  }),
}));
const content = view.content(source => (
  <>
    <MetricWidget metric={count} source={source} records={records} />
    <TableWidget dataset={sales} source={source} actions={actions} />
  </>
));

function App() {
  return (
    <DataApp view={view} details={[detail]}>
      <DataSection content={content} />
    </DataApp>
  );
}
injectDataAppStyles();
mountDataApp({ app, component: App });
