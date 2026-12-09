import { defineDataApp } from '@altertable/data-app';
import {
  createDataHooks,
  createDataContext,
  DataApp,
  DataSection,
  TableWidget,
  TextContent,
  injectDataAppStyles,
  mountDataApp,
} from '@altertable/data-app-react';
import { Sheet, useAppFilters } from '@altertable/data-app-react/ui';
import { createDataClient } from '@altertable/data-app/client';
import {
  booleanFilter,
  dimensionFilter,
  displayChoice,
  numberFilter,
  searchFilter,
  type FilterInput,
} from '@altertable/data-app/contract';
import { useState } from 'react';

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
const client = createDataClient({
  operations: { customers: operation },
  lakehouse: {
    async queryAllById() {
      return { columns: [], rows: [] };
    },
  },
});
const { defineView } = createDataHooks(client);
const view = defineView({
  operation: 'customers',
  dataContext: createDataContext({ customers: 'customers' })({
    description: 'Illustrative customer account records.',
    glossary: {},
  }),
  describeInput: input =>
    input.search ? `Customers matching “${input.search}”` : 'Customer accounts',
});
function createCustomers(onSelect?: (row: (typeof records)[number]) => void) {
  return view.dataset({
    name: 'Customers',
    select: data => data.rows,
    rowKey: row => row.name,
    columns: {
      name: { label: 'Customer', value: row => row.name },
      country: {
        label: 'Country',
        value: row =>
          ({ FR: 'France', UK: 'United Kingdom', DE: 'Germany' })[
            row.country
          ] ?? row.country,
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
    suggestions: {
      title: row => row.name,
      description: row => `${row.country} · ${row.segment}`,
      onSelect,
    },
  });
}
const customerFilters = {
  country: variables.country,
  segment: variables.segment,
  active: variables.active,
  billing: variables.billing,
  owner: variables.owner,
  spend: variables.spend,
  orders: variables.orders,
};
type CustomerTableProps = {
  customers: ReturnType<typeof createCustomers>;
  source: Parameters<Parameters<typeof view.content>[0]>[0];
};

function CustomerTable({ source, customers }: CustomerTableProps) {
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
      onClearFilters={hasActiveFilters ? filters.clearAll : undefined}
      noMatchesFallback={{
        title: 'No matching customers',
        description: 'Try a different search or clear filters.',
      }}
      pagination={false}
    />
  );
}
function createMatchingFinding(customers: ReturnType<typeof createCustomers>) {
  return view.finding({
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
}
function App() {
  const [selectedCustomer, setSelectedCustomer] = useState<
    (typeof records)[number] | null
  >(null);
  const [customers] = useState(() =>
    createCustomers(
      new URLSearchParams(location.search).has('openDetails')
        ? setSelectedCustomer
        : undefined
    )
  );
  const [matchingFinding] = useState(() => createMatchingFinding(customers));
  const content = view.content(source => (
    <CustomerTable source={source} customers={customers} />
  ));
  return (
    <>
      <DataApp
        view={view}
        showSearchSuggestions={new URLSearchParams(location.search).has(
          'typeahead'
        )}
        showSearch={!new URLSearchParams(location.search).has('hideSearch')}
        datasets={[customers]}
        story={[matchingFinding]}
      >
        <DataSection content={content} />
      </DataApp>
      <Sheet
        open={!!selectedCustomer}
        onOpenChange={open => {
          if (!open) setSelectedCustomer(null);
        }}
        title={selectedCustomer?.name ?? 'Customer details'}
        description="Customer account"
      >
        {selectedCustomer && (
          <dl>
            <dt>Country</dt>
            <dd>{selectedCustomer.country}</dd>
            <dt>Segment</dt>
            <dd>{selectedCustomer.segment}</dd>
            <dt>Account</dt>
            <dd>{selectedCustomer.active ? 'Active' : 'Inactive'}</dd>
          </dl>
        )}
      </Sheet>
    </>
  );
}
injectDataAppStyles();
mountDataApp({ app: dataApp, component: App });
