import { defineDataApp } from '@altertable/data-app';
import {
  createDataContext,
  createDataHooks,
  DataApp,
  DataSection,
  injectDataAppStyles,
  mountDataApp,
} from '@altertable/data-app-react';
import {
  dateTimeRangeFilter,
  searchFilter,
} from '@altertable/data-app/contract';

import '@/tests/public-api/fixtures/query-api-lakehouse';

const count = {
  projections: { count: { type: 'number' } } as const,
  params: { search: { type: 'string' } },
} as const;
const dataApp = defineDataApp({
  title: 'Refresh report',
  description: 'Refresh two views.',
  scope: { organization: 'test', environment: 'test' },
  queries: {
    plain: {
      ...count,
      statement: 'SELECT count FROM plain WHERE label = $search',
    },
    dated: {
      ...count,
      statement: 'SELECT count FROM dated WHERE label = $search',
    },
  },
});
const search = searchFilter({ key: 'search', label: 'Search' });
// The query receives no bounds, so every reference time sends the same parameters.
const period = dateTimeRangeFilter({
  key: 'period',
  defaultValue: {
    from: new Date('2026-03-04T00:00:00Z'),
    to: new Date('2026-03-07T00:00:00Z'),
  },
});
const policy = { maxQueryRows: 1, maxDurationMs: 30_000 };
const operations = dataApp.defineOperations({
  plain: dataApp.defineOperation({
    filters: { search },
    policy,
    async run({ query }, input) {
      const result = await query(
        'plain',
        { search: input.search },
        { limit: 1 }
      );
      return result.rows[0]!.count;
    },
  }),
  dated: dataApp.defineOperation({
    filters: { search, period },
    policy,
    async run({ query }, input) {
      const result = await query(
        'dated',
        { search: input.search },
        { limit: 1 }
      );
      return result.rows[0]!.count;
    },
  }),
});
const dataContext = createDataContext(dataApp.queryNames)({
  description: 'Counts',
  glossary: {},
});
const { defineView } = createDataHooks(operations.createDataClient());
const plain = defineView({ operation: 'plain', dataContext });
const dated = defineView({ operation: 'dated', dataContext });
const plainContent = plain.content(source => (
  <output aria-label="Plain count">
    {source.loading ? 'Loading' : source.data}
  </output>
));
const datedContent = dated.content(source => (
  <output aria-label="Dated count">
    {source.loading ? 'Loading' : source.data}
  </output>
));

function App() {
  return (
    <DataApp view={plain} summaryViews={[dated]}>
      <DataSection content={plainContent} />
      <DataSection content={datedContent} label="Dated section" />
    </DataApp>
  );
}
injectDataAppStyles();
mountDataApp({ app: dataApp, component: App });
