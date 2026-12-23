import { defineDataApp } from '@altertable/data-app';
import {
  DateTimeRangePicker,
  Button,
  createDataHooks,
  createDataContext,
  DataApp,
  DataSection,
  TextWidget,
  mountDataApp,
  injectDataAppStyles,
  useDateFormatting,
} from '@altertable/data-app-react';
import { useAppFilters } from '@altertable/data-app-react/ui';
import { createDataClient } from '@altertable/data-app/client';
import {
  dateTimeRangeFilter,
  dateTimeRangePresets,
  serializeDateTimeRange,
  type DateTimeRange,
} from '@altertable/data-app/contract';
import { useState } from 'react';

const app = defineDataApp({
  title: 'Datetime exploration',
  dateFormatting: {
    locale: new URLSearchParams(location.search).get('locale') ?? 'en-US',
  },
  description: 'Explore a datetime range.',
  scope: { organization: 'test', environment: 'test' },
  queries: {
    events: {
      statement: 'SELECT $period AS selection',
      params: { period: { type: 'dateTimeRange' } },
      projections: { selection: { type: 'string' } },
    },
  },
});
const presetMenu = new URLSearchParams(location.search).get('presets');
const search = new URLSearchParams(location.search);
const timeZone = search.get('reportingZone') ?? 'UTC';
const coverage = search.has('policy')
  ? { minDate: '2026-06-01', maxDate: '2026-07-01', maxRangeDays: 7 }
  : undefined;
const presets =
  presetMenu === 'analytics'
    ? [
        ...dateTimeRangePresets.analytics,
        {
          label: 'Launch window',
          range: {
            from: new Date('2026-01-01T00:00:00.000Z'),
            to: new Date('2026-01-03T00:00:00.000Z'),
          },
        },
      ]
    : presetMenu === 'monitoring'
      ? dateTimeRangePresets.monitoring
      : presetMenu === 'grouped'
        ? [
            {
              label: 'Busiest days',
              presets: [
                'Jul 1 2026',
                { label: 'Launch day', range: 'Jun 11 2026' },
              ],
            },
            '7d',
            'MTD',
            'previous month',
            { label: 'Misspelled', range: 'fortnihgt' },
          ]
        : presetMenu === 'empty'
          ? []
          : undefined;
const period = dateTimeRangeFilter({
  key: 'period',
  defaultValue: coverage
    ? {
        from: new Date('2026-06-28T00:00:00Z'),
        to: new Date('2026-07-02T00:00:00Z'),
      }
    : '7d',
  ...coverage,
  timeZone,
  presets,
});
const events = app.defineOperation({
  filters: { period },
  policy: { maxQueryRows: 1, maxDurationMs: 1000 },
  async run({ query }, input) {
    return (await query('events', { period: input.period.range })).rows;
  },
});
const client = createDataClient({
  operations: { events },
  lakehouse: {
    async queryAllById(queryId, { params }) {
      if (queryId !== 'events') throw new Error('Unknown query ID');
      return { columns: [{ name: 'selection' }], rows: [[params?.period]] };
    },
  },
});
const { defineView } = createDataHooks(client);
const view = defineView({
  dataContext: createDataContext(events.queryNames)({
    description: 'Datetime results',
    glossary: {},
  }),
  operation: 'events',
});
const dataset = view.dataset({
  name: 'Selection',
  select: rows => rows,
  rowKey: () => 'selection',
  columns: { selection: { value: row => row.selection } },
  evidence: { id: 'selection', queryNames: ['events'] },
});
const content = view.content(source => (
  <TextWidget title="Selection" source={source} dataset={dataset}>
    {rows => (
      <>
        <AppliedPeriod />
        <output aria-label="Queried period">{rows[0]?.selection}</output>
      </>
    )}
  </TextWidget>
));

/** The selection keeps relative intent; the query receives it resolved. */
function AppliedPeriod() {
  const { values } = useAppFilters({ period });
  return (
    <output aria-label="Applied period">
      {serializeDateTimeRange(values.period.range)}
    </output>
  );
}
function App() {
  if (new URLSearchParams(location.search).has('disabledReset'))
    return <DisabledResetPicker />;
  if (new URLSearchParams(location.search).has('controls'))
    return <PickerControls />;
  return (
    <DataApp view={view} datasets={[dataset]}>
      <DataSection content={content} />
      <ReportingZone />
    </DataApp>
  );
}
injectDataAppStyles();
mountDataApp({ app, component: App });

function PickerControls() {
  const [value, setValue] = useState<DateTimeRange | null>(null);
  const [live, setLive] = useState(false);
  return (
    <main
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '1rem',
      }}
    >
      <DateTimeRangePicker
        label="Custom period"
        presets={presets}
        value={value}
        maxRangeDays={3}
        liveOption={{
          dateTimeRange: {
            from: {
              anchor: 'RELATIVE_ANCHOR_NOW',
              offset: [{ amount: -15, unit: 'MINUTE' }],
            },
            to: null,
          },
          isLive: live,
        }}
        onChange={(next, isLive) => {
          setValue(next);
          setLive(isLive ?? false);
        }}
      />
      <Button
        onClick={() => {
          setValue(null);
          setLive(false);
        }}
      >
        Clear selection
      </Button>
      <output aria-label="Custom selection">
        {JSON.stringify({ value, live })}
      </output>
    </main>
  );
}

function ReportingZone() {
  const { timeZone } = useDateFormatting();
  return <output aria-label="Reporting timezone">{timeZone}</output>;
}

function DisabledResetPicker() {
  const [disabled, setDisabled] = useState(true);
  const [resets, setResets] = useState(0);
  return (
    <main>
      <DateTimeRangePicker
        label="Disabled reset period"
        value={{
          from: new Date('2026-07-01T00:00:00Z'),
          to: new Date('2026-07-02T00:00:00Z'),
        }}
        onChange={() => {}}
        disabled={disabled}
        isDefault={false}
        onReset={() => setResets(count => count + 1)}
      />
      <Button onClick={() => setDisabled(value => !value)}>
        Toggle disabled
      </Button>
      <output aria-label="Reset count">{resets}</output>
    </main>
  );
}
