import { defineDataApp } from '@altertable/data-app';
import {
  injectDataAppStyles,
  mountDataApp,
  Grid,
  Button,
  TextContent,
} from '@altertable/data-app-react';
import {
  BarChart,
  ChoicePicker,
  DataWidget,
  SegmentedControl,
  Select,
} from '@altertable/data-app-react/ui';
import {
  createDataClient,
  getDataAppTransport,
  getDataAppNavigation,
} from '@altertable/data-app/client';
import {
  DataSourceError,
  type DataOperations,
} from '@altertable/data-app/contract';
import { useState } from 'react';

injectDataAppStyles();
document.documentElement.setAttribute('data-atbl-appearance', '');
getDataAppTransport()?.supportContentSizing();
type BadChartProps = { broken: boolean };

function BadChart({ broken }: BadChartProps) {
  if (broken) throw new Error('Series requires a numeric value');
  return <div style={{ height: 220 }}>Chart ready</div>;
}
function WidgetRegressions() {
  const [broken, setBroken] = useState(false);
  const [count, setCount] = useState(0);
  return (
    <main style={{ padding: 24 }}>
      <Button onClick={() => setBroken(true)}>Break renderers</Button>
      <Grid columns={2} aria-label="Widget grid">
        <DataWidget title="Spanning widget" style={{ gridColumn: '1 / -1' }}>
          <span>Inline one</span>
          <span>Inline two</span>
        </DataWidget>
        <DataWidget
          title="Narrative"
          description="Static narrative description"
          footer="Static narrative footer"
          reading={{ loading: false, value: 1 }}
          isEmpty={() => false}
          emptyFallback={{ title: 'No narrative' }}
          evidence={{ id: 'narrative', queryNames: ['narrative'] }}
        >
          {() => {
            if (broken) throw new Error('Narrative renderer failed');
            return <TextContent>Narrative ready</TextContent>;
          }}
        </DataWidget>
        <DataWidget
          title="Alternate views"
          reading={{ loading: false, value: [1] }}
          isEmpty={rows => !rows.length}
          emptyFallback={{ title: 'No rows' }}
          evidence={{ id: 'views', queryNames: ['views'] }}
        >
          {() => {
            if (broken) throw new Error('View renderer failed');
            return 'View ready';
          }}
        </DataWidget>
        <DataWidget title={broken ? <BrokenHeading /> : 'Custom heading'}>
          Ready body
        </DataWidget>
      </Grid>
      <Grid columns={3} aria-label="Wrapping grid">
        {['Wrapped one', 'Wrapped two', 'Wrapped three'].map(title => (
          <DataWidget key={title} title={title}>
            Ready
          </DataWidget>
        ))}
      </Grid>
      <Button onClick={() => setCount(count + 1)}>
        Healthy action {count}
      </Button>
    </main>
  );
}
function BrokenHeading(): never {
  throw new Error('Heading renderer failed');
}
function OverflowRegressions() {
  const [broken, setBroken] = useState(false);
  const [hide, setHide] = useState(false);
  return (
    <main style={{ padding: 24 }}>
      <Button onClick={() => setBroken(true)}>Break all widgets</Button>
      <Button onClick={() => setHide(true)}>Hide first 30 widgets</Button>
      {Array.from({ length: 31 }, (_, index) =>
        !hide || index === 30 ? (
          <DataWidget key={index} title={`Overflow ${index + 1}`}>
            <BadChart broken={broken} />
          </DataWidget>
        ) : null
      )}
    </main>
  );
}
function DataWarnings() {
  const [clean, setClean] = useState(false);
  const [broken, setBroken] = useState(false);
  const items = [
    { id: 'north', label: 'North', value: 4 },
    { id: 'south', label: 'South', value: clean ? 2 : Number.NaN },
  ];
  return (
    <main style={{ padding: 24 }}>
      <Button onClick={() => setClean(true)}>Load clean data</Button>
      <Button onClick={() => setBroken(true)}>Break renderer</Button>
      <Button onClick={() => setBroken(false)}>Load drawable data</Button>
      <DataWidget title="Regional revenue">
        <BarChart items={items} unit="orders" ariaLabel="Revenue by region" />
      </DataWidget>
      <DataWidget title="Other widget">
        <BadChart broken={broken} />
      </DataWidget>
    </main>
  );
}
function PropFallbacks() {
  const [values, setValues] = useState<readonly string[]>(['north', 'north']);
  return (
    <main style={{ padding: 24 }}>
      <ChoicePicker
        label="Region"
        selectionMode="multiple"
        options={[
          { id: 'north', label: 'North' },
          { id: 'south', label: 'South' },
        ]}
        values={values}
        onChange={setValues}
        maxSelected={0}
        emptySelectionLabel="All regions"
      />
      <Select
        label="Sort"
        options={[{ id: 'name', label: 'Name' }]}
        value="removed-sort"
        onChange={() => {}}
      />
      <ChoicePicker
        label="Owner"
        selectionMode="single"
        options={[{ id: 'none', label: 'Unassigned' }]}
        missingOption={{ id: 'none', label: 'No owner' }}
        value="none"
        onChange={() => {}}
      />
      <SegmentedControl
        label="Grain"
        options={[
          { id: 'day', label: 'Day' },
          { id: 'day', label: 'Daily' },
          { id: 'week', label: 'Week' },
        ]}
        value="day"
        onChange={() => {}}
      />
    </main>
  );
}
function AppCrash() {
  const [crashed, setCrashed] = useState(false);
  if (crashed) throw new Error('App root crashed');
  return <Button onClick={() => setCrashed(true)}>Crash app</Button>;
}
function App() {
  const params = new URLSearchParams(getDataAppNavigation()!.snapshot().search);
  const fixedWidth = params.has('fixed-width');
  const [broken, setBroken] = useState(false);
  const [showFailed, setShowFailed] = useState(true);
  const [count, setCount] = useState(0);
  if (params.get('scenario') === 'boundaries') return <WidgetRegressions />;
  if (params.get('scenario') === 'overflow') return <OverflowRegressions />;
  if (params.get('scenario') === 'data-warnings') return <DataWarnings />;
  if (params.get('scenario') === 'prop-fallbacks') return <PropFallbacks />;
  if (params.get('scenario') === 'app-crash') return <AppCrash />;
  return (
    <main style={{ padding: 24 }}>
      <header style={{ marginBottom: 24 }}>
        <h1
          style={{
            margin: 0,
            fontSize: 24,
            fontWeight: 650,
            letterSpacing: '-.035em',
          }}
        >
          Revenue overview
        </h1>
        <p
          style={{
            margin: '6px 0 0',
            color: 'var(--atbl-muted)',
            fontSize: 13,
          }}
        >
          October 2026 · All regions
        </p>
      </header>
      <Button
        onClick={() => {
          function operation(name: string) {
            return {
              input: (_value: unknown) => ({}),
              checks: [{}] as const,
              queries: { [name]: { statement: 'SELECT broken_column' } },
              policy: { maxQueryRows: 10, maxDurationMs: 1000 },
              run: async ({
                lakehouse,
                signal,
              }: Parameters<DataOperations[string]['run']>[0]) =>
                lakehouse.queryAllById(name, {
                  limit: 10,
                  signal,
                }),
            };
          }
          const operations = {
            revenue: operation('revenue'),
            retention: operation('retention'),
          };
          const client = createDataClient({
            operations,
            lakehouse: {
              queryAllById: async () => {
                throw new DataSourceError('query_rejected', 400);
              },
            },
          });
          void client.query('revenue', {}).catch(() => {});
          void client.query('retention', {}).catch(() => {});
          setBroken(true);
        }}
      >
        Break widgets
      </Button>
      <Button onClick={() => setShowFailed(false)}>Hide failed widgets</Button>
      <Grid columns={2}>
        {showFailed && (
          <>
            {' '}
            <DataWidget
              title="Revenue"
              description="Monthly revenue by channel"
              footer={
                <span style={{ fontSize: 12, color: 'var(--atbl-muted)' }}>
                  USD · Updated today
                </span>
              }
              style={fixedWidth ? { width: 260, maxWidth: '100%' } : undefined}
            >
              <BadChart broken={broken} />
            </DataWidget>
            <DataWidget
              title="Retention"
              description="Returning customer cohorts"
            >
              <BadChart broken={broken} />
            </DataWidget>
          </>
        )}
        <DataWidget title="Healthy content">
          <Button onClick={() => setCount(count + 1)}>
            Healthy clicks {count}
          </Button>
        </DataWidget>
      </Grid>
      <TextContent>
        <p>Neighbor below the widgets</p>
      </TextContent>
    </main>
  );
}
document.documentElement.setAttribute('data-atbl-theme', 'light');
getDataAppTransport()?.subscribe(state => {
  const theme =
    (state as { presentation?: { theme?: string } }).presentation?.theme ??
    'light';
  document.documentElement.setAttribute('data-atbl-theme', theme);
});
const dataApp = defineDataApp({
  title: 'Diagnostic app',
  description: 'Exercise diagnostic recovery.',
  scope: { organization: 'test', environment: 'test' },
  queries: {},
});
mountDataApp({ app: dataApp, component: App });
