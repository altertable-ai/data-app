import { spawnSync } from 'node:child_process';

import { describe, expect, test } from 'vitest';

type Call = 'extract' | 'override' | 'upgrade';

// The native parser shares its thread's stack, so a stack overflow aborts the
// whole process. Hosts parse in worker threads, whose default stack is 4 MB.
const script = `
import { Worker } from 'node:worker_threads';
let input = '';
for await (const chunk of process.stdin) input += chunk;
const worker = new Worker(
  \`
  import { parentPort, workerData } from 'node:worker_threads';
  import { extractDataAppManifest, overrideDataAppManifest } from '@altertable/data-app-manifest';
  import { upgradeDataApp } from '@altertable/data-app-upgrade';
  const { call, source } = workerData;
  try {
    const result =
      call === 'extract'
        ? extractDataAppManifest(source)
        : call === 'override'
          ? overrideDataAppManifest(source, { title: 'Renamed' })
          : upgradeDataApp({ source, fromVersion: '0.76.0', toVersion: '0.77.0' });
    parentPort.postMessage({ result });
  } catch (error) {
    parentPort.postMessage({ error: { name: error.name, message: error.message } });
  }
  \`,
  { eval: true, workerData: JSON.parse(input) }
);
worker.on('message', message => {
  console.log(JSON.stringify(message));
  process.exit(0);
});
`;

function runInWorker(call: Call, source: string) {
  const child = spawnSync('node', ['--input-type=module', '-e', script], {
    input: JSON.stringify({ call, source }),
    encoding: 'utf8',
  });
  expect({ status: child.status, signal: child.signal }).toEqual({
    status: 0,
    signal: null,
  });
  return JSON.parse(child.stdout);
}

function appSource(rest = '') {
  return `import { defineDataApp } from '@altertable/data-app';
import { searchVariable } from '@altertable/data-app-react';
export const app = defineDataApp({ title: 'Sales', scope: { organization: 'demo', environment: 'test' }, queries: {} });
${rest}`;
}

function nestedArrays(depth: number) {
  return `export const nested = ${'['.repeat(depth)}${']'.repeat(depth)};`;
}

describe('deeply nested source', () => {
  for (const depth of [5_000, 50_000]) {
    const source = appSource(nestedArrays(depth));

    test(`extraction reports ${depth} nested arrays`, () => {
      const { result } = runInWorker('extract', source);
      expect(result.manifest).toBeNull();
      expect(result.diagnostics).toEqual([
        expect.objectContaining({
          code: 'syntax',
          message: 'The source nests too deeply to parse.',
        }),
      ]);
    });

    test(`override reports ${depth} nested arrays`, () => {
      const { result } = runInWorker('override', source);
      expect(result.source).toBeNull();
      expect(result.diagnostics).toEqual([
        expect.objectContaining({ code: 'syntax' }),
      ]);
    });

    test(`upgrade throws a RangeError for ${depth} nested arrays`, () => {
      expect(runInWorker('upgrade', source)).toEqual({
        error: {
          name: 'RangeError',
          message: expect.stringContaining('nests too deeply'),
        },
      });
    });
  }

  test('skips brackets in strings, comments, templates, and regular expressions', () => {
    const brackets = '[('.repeat(5_000);
    const source = appSource(`
// ${brackets}
/* ${brackets} */
export const text = '${brackets}' + "${brackets}" + \`${brackets}\`;
export const pattern = /\\[${'\\('.repeat(5_000)}/;
`);
    const { result } = runInWorker('extract', source);
    expect(result.diagnostics).toEqual([]);
    expect(result.manifest).toMatchObject({ title: 'Sales' });
  });

  test('reads realistically nested apps', () => {
    let tree = '<span>{row.label}</span>';
    for (let depth = 0; depth < 40; depth++)
      tree = `<div className="level-${depth}">{rows.map(row => row.visible ? (${tree}) : null)}</div>`;
    const config = `${'{ child: '.repeat(60)}'leaf'${' }'.repeat(60)}`;
    const source = `import { defineDataApp } from '@altertable/data-app';
import { searchVariable } from '@altertable/data-app-react';
type Generic<T> = T extends Array<infer U> ? Map<string, Record<string, U[]>> : never;
const format = <T,>(value: T) => \`\${value}\`;
export const app = defineDataApp({
  title: 'Sales',
  scope: { organization: 'demo', environment: 'test' },
  queries: {},
  settings: ${config},
});
export function Tree({ rows }: { rows: { label: string; visible: boolean }[] }) {
  return ${tree};
}
`;
    const extracted = runInWorker('extract', source).result;
    expect(extracted.diagnostics).toEqual([]);
    expect(JSON.stringify(extracted.manifest.settings)).toContain('leaf');

    const overridden = runInWorker('override', source).result;
    expect(overridden.diagnostics).toEqual([]);
    expect(overridden.source).toContain("title: 'Renamed'");

    const upgraded = runInWorker('upgrade', source).result;
    expect(upgraded.source).toContain(
      "import { searchFilter as searchVariable } from '@altertable/data-app/contract';"
    );
  });
});
