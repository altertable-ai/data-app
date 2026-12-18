import { defineDataApp } from '@altertable/data-app';
import {
  createDataContext,
  createDataHooks,
  DataApp,
  DataSection,
  TableWidget,
  mountDataApp,
  injectDataAppStyles,
  type TableSort,
} from '@altertable/data-app-react';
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
  name: `Account ${index + 1}`,
  // Every seventh account has no plan yet.
  plan: index % 7 === 6 ? null : plans[index % plans.length]!,
  seats: (index * 37) % 101,
  arr: ((index * 7919) % 1000) * 100,
  signedUp: `2026-0${(index % 9) + 1}-1${index % 10}`,
}));

const { defineView } = createDataHooks(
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
  glossary: { accounts: { term: 'Accounts', definition: 'Sample accounts.' } },
});
const accountsView = defineView({ dataContext, operation: 'accounts' });
const accountRows = accountsView.dataset({
  name: 'Accounts',
  rowKey: row => row.id,
  columns: {
    name: {},
    plan: {},
    seats: { format: { kind: 'count' }, total: 'sum' },
    arr: {
      label: 'ARR',
      format: { kind: 'currency', currency: 'USD' },
      bar: true,
      total: 'average',
    },
    signedUp: { label: 'Signed up', format: { kind: 'date' } },
  },
  evidence: { id: 'accounts', glossaryIds: ['accounts'] },
  emptyFallback: { title: 'No accounts' },
});

type AccountsTableProps = {
  result: Parameters<Parameters<typeof accountsView.content>[0]>[0];
};
function AccountsTable({ result }: AccountsTableProps) {
  const [sort, setSort] = useState<TableSort | null>(null);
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
        {...(controlled ? { sort, onSortChange: setSort } : {})}
      />
    </>
  );
}

const accountsContent = accountsView.content(result => (
  <AccountsTable result={result} />
));

function App() {
  return (
    <DataApp view={accountsView} summaryViews={[accountsView]}>
      <DataSection content={accountsContent} />
    </DataApp>
  );
}
injectDataAppStyles();
mountDataApp({ app: dataApp, component: App });
