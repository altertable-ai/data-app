// `compiler-messages.test.ts` checks that each error reports the text after its directive.
import { defineDataApp } from '@altertable/data-app';
import {
  Button,
  createDataContext,
  createDataHooks,
} from '@altertable/data-app-react';
import { AboutData, HelpPopover } from '@altertable/data-app-react/ui';
import { createDataClient } from '@altertable/data-app/client';
import {
  choiceFilter,
  displayChoice,
  multiChoiceFilter,
} from '@altertable/data-app/contract';
import type { ReactElement } from 'react';

// @ts-expect-error Declare at least one option.
choiceFilter({ key: 'region', options: [], defaultValue: 'all' });
// @ts-expect-error Declare at least one option.
displayChoice({ key: 'breakdown', options: [], defaultValue: 'all' });
// @ts-expect-error Declare at least one option.
multiChoiceFilter({ key: 'regions', options: [] });

const identity = {
  title: 'Orders',
  description: 'Explore orders.',
  scope: { organization: 'demo', environment: 'test' },
};
defineDataApp({
  ...identity,
  queries: {
    orders: {
      statement: 'SELECT 1',
      params: {},
      // @ts-expect-error Declare at least one projection: one per column the SQL returns.
      projections: {},
    },
  },
});

const app = defineDataApp({
  ...identity,
  queries: {
    orders: {
      statement: 'SELECT count(*) AS orders FROM orders',
      params: {},
      projections: { orders: { type: 'number' } },
    },
  },
});
const policy = { maxQueryRows: 10 };
app.defineOperation({
  policy,
  async run({ query }) {
    // @ts-expect-error A query limit must be a positive integer.
    await query('orders', {}, { limit: 0 });
    // @ts-expect-error A query limit must be a positive integer.
    await query('orders', {}, { limit: -1 });
    // @ts-expect-error A query limit must be a positive integer.
    await query('orders', {}, { limit: 1.5 });
    return query('orders', {}, { limit: 1 });
  },
});

const orders = app.defineOperation({
  policy,
  async run({ query }) {
    return (await query('orders')).rows;
  },
});
const order = app.defineOperation({
  policy,
  input: (value: unknown) => ({ id: String(value) }),
  checks: [{ id: '1' }],
  async run({ query }) {
    return (await query('orders')).rows;
  },
});
const dataContext = createDataContext(app.queryNames)({
  description: 'Orders',
  glossary: { orders: { term: 'Orders', definition: 'All orders.' } },
});
const { defineDetailView, defineView } = createDataHooks(
  createDataClient({ operations: { orders, order } })
);
const ordersView = defineView({ dataContext, operation: 'orders' });
ordersView.dataset({
  name: 'Orders',
  // @ts-expect-error Declare at least one column.
  columns: {},
  rowKey: row => row.orders,
  evidence: { id: 'orders', glossaryIds: ['orders'] },
});

const metric = {
  id: 'orders',
  glossaryId: 'orders',
  format: { kind: 'count' },
} as const;
// @ts-expect-error Omit `previous`, or use a view whose operation has a date filter with comparison.
ordersView.metric(metric, rows => ({ current: rows.length, previous: 1 }));
const orderView = defineDetailView({
  id: 'order',
  title: 'Order',
  operation: 'order',
  dataContext,
  parseInput: order.input,
  describeInput: input => input.id,
});
// @ts-expect-error Omit `previous`, or use a view whose operation has a date filter with comparison.
orderView.metric(metric, rows => ({ current: rows.length, previous: 1 }));

// An icon is not text, so an icon button names itself explicitly.
// @ts-expect-error Name an icon button with aria-label or aria-labelledby.
Button({ size: 'icon', children: null });

// A text trigger is its own name, so a separate label would replace what users see.
declare const maybeText: string | ReactElement;
HelpPopover({
  trigger: maybeText,
  // @ts-expect-error Omit triggerLabel: a text trigger is named by its text.
  triggerLabel: 'More',
  label: 'Details',
  children: null,
});

HelpPopover({
  trigger: 'Details',
  // @ts-expect-error Omit triggerLabel: a text trigger is named by its text.
  triggerLabel: 'More',
  label: 'Details',
  children: null,
});

declare const richTitle: ReactElement;
// Icon-only triggers need distinct names, which a non-text title cannot give.
// @ts-expect-error Name an icon-only trigger with a non-text title using aria-label.
AboutData({ iconOnly: true, title: richTitle });
AboutData({
  iconOnly: true,
  title: richTitle,
  'aria-label': 'Explore revenue',
});
AboutData({ iconOnly: true, title: 'Revenue' });
