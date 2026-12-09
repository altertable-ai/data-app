import { defineDataApp } from '@altertable/data-app';
import {
  createDataContext,
  createDataHooks,
  DataApp,
  DataSection,
  injectDataAppStyles,
  mountDataApp,
  useDetailNavigation,
} from '@altertable/data-app-react';
import {
  dateTimeRangeFilter,
  facetFilter,
  searchFilter,
} from '@altertable/data-app/contract';

import '@/tests/public-api/fixtures/query-api-lakehouse';

const count = { projections: { count: { type: 'number' } } } as const;
const options = {
  value: { type: 'string' },
  label: { type: 'string' },
} as const;
const dataApp = defineDataApp({
  title: 'Refresh sections',
  description: 'Refresh what a reader needs.',
  scope: { organization: 'test', environment: 'test' },
  queries: {
    main: { ...count, params: {}, statement: 'SELECT count FROM main' },
    near: { ...count, params: {}, statement: 'SELECT count FROM near' },
    far: { ...count, params: {}, statement: 'SELECT count FROM far' },
    record: {
      ...count,
      params: { id: { type: 'string' } },
      statement: 'SELECT count FROM records WHERE id = $id',
    },
    teams: {
      params: {},
      projections: options,
      statement: 'SELECT value, label FROM teams',
    },
    regions: {
      projections: options,
      params: { member: { type: 'string', nullable: true } },
      statement:
        'SELECT value, label FROM regions WHERE $member IS NULL OR value = $member',
    },
  },
});
const search = searchFilter({ key: 'search', label: 'Search' });
const period = dateTimeRangeFilter({
  key: 'period',
  defaultValue: {
    from: new Date('2026-03-04T00:00:00Z'),
    to: new Date('2026-03-07T00:00:00Z'),
  },
});
const team = facetFilter({
  key: 'team',
  label: 'Team',
  valueType: 'string',
  selectionMode: 'multiple',
  options: 'teams',
});
const region = dataApp.defineDimension({
  key: 'region',
  label: 'Region',
  valueType: 'string',
  selectionMode: 'multiple',
  source: { query: 'regions' },
});
const policy = { maxQueryRows: 10, maxDurationMs: 30_000 };
const operations = dataApp.defineOperations({
  main: dataApp.defineOperation({
    filters: { search, team },
    policy,
    async run({ query }) {
      return (await query('main', {}, { limit: 1 })).rows[0]!.count;
    },
  }),
  near: dataApp.defineOperation({
    filters: { search },
    policy,
    async run({ query }) {
      return (await query('near', {}, { limit: 1 })).rows[0]!.count;
    },
  }),
  // Its reference time changes its input, but never its query parameters.
  far: dataApp.defineOperation({
    filters: { search, period },
    policy,
    async run({ query }) {
      return (await query('far', {}, { limit: 1 })).rows[0]!.count;
    },
  }),
  regional: dataApp.defineOperation({
    filters: { region },
    policy,
    async run({ query }) {
      return (await query('near', {}, { limit: 1 })).rows[0]!.count;
    },
  }),
  record: dataApp.defineOperation({
    policy,
    input: value => ({ id: (value as { id: string }).id }),
    checks: [{ id: 'a' }],
    async run({ query }, { id }) {
      return (await query('record', { id }, { limit: 1 })).rows[0]!.count;
    },
  }),
  teams: dataApp.defineOperation({
    filters: { search },
    policy,
    async run({ query }) {
      return (await query('teams', {}, { limit: 10 })).rows;
    },
  }),
});
const dataContext = createDataContext(dataApp.queryNames)({
  description: 'Counts',
  glossary: {},
});
const { defineView, defineDetailView } = createDataHooks(
  operations.createDataClient()
);
const main = defineView({ operation: 'main', dataContext });
const near = defineView({ operation: 'near', dataContext });
const far = defineView({ operation: 'far', dataContext });

type CountProps = { label: string; value?: number };

function Count({ label, value }: CountProps) {
  return <output aria-label={label}>{value ?? 'Loading'}</output>;
}
const mainContent = main.content(({ data }) => (
  <Count label="Main count" value={data} />
));
const nearContent = near.content(({ data }) => (
  <Count label="Near count" value={data} />
));
const farContent = far.content(({ data }) => (
  <Count label="Far count" value={data} />
));
const record = defineDetailView({
  operation: 'record',
  dataContext,
  id: 'record',
  title: 'Record',
  parseInput: input => input as { id: string },
});
function RecordButtons() {
  const navigation = useDetailNavigation();
  return ['a', 'b'].map(id => (
    <button key={id} onClick={() => navigation.open(record, { id })}>
      Open record {id}
    </button>
  ));
}

const recordContent = record.content(({ data }) => (
  <>
    <Count label="Record count" value={data} />
    <RecordButtons />
  </>
));

function App() {
  return (
    <DataApp view={main} details={[recordContent]}>
      <RecordButtons />
      <DataSection content={mainContent} />
      <DataSection content={nearContent} label="Near section" />
      <div style={{ height: '300vh' }} />
      <DataSection content={farContent} label="Far section" />
      <DataSection content={farContent} label="Far copy" />
    </DataApp>
  );
}
injectDataAppStyles();
mountDataApp({ app: dataApp, component: App });
