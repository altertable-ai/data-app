import ts from 'typescript';

// Leave computed initializers for review. Only the presentation function's body
// is guaranteed not to run while the declaration is being constructed.
function isFinding(node: ts.Expression, views: ReadonlySet<string>) {
  if (
    !ts.isCallExpression(node) ||
    !ts.isPropertyAccessExpression(node.expression) ||
    !ts.isIdentifier(node.expression.expression) ||
    !views.has(node.expression.expression.text) ||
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
  const { apps, views, declarations } = sdkBindings(file);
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
          value.elements.every(item =>
            ts.isIdentifier(item)
              ? declarations.has(item.text)
              : isFinding(item, views)
          )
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

  for (const name of findings) {
    const statement = declarations.get(name);
    if (statement && !statement.modifiers?.length && references.get(name) === 1)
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

// Follow only unambiguous, top-level const bindings in this file. A custom
// object's finding method can have side effects, even with a literal argument.
function sdkBindings(file: ts.SourceFile) {
  const names = new Set<string>();
  const shadowed = new Set<string>();
  function collect(node: ts.Node) {
    if (
      (ts.isImportSpecifier(node) ||
        ts.isVariableDeclaration(node) ||
        ts.isParameter(node) ||
        ts.isBindingElement(node) ||
        ts.isFunctionDeclaration(node) ||
        ts.isClassDeclaration(node) ||
        ts.isEnumDeclaration(node) ||
        ts.isModuleDeclaration(node) ||
        ts.isImportEqualsDeclaration(node) ||
        ts.isFunctionExpression(node) ||
        ts.isClassExpression(node)) &&
      node.name &&
      ts.isIdentifier(node.name)
    ) {
      if (names.has(node.name.text)) shadowed.add(node.name.text);
      names.add(node.name.text);
    }
    ts.forEachChild(node, collect);
  }
  collect(file);

  const apps = new Set<string>();
  const factories = new Set<string>();
  const hooks = new Set<string>();
  const defineViews = new Set<string>();
  const views = new Set<string>();
  const declarations = new Map<string, ts.VariableStatement>();
  for (const statement of file.statements) {
    if (
      ts.isImportDeclaration(statement) &&
      ts.isStringLiteral(statement.moduleSpecifier) &&
      statement.moduleSpecifier.text === '@altertable/data-app-react' &&
      !statement.importClause?.isTypeOnly
    ) {
      const bindings = statement.importClause?.namedBindings;
      if (!bindings || !ts.isNamedImports(bindings)) continue;
      for (const item of bindings.elements) {
        if (item.isTypeOnly || shadowed.has(item.name.text)) continue;
        const imported = (item.propertyName ?? item.name).text;
        if (imported === 'DataApp') apps.add(item.name.text);
        if (imported === 'createDataHooks') factories.add(item.name.text);
      }
    }
    if (
      !ts.isVariableStatement(statement) ||
      !(statement.declarationList.flags & ts.NodeFlags.Const) ||
      statement.declarationList.declarations.length !== 1
    )
      continue;
    const declaration = statement.declarationList.declarations[0];
    if (!declaration) continue;
    const { name, initializer } = declaration;
    if (!initializer || !ts.isCallExpression(initializer)) continue;
    const call = initializer.expression;
    if (ts.isIdentifier(call) && factories.has(call.text)) {
      if (ts.isIdentifier(name) && !shadowed.has(name.text))
        hooks.add(name.text);
      if (ts.isObjectBindingPattern(name))
        for (const item of name.elements) {
          const key = item.propertyName ?? item.name;
          if (
            !item.initializer &&
            !item.dotDotDotToken &&
            ts.isIdentifier(key) &&
            key.text === 'defineView' &&
            ts.isIdentifier(item.name) &&
            !shadowed.has(item.name.text)
          )
            defineViews.add(item.name.text);
        }
    }
    if (!ts.isIdentifier(name) || shadowed.has(name.text)) continue;
    if (
      (ts.isIdentifier(call) && defineViews.has(call.text)) ||
      (ts.isPropertyAccessExpression(call) &&
        ts.isIdentifier(call.expression) &&
        hooks.has(call.expression.text) &&
        call.name.text === 'defineView')
    )
      views.add(name.text);
    if (isFinding(initializer, views)) declarations.set(name.text, statement);
  }
  return { apps, views, declarations };
}

const storyUsage =
  /\b(?:BoundStory|FindingDefinition|StoryFinding|PresentStory|PresentStoryProps)\b|\bFinding\b(?=[^}]*\}\s*from\s*['"]@altertable\/data-app-react['"])|\bstory\s*[=:]|\.finding\s*\(|\bemphasis\s*[=:]\s*\{?\s*['"](?:standard|story)['"]|\b(?:icon|name)\s*[=:]\s*\{?\s*['"]present['"]/;

export function reviewStories(source: string): string | undefined {
  const messages = [];
  if (storyUsage.test(source))
    messages.push(
      'Preserve side effects of custom .finding() calls when removing story declarations, props, imports and controls. Keep dashboard widgets and datasets used for export.'
    );
  if (source.includes('DataAppProps') && hasStoryArgument(source))
    messages.push(
      'Remove the fifth type argument of DataAppProps. It listed story findings.'
    );
  return messages.length ? messages.join(' ') : undefined;
}

function hasStoryArgument(source: string) {
  const file = ts.createSourceFile('app.tsx', source, ts.ScriptTarget.Latest);
  const names = new Set(['DataAppProps']);
  for (const statement of file.statements) {
    if (
      !ts.isImportDeclaration(statement) ||
      !ts.isStringLiteral(statement.moduleSpecifier)
    )
      continue;
    const sdk = statement.moduleSpecifier.text === '@altertable/data-app-react';
    const bindings = statement.importClause?.namedBindings;
    if (!bindings) continue;
    if (ts.isNamespaceImport(bindings)) {
      if (sdk) names.add(`${bindings.name.text}.DataAppProps`);
    } else
      for (const item of bindings.elements) {
        if (sdk && (item.propertyName ?? item.name).text === 'DataAppProps')
          names.add(item.name.text);
        else names.delete(item.name.text);
      }
  }
  function visit(node: ts.Node): true | undefined {
    if (
      ts.isTypeReferenceNode(node) &&
      node.typeArguments?.length === 5 &&
      names.has(node.typeName.getText(file))
    )
      return true;
    return ts.forEachChild(node, visit);
  }
  return names.size > 0 && visit(file);
}
