function isReactTypeImported(body, exportName) {
  return body.some(
    node =>
      node.type === 'ImportDeclaration' &&
      node.source.value === 'react' &&
      node.specifiers.some(
        specifier =>
          specifier.type === 'ImportSpecifier' &&
          specifier.local.name === exportName
      )
  );
}

/**
 * Adds a type-only import of a React export, reusing an existing import from
 * "react" when one has named specifiers.
 *
 * Include it in every fix that needs the import: a fix applies atomically, so
 * output always compiles. Fixes in one report merge into a single range, so a
 * file missing the import gets one usage fixed per `--fix` run until the
 * import exists, then the rest in the next run.
 */
export function addReactTypeImportFix(fixer, sourceCode, exportName) {
  const { body } = sourceCode.ast;
  if (isReactTypeImported(body, exportName)) return [];

  const reactImports = body.filter(
    node => node.type === 'ImportDeclaration' && node.source.value === 'react'
  );
  const namedReactImports = reactImports.filter(node =>
    node.specifiers.some(specifier => specifier.type === 'ImportSpecifier')
  );

  const typeImport = namedReactImports.find(node => node.importKind === 'type');
  if (typeImport) {
    return [
      fixer.insertTextAfter(typeImport.specifiers.at(-1), `, ${exportName}`),
    ];
  }

  const valueImport = namedReactImports[0];
  if (valueImport) {
    return [
      fixer.insertTextAfter(
        valueImport.specifiers.at(-1),
        `, type ${exportName}`
      ),
    ];
  }

  const importText = `import type { ${exportName} } from 'react';`;
  const anchor =
    reactImports[0] ?? body.find(node => node.type === 'ImportDeclaration');

  if (anchor) return [fixer.insertTextBefore(anchor, `${importText}\n`)];

  const lastDirective = body.findLast(
    node => typeof node.directive === 'string'
  );
  return lastDirective
    ? [fixer.insertTextAfter(lastDirective, `\n\n${importText}`)]
    : [fixer.insertTextBefore(body[0], `${importText}\n\n`)];
}

// Splits `Name` or `Namespace.Name`, in a type (TSQualifiedName) or an
// interface heritage clause (MemberExpression).
export function getReferenceName(nameNode) {
  if (nameNode.type === 'Identifier') {
    return { namespace: null, name: nameNode.name };
  }

  const namespaceNode = nameNode.left ?? nameNode.object;
  const nameIdentifier = nameNode.right ?? nameNode.property;
  if (namespaceNode?.type !== 'Identifier') return null;
  if (nameIdentifier?.type !== 'Identifier') return null;

  return { namespace: namespaceNode.name, name: nameIdentifier.name };
}

export const FUNCTION_TYPES = new Set([
  'ArrowFunctionExpression',
  'FunctionDeclaration',
  'FunctionExpression',
]);

/** The called name in `name()` or `namespace.name()`, or null for other nodes. */
export function getCalleeName(node) {
  if (node?.type !== 'CallExpression') return null;
  const { callee } = node;
  if (callee.type === 'Identifier') return callee.name;
  return callee.type === 'MemberExpression' &&
    callee.property.type === 'Identifier'
    ? callee.property.name
    : null;
}
