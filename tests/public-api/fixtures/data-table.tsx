import { defineDataApp } from '@altertable/data-app';
import {
  createDataContext,
  createDataHooks,
  DataApp,
  DataSection,
  TableWidget,
  mountDataApp,
  injectDataAppStyles,
  type TableWidgetSearch,
  type TableSort,
} from '@altertable/data-app-react';
import { matchSearchText, searchItems } from '@altertable/data-app-react/ui';
import { createDataClient } from '@altertable/data-app/client';
import { useState } from 'react';

import { literalLakehouse } from '@/tests/public-api/fixtures/literal-client';

const dataApp = defineDataApp({
  title: 'Accounts',
  description: 'Review accounts by plan, seats, and revenue. Sample data.',
  scope: { organization: 'test', environment: 'test' },
  queries: {},
});
const params = new URLSearchParams(location.search);
const plans = ['Enterprise', 'Growth', 'Starter'] as const;
const count = Number(params.get('rows') ?? 12);
const accounts = Array.from({ length: count }, (_, index) => ({
  id: `account-${index}`,
  // `?multiline` names hold a tab and a line break.
  name: `Account${params.has('multiline') ? '\t\n' : ' '}${index + 1}`,
  // Every seventh account has no plan yet.
  plan: index % 7 === 6 ? null : plans[index % plans.length]!,
  seats: (index * 37) % 101,
  arr: ((index * 7919) % 1000) * 100,
  signedUp: `2026-0${(index % 9) + 1}-1${index % 10}`,
}));

const { defineView, defineDetailView } = createDataHooks(
  createDataClient({
    operations: {
      accounts: dataApp.defineOperation({
        policy: { maxQueryRows: 1000 },
        async run() {
          return accounts;
        },
      }),
    },
    lakehouse: literalLakehouse,
  })
);
const dataContext = createDataContext(dataApp.queryNames)({
  description: 'Sample accounts',
  glossary: {
    accounts: { term: 'Accounts', definition: 'Sample accounts.' },
    seats: { term: 'Seats', definition: 'Paid seats on the plan.' },
  },
});
const accountsView = defineView({ dataContext, operation: 'accounts' });
const accountRows = accountsView.dataset({
  name: 'Accounts',
  rowKey: row => row.id,
  columns: {
    name: {
      search: true,
      cell: (row, cell) => (
        <span data-account={row.id}>{cell.mark(cell.text)}</span>
      ),
    },
    plan: { format: { kind: 'category' } },
    seats: { format: { kind: 'count' }, total: 'sum', glossaryId: 'seats' },
    arr: {
      label: 'ARR',
      format: { kind: 'currency', currency: 'USD' },
      bar: true,
      total: 'average',
    },
    signedUp: { label: 'Signed up', format: { kind: 'date' }, priority: 'low' },
  },
  evidence: { id: 'accounts', glossaryIds: ['accounts'] },
  emptyFallback: { title: 'No accounts' },
});

const accountView = defineDetailView({
  id: 'account',
  title: 'Account',
  operation: 'accounts',
  dataContext,
  parseInput: () => ({}),
  emptyFallback: { title: 'No account' },
});
const accountActions = accountRows.actions(action => ({
  open: action.detail({
    label: 'Open account',
    target: accountView,
    input: () => ({}),
  }),
}));

const searchAttributes = [
  { name: 'name', getter: (row: (typeof accounts)[number]) => row.name },
  { name: 'plan', getter: (row: (typeof accounts)[number]) => row.plan ?? '' },
] as const;

/** `plan:growth 1` finds a plan's accounts by name, most seats first. */
const planSearch: TableWidgetSearch<(typeof accounts)[number]> = {
  label: 'Search accounts',
  defaultValue: 'plan:growth 1',
  find(rows, query) {
    const { plan, words } = parseQuery(query);
    return searchItems(rows, words, {
      attributes: [{ name: 'name', getter: row => row.name }],
    })
      .map(hit => hit.item)
      .filter(row => !plan || row.plan?.toLowerCase() === plan)
      .sort((a, b) => b.seats - a.seats);
  },
  mark: (text, { query, column }) =>
    matchSearchText(text, column === 'name' ? parseQuery(query).words : ''),
};
function parseQuery(query: string) {
  const plan = /plan:(\S+)/.exec(query)?.[1];
  return { plan, words: query.replace(/plan:\S+/, '').trim() };
}

type AccountsTableProps = {
  result: Parameters<Parameters<typeof accountsView.content>[0]>[0];
};
function AccountsTable({ result }: AccountsTableProps) {
  const [sort, setSort] = useState<TableSort | null>(null);
  const [query, setQuery] = useState('');
  const controlled = params.has('controlled');
  return (
    <>
      {controlled && (
        <output aria-label="Sort state">
          {sort ? `${sort.column} ${sort.direction}` : 'none'}
        </output>
      )}
      <TableWidget
        dataset={accountRows}
        source={result}
        pagination={params.has('paged') ? { pageSize: 10 } : false}
        search={
          {
            '': {
              label: 'Search accounts',
              value: query,
              onChange: setQuery,
              attributes: searchAttributes,
            },
            label: { label: 'Search accounts' },
            find: planSearch,
          }[params.get('search') ?? 'none']
        }
        {...(controlled ? { sort, onSortChange: setSort } : {})}
        actions={params.has('actions') ? accountActions : undefined}
      />
    </>
  );
}

const accountsContent = accountsView.content(
  result => <AccountsTable result={result} />,
  { id: 'accounts' }
);

function App() {
  return (
    <DataApp view={accountsView} summaryViews={[accountsView]}>
      <DataSection content={accountsContent} />
    </DataApp>
  );
}
injectDataAppStyles();
mountDataApp({ app: dataApp, component: App });
