import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { previewDirectory } from '@/scripts/dev-app-directory';
import {
  ensurePackageBuild,
  previewLakehouseEnvironment,
} from '@/scripts/dev-app-environment';
import { previewFile } from '@/scripts/dev-app-file';
import { startSqlMock } from '@/tests/fixtures/sql-mock';

const usage = `Usage: bun run dev:app <path> [--mock]
The path is a single-file data app, such as packages/data-app-examples/templates/starter-data-app/index.tsx,
or a local app directory with src/server.ts. --mock queries sample data in Docker instead of a lakehouse.`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { mock: { type: 'boolean', default: false } },
});
const [argument] = positionals;
if (!argument) fail(usage);
const path = resolve(process.env.INIT_CWD ?? process.cwd(), argument);
if (!existsSync(path)) fail(`No data app at ${path}.\n${usage}`);
const isDirectory = statSync(path).isDirectory();
if (isDirectory && !existsSync(resolve(path, 'src/server.ts')))
  fail(`No local data app server at ${path}/src/server.ts.\n${usage}`);

await ensurePackageBuild();
const sqlMock = values.mock ? await startSqlMock() : undefined;
const { environment, target } = previewLakehouseEnvironment({
  ...process.env,
  ...sqlMock?.environment,
});
try {
  const preview = await (isDirectory ? previewDirectory : previewFile)(
    path,
    environment
  );
  console.log(sqlMock ? 'Lakehouse: sample data in the SQL mock.' : target);
  for (const signal of ['SIGINT', 'SIGTERM'] as const)
    process.on(signal, () => void preview.stop());
  process.exitCode = await preview.exited;
} finally {
  await sqlMock?.stop();
}
process.exit();

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}
