import MagicString from 'magic-string';
import { parseSync, type ImportDeclaration } from 'oxc-parser';

import { findExcessiveNesting } from './nesting.ts';

const contractModule = '@altertable/data-app/contract';
const reactModule = '@altertable/data-app-react';
const filterExports = new Map([
  ['searchVariable', 'searchFilter'],
  ['choiceVariable', 'choiceFilter'],
  ['multiChoiceVariable', 'multiChoiceFilter'],
]);

type NamedImport = Extract<
  ImportDeclaration['specifiers'][number],
  { type: 'ImportSpecifier' }
>;

function importedName({ imported }: NamedImport): string {
  return imported.type === 'Identifier' ? imported.name : imported.value;
}

function isFilter(specifier: NamedImport): boolean {
  return filterExports.has(importedName(specifier));
}

/** The specifier importing the renamed export under the same local name. */
function renamed(specifier: NamedImport): string {
  const kind = specifier.importKind === 'type' ? 'type ' : '';
  const name = filterExports.get(importedName(specifier));
  return `${kind}${name} as ${specifier.local.name}`;
}

function rewriteImport(
  declaration: ImportDeclaration,
  source: string,
  output: MagicString
) {
  const moduleName = declaration.source.value;
  if (
    (moduleName !== contractModule && moduleName !== reactModule) ||
    declaration.attributes.length
  )
    return;
  const named = declaration.specifiers.filter(
    specifier => specifier.type === 'ImportSpecifier'
  );
  const filters = named.filter(isFilter);
  if (!filters.length) return;

  if (moduleName === contractModule) {
    for (const filter of filters)
      output.overwrite(filter.start, filter.end, renamed(filter));
    return;
  }

  // The filters move to the contract module; the rest of the import stays.
  const type = declaration.importKind === 'type' ? 'type ' : '';
  const quote = source[declaration.source.start];
  const semicolon = source[declaration.end - 1] === ';' ? ';' : '';
  function from(module: string) {
    return ` from ${quote}${module}${quote}${semicolon}`;
  }
  const moved = `import ${type}{ ${filters.map(renamed).join(', ')} }${from(contractModule)}`;
  const lastKept = named.findLastIndex(specifier => !isFilter(specifier));
  if (lastKept < 0) {
    const [first] = declaration.specifiers;
    const rest =
      first?.type === 'ImportDefaultSpecifier'
        ? `import ${type}${first.local.name}${from(reactModule)}\n`
        : '';
    output.overwrite(declaration.start, declaration.end, rest + moved);
    return;
  }
  // Each filter leaves with its comma and the rest of its line, so the others
  // keep their comments.
  for (const [index, specifier] of named.entries()) {
    if (index > lastKept || !isFilter(specifier)) continue;
    const separator = /\s*,[ \t]*(?:\r?\n[ \t]*)?/y;
    separator.lastIndex = specifier.end;
    output.remove(
      specifier.start,
      separator.test(source) ? separator.lastIndex : named[index + 1]!.start
    );
  }
  if (lastKept < named.length - 1)
    output.remove(named[lastKept]!.end, named.at(-1)!.end);
  output.appendLeft(declaration.end, `\n${moved}`);
}

/** Move named imports while preserving their local names and call sites. */
export function moveFilterImports(source: string): string {
  const nesting = findExcessiveNesting(source);
  if (nesting !== null)
    throw new RangeError(
      `The source nests too deeply to parse at offset ${nesting}.`
    );
  const { program } = parseSync('app.tsx', source, {
    lang: 'tsx',
    sourceType: 'module',
  });
  const output = new MagicString(source);
  for (const statement of program.body)
    if (statement.type === 'ImportDeclaration')
      rewriteImport(statement, source, output);
  return output.toString();
}
