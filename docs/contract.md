# Queries and operations

Keep the starter's `defineDataApp()` declaration and operation registry. Declare
named SQL queries with typed `params` and `projections`; execute them through
`dataApp.defineOperation()`. Give independent results separate queries and
operations; widgets showing the same rows or related metrics from one summary
may share a result. Use descriptive `lowerCamelCase` query names.

## Execute named queries

This sample-count example illustrates the query contract inside `defineDataApp()`;
adapt the queries in the selected starter to the app's data:

```ts
import { defineDataApp } from '@altertable/data-app';

const dataApp = defineDataApp({
  // ... title, description, and scope
  queries: {
    sampleCountsByGroup: {
      statement: `
WITH sample_counts(group_name, sample_count) AS (VALUES ('Alpha', 2200000), ('Beta', 0))
SELECT group_name, sample_count FROM sample_counts
WHERE $groupName = 'all' OR group_name = $groupName
ORDER BY group_name LIMIT $limit`,
      params: {
        groupName: { type: 'string', defaultValue: 'all' },
        limit: { type: 'number', defaultValue: 10 },
      },
      projections: {
        group_name: { type: 'string' },
        sample_count: { type: 'number' },
      },
    },
  },
});
```

Replace fixture SQL with inspected data, and keep projections in sync with the
SQL. Preserve metric definitions.

## Define operations

An operation lists the [filters](filters.md) it reads. `run()` receives one
field per filter and derives the SQL parameters:

```ts
// ... dataApp, and the groupName filter from filters.md
const operations = dataApp.defineOperations({
  sampleCountsByGroup: dataApp.defineOperation({
    filters: { groupName },
    policy: { maxQueryRows: 10 },
    async run({ query }, { groupName }) {
      const { rows } = await query('sampleCountsByGroup', { groupName });
      return rows.map(row => ({
        groupName: row.group_name,
        sampleCount: row.sample_count,
      }));
    },
  }),
});
```

- **Input**: filters validate it and supply the operation's checks; enforce
  business rules in `run()`. Omit `filters` for an operation without inputs.
- **Own fields**: an operation with fields of its own, such as a detail record
  ID, adds an `input` parser and representative valid `checks` for them; its
  `filters` still parse the scope it reads.
- **Result**: derive it from `query()` rows without duplicate schemas or type
  assertions; clients and views infer its type. It must be JSON-serializable.
- **Limits**: `policy.maxQueryRows` is a positive integer up to 10,000. It also
  caps each `query()` that passes no `limit` of its own.
- **Parameters**: values come from `query()` arguments or declared defaults. The
  statement must use every one it declares, or the lakehouse rejects the query.
  Operations run in the browser, so readers can change any value. Never rely on
  a parameter to restrict data; the host enforces data access.

## Declare query projections

Declare every returned SQL alias with `{ type, nullable? }` and keep its exact
casing. Infer nullability from the schema and SQL, not sampled rows. Update
projections when changing SQL. `query()` converts cells to declared types, so a
`number` projection is already a number; return SQL text and declare `string`
when exact numeric precision matters. Use `parseCount()` only to reject negative
or fractional counts.

Use `dataApp.queryNames` for context and evidence.

## Declare how fresh results must be

Decide `maxAge` for every query you declare. Set it to how often its source data
changes, from `'1m'` to `'1d'`: for example `'5m'` for operations monitoring,
`'1h'` for a table loaded hourly, or `'1d'` for a daily batch. Find the load
schedule when you inspect the data; a table's latest timestamps usually show it.
The host then serves cached results up to that age, pages load faster, and
readers can use Refresh for current data. Omit `maxAge` on every query only when
readers need current data on each load.

```ts
const dataApp = defineDataApp({
  // ... title, description, and scope
  queries: {
    dailyOrders: {
      // ... statement, params, and projections
      maxAge: '1h',
    },
  },
});
```

## Bind date ranges

Bind a date filter's `range` or `comparison` as two string parameters. Cast
them to DuckDB `TIMESTAMP`; include the start and exclude the end:

```ts
const dataApp = defineDataApp({
  // ... title, description, and scope
  queries: {
    dailyOrders: {
      statement: `SELECT CAST(ordered_at AS DATE) AS day, count(*) AS orders
        FROM orders
        WHERE ordered_at >= CAST($period_from AS TIMESTAMP)
          AND ordered_at < CAST($period_to AS TIMESTAMP)
        GROUP BY day ORDER BY day`,
      params: {
        period_from: { type: 'string' },
        period_to: { type: 'string' },
      },
      projections: {
        day: { type: 'string' },
        orders: { type: 'number' },
      },
    },
  },
});
```

In the operation, import `queryDateTimeRangeParams` from
`@altertable/data-app/contract` and call
`query('dailyOrders', queryDateTimeRangeParams(periodFilter, period, 'period').current)`.
This resolves relative bounds when the query runs.

Date filters pass resolved bounds in their `timeZone`, encoded as UTC wall-clock
fields: 4 PM in the reporting zone is 16:00Z. SQL bounds are therefore
timezone-free timestamps; interpret timestamp-with-timezone columns in that same
zone. Coverage and duration limits live on the [date filter](filters.md#date-ranges).
