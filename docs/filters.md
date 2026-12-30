# Filters and display options

Declare each filter once as a constant and list it in `filters` on every
operation that reads it. Everything else derives from that list: input
validation, checks, the view's period and scope, and the controls `<DataApp>`
renders. Import filters from `@altertable/data-app/contract`.

## Declare filters on operations

This sample-count example shares one fixed group choice across operations:

```tsx
import { choiceFilter } from '@altertable/data-app/contract';

// ... dataApp, sampleDataContext, and section contents
const groupName = choiceFilter({
  key: 'group',
  label: 'Group',
  defaultValue: 'all',
  options: [
    { id: 'all', label: 'All groups' },
    { id: 'Alpha', label: 'Alpha' },
    { id: 'Beta', label: 'Beta' },
  ],
});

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
  // ... sampleTotal reads the same { groupName }
});
const { defineView } = createDataHooks(operations.createDataClient());
const sampleCountsView = defineView({
  dataContext: sampleDataContext,
  operation: 'sampleCountsByGroup',
  emptyFallback: { title: 'No matching groups' },
});

function App() {
  return (
    <DataApp view={sampleCountsView}>
      <DataSection content={countsContent} />
    </DataApp>
  );
}
```

- Reuse the same constant on every operation that reads it; two filters with one
  name, or one URL key, fail.
- Give a choice its unrestricted option, such as `all`, and handle that ID in
  the query: `WHERE $groupName = 'all' OR group_name = $groupName`.
- Omit `filters` for an operation without inputs.
- A detail operation that also needs its own fields, such as a record ID, keeps
  `filters` for the scope and adds `input` and `checks` for those fields only.
- The view's scope reads like “Mar 1–7, 2026 UTC · group Alpha” or “all data”.
  Pass `describeInput` only for different copy.
- For free-text search, follow [Search](#search).

## Read filter values

`run(context, input)` receives one field per declared filter:

| Filter                                                 | Input value                                    |
| ------------------------------------------------------ | ---------------------------------------------- |
| `searchFilter()`                                       | `string`, at most `maxLength` (200 by default) |
| `choiceFilter()`, `displayChoice()`                    | Selected option ID                             |
| `multiChoiceFilter()`                                  | Selected option IDs                            |
| `dimensionFilter()`, `facetFilter()`, source dimension | `DimensionSelection`                           |
| `numberFilter()`, `booleanFilter()`                    | `NumberSelection`, `BooleanSelection`          |
| `dateTimeRangeFilter()`                                | `{ range, comparison }` of resolved dates      |

Pass values to declared query parameters; never interpolate them into SQL. Bind
date filter bounds as [separate parameters](contract.md#bind-date-ranges).
For a single-value choice, bind its selected ID as a string:

```ts
// ... in defineDataApp({ queries })
revenueByCampaign: {
  statement: `SELECT o.campaign, sum(o.amount) AS revenue
    FROM demo.orders o JOIN demo.customers c ON c.id = o.customer_id
    WHERE c.country = $country
    GROUP BY o.campaign`,
  params: { country: { type: 'string' } },
  projections: { campaign: { type: 'string' }, revenue: { type: 'number' } },
},
// ... in the operation: query('revenueByCampaign', { country: input.country })
```

A dimension selection binds to a `{ type: 'dimension', valueType: 'string' }`
parameter as JSON, such as `{"kind":"include","values":["FR"],"missing":false}`,
where `kind` is `all`, `include`, or `exclude`. Pass the selection that `run()`
receives as it is; `query()` converts it. One predicate covers every selection:

```sql
WHERE json_extract_string($country, '$.kind') = 'all'
  OR coalesce(
    list_contains(json_extract_string($country, '$.values[*]'), c.country),
    CAST(json_extract($country, '$.missing') AS BOOLEAN)
  ) = (json_extract_string($country, '$.kind') = 'include')
```

Number and boolean selections also support `{ kind: 'all' }`. Offer only
predicates the registered query supports.

## Search

Declare one `searchFilter()` to find records by name, such as customers or
campaigns. Start its `label` with “Search”, such as “Search customers”; the
field shows it as a placeholder. Narrow by attributes with choice or dimension
filters, not more searches.

```ts
import { searchFilter } from '@altertable/data-app/contract';

const search = searchFilter({ key: 'q', label: 'Search customers' });

// ... in defineDataApp({ queries })
customers: {
  statement: `SELECT id, name, plan, arr FROM crm.customers
    WHERE $search = ''
      OR contains(lower(name), lower($search))
      OR id = $search
    ORDER BY arr DESC
    LIMIT 200`,
  params: { search: { type: 'string', defaultValue: '' } },
  projections: {
    id: { type: 'string' },
    name: { type: 'string' },
    plan: { type: 'string' },
    arr: { type: 'number' },
  },
},
```

Read the search in the operation that every widget of the view reads, so
metrics, charts, and the table describe the same records. Put a widget that
ignores the search, such as a company-wide total, in another view.

The page updates when people press Enter or empty the field, not while they
type. Meanwhile, the first search suggests matching values of the app's
choice, multi-choice, and dimension filters, such as a country; picking one
applies that filter. Its placeholder then reads “Search or filter customers”.
Pass `showSearchSuggestions={false}` to `<DataApp>` to turn suggestions off.

Name the matches in `describeInput`; the field shows it alongside. Suggest
checking the spelling in `emptyFallback`:

```ts
// ... defineView from createDataHooks(), and dataContext
const customersView = defineView({
  operation: 'customers',
  dataContext,
  describeInput: input =>
    input.search ? `Customers matching “${input.search}”` : 'All customers',
  emptyFallback: {
    title: 'No matching customers',
    description: 'Check the spelling or clear the search.',
  },
});
```

Open a record from its table row with a detail action. When a table already
holds every row, use its `search` prop instead of a filter.

## Categorical dimensions

For source-backed members, use `dataApp.defineDimension()`:

```ts
// ... dataApp with its registered groups query
const group = dataApp.defineDimension({
  key: 'group',
  label: 'Group',
  valueType: 'string',
  selectionMode: 'multiple',
  source: { query: 'groups' },
});
```

Declare the source query in `defineDataApp()` with a nullable `member` parameter
matching `valueType`. Its nonnullable projections are `value` (same type),
`label` (string), and optional `count` (number). Null requests options; a selected
member requests exact lookup. Other parameters need defaults:

```sql
SELECT DISTINCT group_name AS value, group_name AS label
FROM sample_counts
WHERE ($member IS NULL OR group_name = $member)
ORDER BY label
```

Options have 60 seconds to load. Set `source.maxDurationMs` to stop sooner.

Operations reading `group` check selected members against this query before
`run()`. Use `dimensionFilter()` when options are known constants:

```ts
const group = dimensionFilter({
  key: 'group',
  label: 'Group',
  valueType: 'string',
  selectionMode: 'multiple',
  options: [
    { value: 'Alpha', label: 'Alpha' },
    { value: 'Beta', label: 'Beta' },
  ],
});
```

Set `defaultValue` to start from a narrower selection, such as
`{ kind: 'include', members: [{ kind: 'value', value: 'paid' }] }`; clearing
filters still returns to every member.

No selection means every member. Enable `allowExclusion` and `allowMissing` only
when the query handles them. Use `multiChoiceFilter()` for fixed multiselect
choices; empty means no choices, unlike an unrestricted dimension.

## Facet filters

Use `facetFilter()` only when options must follow other selections:

```ts
// ... period filter
const group = facetFilter({
  key: 'group',
  label: 'Group',
  valueType: 'string',
  selectionMode: 'multiple',
  options: 'groupOptions',
});
const operations = {
  groupOptions: dataApp.defineOperation({
    filters: { period },
    // ... policy, and run() returning DimensionOption[] for the period
  }),
  groupCounts: dataApp.defineOperation({
    filters: { period, group },
    // ... policy and run()
  }),
};
```

- `options` names a registered operation. Its filters decide what narrows the
  options: here, changing `period` reloads them.
- Return `{ value, label, count? }[]` from `run()`, at most 200 values. The picker
  shows `count` beside each option.
- The server checks a facet selection's shape, not its members; use a source
  dimension when unknown members must be rejected.

## Display choices and breakdowns

Use `displayChoice()` for a choice that changes how results are shown rather
than which data is included. List it on the operation, which receives the
selected ID and groups its results accordingly:

```ts
const countsBy = displayChoice({
  key: 'counts-by',
  label: 'Counts breakdown',
  defaultValue: 'group',
  options: [
    { id: 'group', label: 'Group' },
    { id: 'country', label: 'Country' },
  ],
  presentation: { control: 'widget' },
});
// ... sampleCountsByGroup declares filters: { groupName, countsBy }
```

Pass `view.breakdown('countsBy')` to `<VisualizationWidget breakdown>`. Without
`control: 'widget'`, the choice renders in the toolbar's display options. Use one
choice per independently controlled chart. Use
`presentation.prominence: 'secondary'` for less frequent filters.

## Date ranges

Use one `dateTimeRangeFilter()` per operation. It sets the view's reporting
period, time zone, and metric comparisons:

```ts
import {
  dateTimeRangeFilter,
  dateTimeRangePresets,
  queryDateTimeRangeParams,
} from '@altertable/data-app/contract';

const periodFilter = dateTimeRangeFilter({
  key: 'period',
  defaultValue: '30d',
  maxRangeDays: 90,
  comparison: 'off',
  presets: dateTimeRangePresets.analytics,
});
const dailyCounts = dataApp.defineOperation({
  filters: { period: periodFilter, groupName },
  policy: { maxQueryRows: 100 },
  async run({ query }, { period, groupName }) {
    const current = await query('dailyCounts', {
      ...queryDateTimeRangeParams(periodFilter, period, 'period').current,
      groupName,
    });
    // ... use .comparison for the previous period when selected
    return current.rows;
  },
});
```

- `run()` receives `{ range, comparison }` with resolved dates. Ranges include
  `from` and exclude `to`: September 24–30 queries `2026-09-24T00:00:00Z`
  through `2026-10-01T00:00:00Z`. Bind them as
  [separate parameters](contract.md#bind-date-ranges).
- A range that runs past now ends at now: today picked in the calendar queries
  midnight through the current time.
- `comparison: 'off'` or `'on'` offers the previous-period toggle, starting in
  that state. `period.comparison` is the same window one selected length
  earlier, such as yesterday through the same time, while the toggle is on, and
  `null` otherwise. Omit `comparison` for no toggle.
- `defaultValue` and presets take range text such as `'24h'`, `'7d'`, `'MTD'`,
  `'previous month'`, or `'Q3 2026'`, or `{ from, to }`.
  `dateTimeRangePresets.analytics` covers days to a year;
  `dateTimeRangePresets.monitoring` covers minutes to 24 hours.
- `presets` mixes range text, labeled ranges, and groups. Add a label only when
  it says more than the dates, and a group for ranges found in the data:

  ```ts
  presets: [
    { label: 'Busiest days', presets: ['Dec 11 2026', 'Dec 12 2026'] },
    { label: 'Launch week', range: 'Dec 10 2026 to Dec 15 2026' },
    ...dateTimeRangePresets.analytics,
  ];
  ```

- Relative ranges such as `'7d'` resolve in `timeZone`, UTC by default.
- `minDate`, `maxDate`, and `maxRangeDays` limit what readers can pick.
  Coverage runs through now; set `completeDays: true` to end it yesterday when
  the source loads whole days. `'30d'` and `'MTD'` then run past coverage, so
  declare a default and presets that end yesterday, such as
  `'30 days ago to yesterday'`.

## Exclusion, clear, and reset

Clear removes filter predicates and returns dates to defaults, preserving search
and display choices. `resetAll()` restores all defaults. Filters apply immediately;
use app-owned drafts only when the task needs Apply/Cancel.

Filter keys cannot start with `_`: the runtime owns those keys for inspection,
navigation, and focused widgets.
