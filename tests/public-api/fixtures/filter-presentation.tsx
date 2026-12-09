import { defineDataApp } from '@altertable/data-app';
import {
  createDataHooks,
  createDataContext,
  DataApp,
  DataSection,
  Grid,
  MetricWidget,
  Stack,
  TableWidget,
  TextContent,
  VisualizationWidget,
  injectDataAppStyles,
  mountDataApp,
} from '@altertable/data-app-react';
import { BarChart, useAppFilters } from '@altertable/data-app-react/ui';
import { createDataClient } from '@altertable/data-app/client';
import {
  booleanFilter,
  dimensionFilter,
  displayChoice,
  numberFilter,
  searchFilter,
  type FilterInput,
} from '@altertable/data-app/contract';

const dataApp = defineDataApp({
  title: 'Customer explorer',
  description:
    'Find customer accounts, narrow the scope, and choose how to view the results. Sample data.',
  scope: { organization: 'Demo', environment: 'Preview' },
  queries: {},
});

const variables = {
  search: searchFilter({ key: 'q', label: 'Search customers' }),
  country: dimensionFilter<string>({
    key: 'country',
    label: 'Country',
    valueType: 'string',
    selectionMode: 'multiple',
    options: [
      { value: 'FR', label: 'France' },
      { value: 'UK', label: 'United Kingdom' },
      { value: 'DE', label: 'Germany' },
    ],
  }),
  segment: dimensionFilter<string>({
    key: 'segment',
    label: 'Segment',
    valueType: 'string',
    selectionMode: 'single',
    options: [
      { value: 'Enterprise', label: 'Enterprise' },
      { value: 'Growth', label: 'Growth' },
    ],
  }),
  active: booleanFilter({
    key: 'active',
    label: 'Active account',
    presentation: { prominence: 'secondary' },
  }),
  billing: dimensionFilter<string>({
    key: 'billing',
    label: 'Billing status',
    valueType: 'string',
    selectionMode: 'single',
    options: [
      { value: 'Current', label: 'Current' },
      { value: 'Overdue', label: 'Overdue' },
    ],
    presentation: { prominence: 'secondary' },
  }),
  owner: dimensionFilter<string>({
    key: 'owner',
    label: 'Account owner',
    valueType: 'string',
    selectionMode: 'multiple',
    options: [
      { value: 'Amira', label: 'Amira' },
      { value: 'Jonas', label: 'Jonas' },
      { value: 'Lea', label: 'Lea' },
    ],
    presentation: { prominence: 'secondary' },
  }),
  spend: numberFilter({
    key: 'spend',
    label: 'Monthly spend (€)',
    min: 0,
    defaultValue: { kind: 'comparison', operator: 'gte', value: 100 },
    presentation: { prominence: 'secondary' },
  }),
  orders: numberFilter({
    key: 'orders',
    label: 'Open orders',
    min: 0,
    max: 50,
    presentation: { prominence: 'secondary' },
  }),
  sort: displayChoice({
    key: 'sort',
    label: 'Sort by',
    defaultValue: 'spend',
    options: [
      { id: 'spend', label: 'Monthly spend' },
      { id: 'name', label: 'Customer name' },
    ],
  }),
  direction: displayChoice({
    key: 'direction',
    label: 'Order',
    defaultValue: 'desc',
    options: [
      { id: 'desc', label: 'Descending' },
      { id: 'asc', label: 'Ascending' },
    ],
    presentation: { prominence: 'secondary' },
  }),
};
type Input = FilterInput<typeof variables>;
const displayOnly = new URLSearchParams(location.search).has('displayOnly');
/** `?overview` summarizes the matching customers in metrics and a chart above the
 * table, and opens a routed customer detail from rows and suggestions. */
const overview = new URLSearchParams(location.search).has('overview');
const searchOnly = new URLSearchParams(location.search).has('searchOnly');
/** `?searchOnly` and `?displayOnly` narrow the filters the operation reads. */
const operationFilters:
  | Pick<typeof variables, 'search'>
  | Pick<typeof variables, 'search' | 'sort' | 'direction'>
  | typeof variables = searchOnly
  ? { search: variables.search }
  : displayOnly
    ? {
        search: variables.search,
        sort: variables.sort,
        direction: variables.direction,
      }
    : variables;
/** The query for filters the operation does not read: every record, in default order. */
const unrestricted: Input = {
  search: '',
  sort: variables.sort.defaultValue,
  direction: variables.direction.defaultValue,
  country: { kind: 'all' },
  segment: { kind: 'all' },
  active: { kind: 'all' },
  spend: { kind: 'all' },
  billing: { kind: 'all' },
  owner: { kind: 'all' },
  orders: { kind: 'all' },
};
const records = [
  {
    name: 'Atelier North',
    billing: 'Current',
    owner: 'Amira',
    orders: 3,
    country: 'FR',
    segment: 'Growth',
    active: true,
    spend: 420,
  },
  {
    name: 'Beacon Labs',
    billing: 'Current',
    owner: 'Jonas',
    orders: 12,
    country: 'UK',
    segment: 'Enterprise',
    active: true,
    spend: 2400,
  },
  {
    name: 'Cedar Studio',
    billing: 'Overdue',
    owner: 'Lea',
    orders: 0,
    country: 'DE',
    segment: 'Growth',
    active: false,
    spend: 180,
  },
  {
    name: 'Delta Works',
    billing: 'Current',
    owner: 'Amira',
    orders: 7,
    country: 'FR',
    segment: 'Enterprise',
    active: true,
    spend: 1850,
  },
  {
    name: 'Elm & Co',
    billing: 'Overdue',
    owner: 'Jonas',
    orders: 0,
    country: 'UK',
    segment: 'Growth',
    active: false,
    spend: 75,
  },
  {
    name: 'Foundry Team',
    billing: 'Current',
    owner: 'Lea',
    orders: 18,
    country: 'DE',
    segment: 'Enterprise',
    active: true,
    spend: 3200,
  },
  {
    name: 'Grove Partners',
    billing: 'Overdue',
    owner: 'Amira',
    orders: 1,
    country: 'FR',
    segment: 'Growth',
    active: false,
    spend: 290,
  },
  {
    name: 'Harbor Systems',
    billing: 'Current',
    owner: 'Jonas',
    orders: 4,
    country: 'UK',
    segment: 'Enterprise',
    active: true,
    spend: 980,
  },
];
function includes(selection: Input['country'], value: string) {
  if (selection.kind === 'all') return true;
  const selected = selection.members.some(
    member => member.kind === 'value' && member.value === value
  );
  return selection.kind === 'exclude' ? !selected : selected;
}
function matchesNumber(selection: Input['spend'], value: number) {
  if (selection.kind === 'all') return true;
  if (selection.kind === 'range')
    return (
      (selection.min === undefined || value >= selection.min) &&
      (selection.max === undefined || value <= selection.max)
    );
  switch (selection.operator) {
    case 'eq':
      return value === selection.value;
    case 'ne':
      return value !== selection.value;
    case 'gt':
      return value > selection.value;
    case 'gte':
      return value >= selection.value;
    case 'lt':
      return value < selection.value;
    case 'lte':
      return value <= selection.value;
  }
}
const operation = dataApp.defineOperation({
  filters: operationFilters,
  policy: { maxQueryRows: 20, maxDurationMs: 1000 },
  async run(_context, selected) {
    const input: Input = { ...unrestricted, ...selected };
    if (
      new URLSearchParams(location.search).has('slowSearch') &&
      input.search
    ) {
      await new Promise(resolve => setTimeout(resolve, 700));
    }
    const rows = records
      .filter(
        row =>
          row.name
            .toLocaleLowerCase()
            .includes(input.search.toLocaleLowerCase()) &&
          includes(input.country, row.country) &&
          includes(input.segment, row.segment) &&
          includes(input.billing, row.billing) &&
          includes(input.owner, row.owner) &&
          (input.active.kind === 'all' || row.active === input.active.value) &&
          matchesNumber(input.spend, row.spend) &&
          matchesNumber(input.orders, row.orders)
      )
      .sort((left, right) => {
        const order =
          input.sort === 'name'
            ? left.name.localeCompare(right.name)
            : left.spend - right.spend;
        return input.direction === 'asc' ? order : -order;
      });
    return { rows };
  },
});
const customerOperation = dataApp.defineOperation({
  input(value: unknown) {
    const { name } = value as { name?: unknown };
    if (typeof name !== 'string') throw new Error('A customer needs a name.');
    return { name };
  },
  checks: [{ name: 'Beacon Labs' }],
  policy: { maxQueryRows: 1, maxDurationMs: 1000 },
  async run(_context, { name }) {
    return { rows: records.filter(row => row.name === name) };
  },
});
const client = createDataClient({
  operations: { customers: operation, customer: customerOperation },
  lakehouse: {
    async queryAllById() {
      return { columns: [], rows: [] };
    },
  },
});
const { defineView, defineDetailView } = createDataHooks(client);
const dataContext = createDataContext({
  customers: 'customers',
  customer: 'customer',
})({
  description: 'Illustrative customer account records.',
  glossary: {
    customers: {
      term: 'Customers',
      definition: 'Customer accounts matching the search and filters.',
      queryNames: ['customers'],
    },
    monthlySpend: {
      term: 'Monthly spend',
      definition: 'Sum of monthly spend across the matching accounts.',
      queryNames: ['customers'],
    },
    overdueAccounts: {
      term: 'Overdue accounts',
      definition: 'Matching accounts whose billing status is Overdue.',
      queryNames: ['customers'],
    },
  },
});
const view = defineView({
  operation: 'customers',
  dataContext,
  describeInput: input =>
    input.search ? `Customers matching “${input.search}”` : 'Customer accounts',
});
const customerView = defineDetailView({
  id: 'customer',
  title: 'Customer',
  operation: 'customer',
  dataContext,
  parseInput: customerOperation.input,
  describeInput: ({ name }) => name,
  emptyFallback: { title: 'No customer' },
});
const customerDetail = customerView.content(source =>
  source.loading ? null : (
    <TextContent>
      {source.data.rows.map(row => (
        <dl key={row.name}>
          <dt>Country</dt>
          <dd>{row.country}</dd>
          <dt>Segment</dt>
          <dd>{row.segment}</dd>
          <dt>Owner</dt>
          <dd>{row.owner}</dd>
          <dt>Billing</dt>
          <dd>{row.billing}</dd>
          <dt>Monthly spend</dt>
          <dd>€{row.spend.toLocaleString('en')}</dd>
        </dl>
      ))}
    </TextContent>
  )
);
const customerCount = view.metric(
  { id: 'customer-count', glossaryId: 'customers', format: { kind: 'count' } },
  data => ({ current: data.rows.length })
);
const monthlySpend = view.metric(
  {
    id: 'monthly-spend',
    glossaryId: 'monthlySpend',
    format: { kind: 'currency', currency: 'EUR' },
  },
  data => ({ current: data.rows.reduce((sum, row) => sum + row.spend, 0) })
);
const overdueAccounts = view.metric(
  {
    id: 'overdue-accounts',
    glossaryId: 'overdueAccounts',
    format: { kind: 'count' },
  },
  data => ({
    current: data.rows.filter(row => row.billing === 'Overdue').length,
  })
);
const countryNames: Record<string, string> = {
  FR: 'France',
  UK: 'United Kingdom',
  DE: 'Germany',
};
const spendByCountry = view.dataset({
  name: 'Monthly spend by country',
  select(data) {
    const totals = new Map<string, number>();
    for (const row of data.rows)
      totals.set(row.country, (totals.get(row.country) ?? 0) + row.spend);
    return [...totals].map(([country, spend]) => ({
      id: country,
      label: countryNames[country] ?? country,
      value: spend,
    }));
  },
  rowKey: row => row.id,
  columns: {
    country: { label: 'Country', value: row => row.label },
    spend: {
      label: 'Monthly spend',
      value: row => row.value,
      format: { kind: 'currency', currency: 'EUR' },
    },
  },
  evidence: { id: 'spend-by-country', glossaryIds: ['monthlySpend'] },
  emptyFallback: { title: 'No matching customers' },
});
const customers = view.dataset({
  name: 'Customers',
  select: data => data.rows,
  rowKey: row => row.name,
  columns: {
    name: { label: 'Customer', value: row => row.name },
    country: {
      label: 'Country',
      value: row =>
        ({ FR: 'France', UK: 'United Kingdom', DE: 'Germany' })[row.country] ??
        row.country,
    },
    segment: { label: 'Segment', value: row => row.segment },
    active: {
      label: 'Account',
      value: row => (row.active ? 'Active' : 'Inactive'),
    },
    spend: {
      label: 'Monthly spend',
      value: row => row.spend,
      format: { kind: 'currency', currency: 'EUR' },
    },
  },
  evidence: { id: 'customers', queryNames: ['customers'] },
  emptyFallback: {
    title: 'No matching customers',
    description: 'Try a different search or clear filters.',
  },
});
const customerFilters = {
  country: variables.country,
  segment: variables.segment,
  active: variables.active,
  billing: variables.billing,
  owner: variables.owner,
  spend: variables.spend,
  orders: variables.orders,
};
const customerActions = overview
  ? customers.actions(action => ({
      customer: action.detail({
        label: 'View customer',
        target: customerView,
        input: row => ({ name: row.name }),
      }),
    }))
  : undefined;
type CustomerTableProps = {
  source: Parameters<Parameters<typeof view.content>[0]>[0];
};

function CustomerTable({ source }: CustomerTableProps) {
  const filters = useAppFilters(customerFilters);
  const input = source.loading
    ? undefined
    : { ...unrestricted, ...source.input };
  const hasActiveFilters =
    !!input &&
    (input.country.kind !== 'all' ||
      input.segment.kind !== 'all' ||
      input.active.kind !== 'all' ||
      input.billing.kind !== 'all' ||
      input.owner.kind !== 'all' ||
      input.spend.kind !== 'all' ||
      input.orders.kind !== 'all');
  return (
    <TableWidget
      dataset={customers}
      source={source}
      actions={customerActions}
      onClearFilters={hasActiveFilters ? filters.clearAll : undefined}
      noMatchesFallback={{
        title: 'No matching customers',
        description: 'Try a different search or clear filters.',
      }}
      pagination={false}
    />
  );
}
const matchingFinding = view.finding({
  id: 'matching-customers',
  evidence: customers,
  present: snapshot => ({
    headline: `${snapshot.data.rows.length} customer accounts match this selection`,
    context:
      'Sample records, using the currently displayed search and filters.',
    visual: (
      <TextContent>
        <p>{snapshot.data.rows.length} matching accounts</p>
      </TextContent>
    ),
  }),
});
const content = view.content(source =>
  overview ? (
    <Stack gap="lg">
      <Grid columns={3} minItemWidth="compact">
        <MetricWidget metric={customerCount} source={source} />
        <MetricWidget metric={monthlySpend} source={source} />
        <MetricWidget metric={overdueAccounts} source={source} />
      </Grid>
      <VisualizationWidget dataset={spendByCountry} source={source}>
        {rows => (
          <BarChart
            items={rows}
            ariaLabel="Monthly spend by country"
            unit="EUR"
            valueFormat={{ kind: 'currency', currency: 'EUR' }}
          />
        )}
      </VisualizationWidget>
      <CustomerTable source={source} />
    </Stack>
  ) : (
    <CustomerTable source={source} />
  )
);
function App() {
  return (
    <DataApp
      view={view}
      showSearchSuggestions={
        overview || new URLSearchParams(location.search).has('typeahead')
      }
      showSearch={!new URLSearchParams(location.search).has('hideSearch')}
      datasets={[customers]}
      story={[matchingFinding]}
      details={[customerDetail]}
    >
      <DataSection content={content} />
    </DataApp>
  );
}
injectDataAppStyles();
mountDataApp({ app: dataApp, component: App });
