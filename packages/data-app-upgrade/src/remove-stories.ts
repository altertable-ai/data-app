import ts from 'typescript';

// Leave computed initializers for review. Only the presentation function's body
// is guaranteed not to run while the declaration is being constructed.
function isFinding(node: ts.Expression) {
  if (
    !ts.isCallExpression(node) ||
    !ts.isPropertyAccessExpression(node.expression) ||
    !ts.isIdentifier(node.expression.expression) ||
    node.expression.name.text !== 'finding' ||
    node.arguments.length !== 1
  )
    return false;
  const [definition] = node.arguments;
  return (
    definition &&
    ts.isObjectLiteralExpression(definition) &&
    definition.properties.every(property => {
      if (!property.name || !ts.isIdentifier(property.name)) return false;
      if (
        ts.isMethodDeclaration(property) ||
        ts.isShorthandPropertyAssignment(property)
      )
        return true;
      if (!ts.isPropertyAssignment(property)) return false;
      const value = property.initializer;
      return (
        ts.isIdentifier(value) ||
        ts.isStringLiteralLike(value) ||
        ts.isArrowFunction(value) ||
        ts.isFunctionExpression(value)
      );
    })
  );
}

/** Remove simple SDK story lists and their private, otherwise unused findings.
 * Preserve the original text everywhere else, including unrelated JSX. */
export function removeStories(source: string): string {
  if (!source.includes('story')) return source;
  const file = ts.createSourceFile(
    'app.tsx',
    source,
    ts.ScriptTarget.Latest,
    true
  );
  const apps = new Set<string>();
  for (const statement of file.statements) {
    if (
      !ts.isImportDeclaration(statement) ||
      !ts.isStringLiteral(statement.moduleSpecifier) ||
      statement.moduleSpecifier.text !== '@altertable/data-app-react'
    )
      continue;
    const bindings = statement.importClause?.namedBindings;
    if (!bindings || !ts.isNamedImports(bindings)) continue;
    for (const item of bindings.elements)
      if ((item.propertyName ?? item.name).text === 'DataApp')
        apps.add(item.name.text);
  }
  if (!apps.size) return source;

  // If a local binding shadows an import, leave its uses for review.
  function checkBinding(node: ts.Node) {
    if (
      (ts.isVariableDeclaration(node) ||
        ts.isParameter(node) ||
        ts.isBindingElement(node) ||
        ts.isFunctionDeclaration(node) ||
        ts.isClassDeclaration(node) ||
        ts.isFunctionExpression(node) ||
        ts.isClassExpression(node)) &&
      node.name &&
      ts.isIdentifier(node.name)
    )
      apps.delete(node.name.text);
    ts.forEachChild(node, checkBinding);
  }
  checkBinding(file);
  if (!apps.size) return source;

  const removed: ts.Node[] = [];
  const findings = new Set<string>();
  const references = new Map<string, number>();
  function visit(node: ts.Node) {
    if (
      ts.isJsxAttribute(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === 'story' &&
      node.initializer &&
      ts.isJsxExpression(node.initializer)
    ) {
      const tag = node.parent.parent.tagName;
      const value = node.initializer.expression;
      if (ts.isIdentifier(tag) && apps.has(tag.text) && value) {
        if (
          ts.isArrayLiteralExpression(value) &&
          value.elements.every(item => ts.isIdentifier(item) || isFinding(item))
        ) {
          for (const item of value.elements)
            if (ts.isIdentifier(item)) findings.add(item.text);
          removed.push(node);
          return;
        }
        if (ts.isArrowFunction(value) || ts.isFunctionExpression(value)) {
          removed.push(node);
          return;
        }
      }
    }
    if (ts.isIdentifier(node))
      references.set(node.text, (references.get(node.text) ?? 0) + 1);
    ts.forEachChild(node, visit);
  }
  visit(file);

  for (const statement of file.statements) {
    if (
      !ts.isVariableStatement(statement) ||
      statement.modifiers?.length ||
      statement.declarationList.declarations.length !== 1
    )
      continue;
    const [declaration] = statement.declarationList.declarations;
    if (
      declaration &&
      ts.isIdentifier(declaration.name) &&
      findings.has(declaration.name.text) &&
      references.get(declaration.name.text) === 1 &&
      declaration.initializer &&
      isFinding(declaration.initializer)
    )
      removed.push(statement);
  }

  let cursor = 0;
  let result = '';
  for (const node of removed.sort((a, b) => a.pos - b.pos)) {
    if (node.pos < cursor) continue;
    const start = node.getStart(file);
    const prefix = source.slice(node.pos, start);
    result += source.slice(cursor, prefix.trim() ? start : node.pos);
    cursor = node.end;
  }
  return result + source.slice(cursor);
}
