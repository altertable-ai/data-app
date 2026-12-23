import { execFileSync } from 'node:child_process';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { afterAll, beforeAll, expect, test } from 'vitest';

import { checkout } from '@/tests/release/checkout';

let upgradeDataApp: typeof import('@altertable/data-app-upgrade').upgradeDataApp;
let root: string;
const target = { fromVersion: '0.84.0', toVersion: '0.85.0' };

// Exercise the published entry before Release Please adds the new changelog heading.
beforeAll(async () => {
  root = await checkout();
  const directory = join(root, 'packages/data-app-upgrade');
  const manifest = join(directory, 'package.json');
  const changelog = join(root, 'CHANGELOG.md');
  const releases = await readFile(changelog, 'utf8');
  if (!releases.includes('## [0.85.0]')) {
    await writeFile(
      changelog,
      '## [0.85.0]\n\n### BREAKING CHANGES\n\n' + releases
    );
    await writeFile(
      manifest,
      JSON.stringify({
        ...JSON.parse(await readFile(manifest, 'utf8')),
        version: '0.85.0',
      })
    );
  }
  execFileSync('bun', [join(root, 'scripts/build.ts'), 'data-app-upgrade'], {
    cwd: root,
  });
  ({ upgradeDataApp } = await import(
    pathToFileURL(join(directory, 'dist/index.js')).href
  ));
});

afterAll(async () => {
  if (root) await rm(root, { recursive: true, force: true });
});

test('the 0.85.0 upgrade removes story-only code and flags shared code and host actions', () => {
  const options = { fromVersion: '0.81.0', toVersion: '0.85.0' };
  const source = `import { DataApp as Report, createDataHooks as createHooks } from '@altertable/data-app-react';
const { defineView: makeView } = createHooks(client);
const view = makeView({ operation: 'sales', dataContext });
const total = view.finding({
  id: 'total',
  evidence: sales,
  present: snapshot => ({ headline: 'Total sales', visual: <Chart source={snapshot} /> }),
});
const page = <Report view={view} story={[total]} datasets={[sales]}><Dashboard /></Report>;`;
  const result = upgradeDataApp({ ...options, source });
  expect(result.source)
    .toBe(`import { DataApp as Report, createDataHooks as createHooks } from '@altertable/data-app-react';
const { defineView: makeView } = createHooks(client);
const view = makeView({ operation: 'sales', dataContext });
const page = <Report view={view} datasets={[sales]}><Dashboard /></Report>;`);
  expect(result.migrationGuides.at(-1)).toBe('0.85.0');
  expect(result.steps.filter(step => step.status !== 'unchanged')).toEqual([
    { id: 'remove-stories', version: '0.85.0', status: 'applied' },
  ]);
  expect(upgradeDataApp({ ...options, source: result.source }).source).toBe(
    result.source
  );
  const shared = upgradeDataApp({
    ...options,
    source:
      source +
      `
export { total };
host.runAction({ type: 'presentStory' });`,
  });
  expect(shared.source).toContain('const total = view.finding(');
  expect(
    shared.steps
      .filter(step => step.status === 'review_required')
      .map(step => step.id)
  ).toEqual(['remaining-story-usage', 'story-host-actions']);
  const custom = `import { DataApp } from '@altertable/data-app-react';
function Other(DataApp) { return <DataApp story={[]} />; }`;
  expect(upgradeDataApp({ ...options, source: custom }).source).toBe(custom);
  const callback = `import { DataApp } from '@altertable/data-app-react';
const report = <DataApp view={view} story={source => render(source)} />;
const custom = <Article story={[]} />;`;
  expect(upgradeDataApp({ ...options, source: callback }).source).toBe(
    callback.replace(' story={source => render(source)}', '')
  );
  const previous = upgradeDataApp({
    ...options,
    source,
    toVersion: '0.84.0',
  });
  expect(previous.source).toBe(source);
  expect(previous.steps).toContainEqual(
    expect.objectContaining({
      id: 'declared-story-findings',
      status: 'review_required',
    })
  );
});

test('only removes inline findings from SDK views with an unambiguous binding', () => {
  const setup = `import { DataApp, createDataHooks } from '@altertable/data-app-react';
const hooks = createDataHooks(client);
const view = hooks.defineView({ operation: 'sales', dataContext });`;
  const page = `<DataApp view={view} story={[view.finding({ id: 'total', evidence: sales, present })]} />`;
  const result = upgradeDataApp({
    ...target,
    source: `${setup}\nconst page = ${page};`,
  });
  expect(result.source).toBe(`${setup}\nconst page = <DataApp view={view} />;`);
  const shadowed = `${setup}\nfunction Page(view) { return ${page}; }`;
  expect(upgradeDataApp({ ...target, source: shadowed }).source).toBe(shadowed);
});

test.each(['named', 'inline'])(
  'preserves %s calls to a custom finding method with side effects',
  kind => {
    const call = "registry.finding({ id: 'retain-my-audit' })";
    const source = `import { DataApp } from '@altertable/data-app-react';
const registry = {
  finding(definition) { audit.push(definition.id); return definition; }
};
${kind === 'named' ? `const onlyStory = ${call};` : ''}
const page = <DataApp view={view} story={[${kind === 'named' ? 'onlyStory' : call}]} />;`;
    const result = upgradeDataApp({ ...target, source });
    expect(result.source).toBe(source);
    expect(result.steps).toContainEqual(
      expect.objectContaining({
        id: 'remaining-story-usage',
        status: 'review_required',
      })
    );
  }
);

test('flags the removed fifth DataAppProps argument, including nested types', () => {
  const source = `import type { DataAppProps as Props } from '@altertable/data-app-react';
type Page = Props<Record<string, number>, Input, [], [typeof sales], [typeof total]>;`;
  const result = upgradeDataApp({ ...target, source });
  expect(result.source).toBe(source);
  expect(result.steps).toContainEqual(
    expect.objectContaining({
      id: 'remaining-story-usage',
      status: 'review_required',
      message: expect.stringContaining('fifth'),
    })
  );
});

test('keeps current SDK types and charts imported from other modules', () => {
  const source = `import type * as SDK from '@altertable/data-app-react';
import { PieChart } from './custom';
import Breakdown from './parts';
type Page = SDK.DataAppProps<Record<string, number>, Input, [], [typeof sales]>;
const charts = <><PieChart items={rows} /><Breakdown items={parts} /></>;`;
  const result = upgradeDataApp({ ...target, source });
  expect(result.steps.filter(step => step.status !== 'unchanged')).toEqual([]);
});

test.each([
  [
    "import { Breakdown as Parts } from '@altertable/data-app-react';",
    'Breakdown',
  ],
  [
    "import type { PieChartItem, ScatterChartItem } from '@altertable/data-app-react/ui';",
    'row',
  ],
  [
    `import { PieChart as Pie } from '@altertable/data-app-react/ui';
const pie = <Pie ariaLabel="Orders" items={orders} unit="orders" />;`,
    'rows',
  ],
  [
    `import { ScatterChart } from '@altertable/data-app-react/ui';
const chart = <ScatterChart items={points} xLabel="Week" yLabel="Total" xUnit="weeks" yUnit="orders" ariaLabel="Totals" />;`,
    'rows',
  ],
  [
    `import { Breakdown } from '@altertable/data-app-react/ui';
const chart = <Breakdown total={100} items={parts} />;`,
    'ariaLabel',
  ],
  [
    `import { FunnelChart } from '@altertable/data-app-react/ui';
const chart = <FunnelChart steps={steps} series={series} formatValue={formatCount} />;`,
    'valueFormat',
  ],
  [
    `import { RetentionChart } from '@altertable/data-app-react/ui';
const chart = <RetentionChart series={series} formatValue={formatCount} />;`,
    'valueFormat',
  ],
  [
    `import { JourneyChart } from '@altertable/data-app-react/ui';
const chart = <JourneyChart paths={paths} formatValue={formatCount} />;`,
    'valueFormat',
  ],
  [
    `import { ScatterChart } from '@altertable/data-app-react/ui';
const chart = <ScatterChart formatY={percent} />;`,
    'yFormat',
  ],
  [
    `import { ComposedChart } from '@altertable/data-app-react/ui';
const chart = <ComposedChart data={rows} ariaLabel="Sales" layout="vertical" />;`,
    'ComposedChart',
  ],
  [
    `import { ComposedChart } from '@altertable/data-app-react/ui';
const chart = <ComposedChart.Bar dataKey="count"><ComposedChart.Cell fill="red" /></ComposedChart.Bar>;`,
    'ComposedChart',
  ],
  [
    `import { ComposedChart as Plot } from '@altertable/data-app-react/ui';
const chart = <Plot ariaLabel="Sales" data={rows}>
  <Plot.XAxis dataKey="day" />
  <Plot.ReferenceArea y1={10} y2={20} />
  <Plot.Line dataKey="sales" />
</Plot>;`,
    'ComposedChart',
  ],
  [
    `import { ComposedChart } from '@altertable/data-app-react/ui';
const chart = <ComposedChart.ReferenceLine segment={[{x:1,y:2},{x:2,y:4}]} />;`,
    'ReferenceLine',
  ],
  [
    `import { ComposedChart } from '@altertable/data-app-react/ui';
const chart = <ComposedChart.YAxis domain={[0, 100]} />;`,
    'ComposedChart',
  ],
  [
    `import { ComposedChart } from '@altertable/data-app-react/ui';
const chart = <ComposedChart.Tooltip content={renderDetails} />;`,
    'ComposedChart',
  ],
  [
    `import { ComposedChart } from '@altertable/data-app-react/ui';
const chart = <ComposedChart.Tooltip axisId="date" />;`,
    'ComposedChart',
  ],
  ["import { ReferenceArea } from 'recharts';", 'Recharts'],
])('flags legacy charts without rewriting %s', (source, hint) => {
  const result = upgradeDataApp({ ...target, source });
  expect(result.source).toBe(source);
  expect(result.steps).toContainEqual(
    expect.objectContaining({
      version: target.toVersion,
      status: 'review_required',
      message: expect.stringContaining(hint),
    })
  );
});

test('leaves charts the app declares itself alone', () => {
  const source = `function Breakdown({ items }) { return items.length; }
const parts = <Breakdown items={rows} formatValue={formatCount} />;`;
  const result = upgradeDataApp({ ...target, source });
  expect(result.steps.filter(step => step.status !== 'unchanged')).toEqual([]);
});

test('keeps supported UI chart imports, parts and unrelated items props', () => {
  const source = `import { Breakdown, ComposedChart, PieChart } from '@altertable/data-app-react/ui';
const charts = <>
  <Breakdown ariaLabel="Sales" rows={rows} total={100} id="id" label="label" value="value" />
  <PieChart ariaLabel="Sales" unit="orders" rows={rows} id="id" label="label" value="value" valueFormat={formatCount} />
  <ComposedChart ariaLabel="Sales" data={rows}><ComposedChart.Line dataKey="sales" /><ComposedChart.ReferenceLine y={42} /><ComposedChart.Tooltip /></ComposedChart>
  <List items={rows} formatValue={formatCount} />
</>;`;
  const result = upgradeDataApp({ ...target, source });
  expect(result.steps.filter(step => step.status !== 'unchanged')).toEqual([]);
});
