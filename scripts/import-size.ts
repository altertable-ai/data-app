import { relative } from 'node:path';
import { gzipSync } from 'node:zlib';

import { build, type Metafile } from 'esbuild';

/** What a host's page loads up front to use these exports: its size, and the
 * modules in it. Code that loads later, such as the menu, is left out. React is
 * too, because the host has it. */
export async function measureImport(
  specifier: string,
  names: readonly string[]
) {
  const list = names.join(', ');
  const { metafile, outputFiles } = await build({
    stdin: {
      contents: `import { ${list} } from '${specifier}';\nconsole.log(${list});`,
      resolveDir: process.cwd(),
    },
    bundle: true,
    splitting: true,
    minify: true,
    format: 'esm',
    outdir: 'import-size',
    write: false,
    metafile: true,
    external: ['react', 'react-dom'],
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  const initial = initialOutputs(metafile);
  const code = outputFiles
    .filter(({ path }) => initial.has(relative(process.cwd(), path)))
    .map(({ contents }) => contents);
  const modules = [...initial].flatMap(output =>
    Object.entries(metafile.outputs[output]!.inputs)
      .filter(([, { bytesInOutput }]) => bytesInOutput > 0)
      .map(([module]) => module)
  );
  return {
    gzip: code.reduce(
      (total, contents) => total + gzipSync(contents, { level: 9 }).length,
      0
    ),
    modules,
  };
}

/** The entry and every chunk it imports statically. */
function initialOutputs({ outputs }: Metafile) {
  const initial = new Set(['import-size/stdin.js']);
  for (const output of initial)
    for (const { path, kind, external } of outputs[output]!.imports)
      if (kind === 'import-statement' && !external) initial.add(path);
  return initial;
}
