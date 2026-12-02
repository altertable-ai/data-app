import {
  parseSync,
  type BindingPattern,
  type CallExpression,
  type Expression,
  type ImportSpecifier,
  type Node,
  type ObjectExpression,
  type ObjectProperty,
  type ParenthesizedExpression,
  type Program,
  type Statement,
  type TSAsExpression,
  type TSEnumDeclaration,
  type TSSatisfiesExpression,
} from 'oxc-parser';
import { ScopeTracker, walk, type ScopeTrackerNode } from 'oxc-walker';

import { findExcessiveNesting } from './nesting.ts';
import {
  createLocator,
  skipTrivia,
  type DataAppSourcePosition,
} from './source-text.ts';

export type { DataAppSourcePosition };

/** Values decoded from the static declaration, without configuration schema validation. */
export type DataAppLiteralValue =
  | string
  | number
  | boolean
  | null
  | DataAppLiteralValue[]
  | DataAppManifest;

/** Authored properties are preserved; this does not assert a valid DataAppConfig. */
export type DataAppManifest = { [key: string]: DataAppLiteralValue };

export type DataAppManifestDiagnostic = {
  code: 'syntax' | 'declaration' | 'literal';
  message: string;
  start: DataAppSourcePosition;
  end: DataAppSourcePosition;
  path?: (string | number)[];
};
export type DataAppManifestExtraction =
  | { manifest: DataAppManifest; diagnostics: [] }
  | { manifest: null; diagnostics: DataAppManifestDiagnostic[] };

export type ManifestDeclaration =
  | { node: ObjectExpression; diagnostics: [] }
  | { node: null; diagnostics: DataAppManifestDiagnostic[] };

type Span = { start: number; end: number };
type ExpressionWrapper =
  | ParenthesizedExpression
  | TSAsExpression
  | TSSatisfiesExpression;
/** Includes `declare global`, which is not a namespace. */
type Namespace = Extract<Node, { type: 'TSModuleDeclaration' }>;
type Container = Namespace | TSEnumDeclaration;

/**
 * Locate the object literal passed to the one imported defineDataApp call, without
 * executing source, resolving imports, or reading files. Source uses TSX grammar.
 */
export function findManifestDeclarationNode(
  source: string
): ManifestDeclaration {
  const locate = createLocator(source);
  const nesting = findExcessiveNesting(source);
  if (nesting !== null) {
    const position = locate(nesting);
    return {
      node: null,
      diagnostics: [
        {
          code: 'syntax',
          message: 'The source nests too deeply to parse.',
          start: position,
          end: position,
        },
      ],
    };
  }
  const { program, errors } = parseSync('source.tsx', source, {
    lang: 'tsx',
    sourceType: 'module',
  });
  const diagnostics: DataAppManifestDiagnostic[] = [];
  function report(
    code: DataAppManifestDiagnostic['code'],
    message: string,
    { start, end }: Span
  ) {
    diagnostics.push({ code, message, start: locate(start), end: locate(end) });
  }
  for (const error of errors) {
    if (error.severity !== 'Error') continue;
    report('syntax', error.message, error.labels[0] ?? { start: 0, end: 0 });
  }
  if (diagnostics.length) return { node: null, diagnostics };

  // The import can be redeclared at module level, which is ambiguous, so count
  // the value declarations of each module-level name.
  const moduleBindings = new Map<string, number>();
  const definitions: ImportSpecifier[] = [];
  for (const statement of program.body) {
    for (const name of declaredValues(unwrapExport(statement)))
      moduleBindings.set(name, (moduleBindings.get(name) ?? 0) + 1);
    if (
      statement.type !== 'ImportDeclaration' ||
      statement.importKind === 'type' ||
      statement.source.value !== '@altertable/data-app'
    )
      continue;
    for (const specifier of statement.specifiers)
      if (
        specifier.type === 'ImportSpecifier' &&
        specifier.importKind !== 'type' &&
        moduleExportName(specifier.imported) === 'defineDataApp'
      )
        definitions.push(specifier);
  }
  for (const definition of definitions)
    if (moduleBindings.get(definition.local.name) !== 1)
      report(
        'declaration',
        'The defineDataApp import binding is ambiguous.',
        definition
      );

  const imports = new Set(definitions.map(({ local }) => local.name));
  const calls = findImportCalls(program, imports);
  if (calls.length !== 1) {
    report(
      'declaration',
      'Declare exactly one module-level call to the named defineDataApp import from @altertable/data-app.',
      calls[1]?.call ??
        calls[0]?.call ?? {
          start: program.body[0]?.start ?? source.length,
          end: source.length,
        }
    );
    return { node: null, diagnostics };
  }
  const { call, ancestors } = calls[0]!;
  let depth = ancestors.length - 1;
  let expression: Node = call;
  while (isExpressionWrapper(ancestors[depth]!))
    expression = ancestors[depth--]!;
  const parent = ancestors[depth]!;
  const list = ancestors[depth - 1];
  const variable =
    parent.type === 'VariableDeclarator' &&
    parent.init === expression &&
    parent.id.type === 'Identifier' &&
    moduleBindings.get(parent.id.name) === 1 &&
    list?.type === 'VariableDeclaration' &&
    list.kind !== 'using' &&
    list.kind !== 'await using' &&
    isModuleLevel(ancestors, depth - 2);
  const standalone =
    parent.type === 'ExpressionStatement' && ancestors[depth - 1] === program;
  const defaultExport =
    parent.type === 'ExportDefaultDeclaration' &&
    ancestors[depth - 1] === program;
  if (
    call.callee.type !== 'Identifier' ||
    call.optional ||
    !(variable || standalone || defaultExport)
  ) {
    report(
      'declaration',
      'Use defineDataApp in a direct module-level variable declaration, default export, or standalone call.',
      call
    );
    return { node: null, diagnostics };
  }
  const first = call.arguments[0];
  const argument =
    first && first.type !== 'SpreadElement' && unwrapExpression(first);
  if (
    call.arguments.length !== 1 ||
    !argument ||
    argument.type !== 'ObjectExpression'
  ) {
    report(
      'declaration',
      'Pass one object literal to defineDataApp; parentheses, as, and satisfies wrappers are allowed.',
      call
    );
    return { node: null, diagnostics };
  }
  if (diagnostics.length) return { node: null, diagnostics };
  return { node: argument, diagnostics: [] };
}

/** A variable statement is module-level directly or under `export`. */
function isModuleLevel(ancestors: Node[], depth: number): boolean {
  const node = ancestors[depth];
  return (
    node?.type === 'Program' ||
    (node?.type === 'ExportNamedDeclaration' &&
      ancestors[depth - 1]?.type === 'Program')
  );
}

/**
 * Calls whose callee is one of the `imports` rather than a binding that shadows
 * it, in source order and with the nodes that contain each call.
 */
function findImportCalls(
  program: Program,
  imports: Set<string>
): { call: CallExpression; ancestors: Node[] }[] {
  const calls: { call: CallExpression; ancestors: Node[] }[] = [];
  if (!imports.size) return calls;

  // Merged namespaces and enums share their exported values across blocks, which
  // lexical scopes cannot see: `namespace N { export const x = 1 } namespace N { x }`.
  const merged = new Map<string, Set<string>>();
  const containerKeys = new Map<Container, string[]>();
  const typeOnlyNamespaces = new Set<Node>();
  function addEnum(node: TSEnumDeclaration, scope: string) {
    // Enum members and namespace exports of one name do not see each other.
    const key = `${scope}${node.id.name} enum`;
    containerKeys.set(node, [key]);
    for (const { id } of node.body.members)
      if (id.type !== 'TemplateLiteral') addMerged(key, moduleExportName(id));
  }
  function collectContainers(
    statements: Statement[],
    prefix: string,
    privatePrefix = prefix
  ) {
    for (const exported of statements) {
      const statement = unwrapExport(exported);
      const scope = exported === statement ? privatePrefix : prefix;
      if (statement.type === 'TSEnumDeclaration') {
        addEnum(statement, scope);
      } else if (statement.type === 'TSModuleDeclaration') {
        const names = namespaceNames(statement);
        if (!names) continue;
        if (!isInstantiated(statement))
          for (const identifier of namespaceIdentifiers(statement))
            typeOnlyNamespaces.add(identifier);
        // `namespace A.B` is a namespace B exported from a namespace A.
        const keys = names.map(
          (_, index) => scope + names.slice(0, index + 1).join('.')
        );
        containerKeys.set(statement, keys);
        const key = keys.at(-1)!;
        if (statement.body?.type !== 'TSModuleBlock') continue;
        for (const member of statement.body.body)
          if (member.type === 'ExportNamedDeclaration' && member.declaration)
            for (const name of declaredValues(member.declaration))
              addMerged(key, name);
        // Only exported members merge across namespace blocks. Private members
        // can still merge with other declarations inside this same block.
        collectContainers(
          statement.body.body,
          `${key}.`,
          `${key} block ${statement.body.start}.`
        );
      }
    }
  }
  function addMerged(key: string, name: string) {
    let names = merged.get(key);
    if (!names) merged.set(key, (names = new Set()));
    names.add(name);
  }
  collectContainers(program.body, '');

  // Declarations can follow their references, so scopes are collected first.
  class ManifestScopeTracker extends ScopeTracker {
    protected override declareIdentifier(
      name: string,
      data: ScopeTrackerNode,
      namespaces: { value?: boolean; type?: boolean } = { value: true }
    ) {
      // Do not let a type-only namespace overwrite a merged function or hide
      // an enclosing value. Value lookup must resolve the actual declaration.
      super.declareIdentifier(
        name,
        data,
        typeOnlyNamespaces.has(data.node)
          ? { ...namespaces, value: false }
          : namespaces
      );
    }
  }
  const scopes = new ManifestScopeTracker({ preserveExitedScopes: true });
  walk(program, {
    scopeTracker: scopes,
    enter(node, parent) {
      // Enums in a function merge within their block.
      if (node.type === 'TSEnumDeclaration' && !containerKeys.has(node))
        addEnum(node, `${parent?.start} `);
    },
  });
  scopes.freeze();

  const ancestors: Node[] = [];
  const containers: string[] = [];
  function isImport(name: string): boolean {
    if (!imports.has(name)) return false;
    const declaration = scopes.getDeclaration(name);
    if (declaration && declaration.scope !== '') return false;
    return !containers.some(key => merged.get(key)?.has(name));
  }
  walk(program, {
    scopeTracker: scopes,
    enter(node) {
      if (node.type === 'CallExpression') {
        let callee: Expression = node.callee;
        while (
          callee.type === 'ParenthesizedExpression' ||
          callee.type === 'TSAsExpression' ||
          callee.type === 'TSTypeAssertion' ||
          callee.type === 'TSNonNullExpression' ||
          callee.type === 'TSSatisfiesExpression'
        )
          callee = callee.expression;
        if (callee.type === 'Identifier' && isImport(callee.name))
          calls.push({ call: node, ancestors: [...ancestors] });
      }
      ancestors.push(node);
      if (
        node.type === 'TSModuleDeclaration' ||
        node.type === 'TSEnumDeclaration'
      )
        containers.push(...(containerKeys.get(node) ?? []));
    },
    leave(node) {
      ancestors.pop();
      if (
        node.type === 'TSModuleDeclaration' ||
        node.type === 'TSEnumDeclaration'
      )
        containers.length -= containerKeys.get(node)?.length ?? 0;
    },
  });
  return calls;
}

function unwrapExport<T extends Node>(statement: T) {
  return (statement.type === 'ExportNamedDeclaration' ||
    statement.type === 'ExportDefaultDeclaration') &&
    statement.declaration
    ? statement.declaration
    : statement;
}

/** The value names a statement declares; type-only declarations declare none. */
function declaredValues(statement: Node): string[] {
  switch (statement.type) {
    case 'ImportDeclaration':
      return statement.importKind === 'type'
        ? []
        : statement.specifiers
            .filter(
              specifier =>
                specifier.type !== 'ImportSpecifier' ||
                specifier.importKind !== 'type'
            )
            .map(specifier => specifier.local.name);
    case 'TSImportEqualsDeclaration':
      return statement.importKind === 'type' ? [] : [statement.id.name];
    case 'VariableDeclaration':
      return statement.declarations.flatMap(({ id }) => bindingNames(id));
    case 'FunctionDeclaration':
    case 'TSDeclareFunction':
    case 'ClassDeclaration':
    case 'TSEnumDeclaration':
      return statement.id ? [statement.id.name] : [];
    case 'TSModuleDeclaration': {
      const name = namespaceNames(statement)?.[0];
      return name !== undefined && isInstantiated(statement) ? [name] : [];
    }
    default:
      return [];
  }
}

/** The name of an import, export, or enum member, written as an identifier or a string. */
function moduleExportName(name: { name: string } | { value: string }): string {
  return 'name' in name ? name.name : name.value;
}

function bindingNames(pattern: BindingPattern | null): string[] {
  if (!pattern) return [];
  switch (pattern.type) {
    case 'Identifier':
      return [pattern.name];
    case 'ObjectPattern':
      return pattern.properties.flatMap(property =>
        bindingNames(
          property.type === 'RestElement' ? property.argument : property.value
        )
      );
    case 'ArrayPattern':
      return pattern.elements.flatMap(element =>
        bindingNames(
          element?.type === 'RestElement' ? element.argument : element
        )
      );
    case 'AssignmentPattern':
      return bindingNames(pattern.left);
    default:
      return [];
  }
}

/** `['A', 'B']` for `namespace A.B`; undefined for `declare module 'name'` and `declare global`. */
function namespaceNames(node: Namespace): string[] | undefined {
  if (node.kind === 'global' || node.id.type === 'Literal') return undefined;
  return namespaceIdentifiers(node).map(identifier => identifier.name);
}

function namespaceIdentifiers(node: Namespace) {
  const identifiers = [];
  let name: Node = node.id;
  while (name.type === 'TSQualifiedName') {
    identifiers.unshift(name.right);
    name = name.left;
  }
  if (name.type === 'Identifier') identifiers.unshift(name);
  return identifiers;
}

/** Whether a namespace declares a value, rather than only types. */
function isInstantiated(node: Namespace): boolean {
  if (node.body?.type !== 'TSModuleBlock') return false;
  return node.body.body.some(exported => {
    const statement = unwrapExport(exported);
    switch (statement.type) {
      case 'TSInterfaceDeclaration':
      case 'TSTypeAliasDeclaration':
        return false;
      case 'TSImportEqualsDeclaration':
        return exported !== statement;
      case 'TSModuleDeclaration':
        return isInstantiated(statement);
      default:
        return true;
    }
  });
}

/**
 * Decode the declaration's literal data. References, calls, interpolations, and
 * other non-literal values are diagnostics; no source is executed.
 */
export function nodeToManifest(
  node: ObjectExpression,
  source: string
): DataAppManifestExtraction {
  const locate = createLocator(source);
  const diagnostics: DataAppManifestDiagnostic[] = [];
  function report(
    message: string,
    { start, end }: Span,
    path: (string | number)[]
  ) {
    diagnostics.push({
      code: 'literal',
      message,
      start: locate(start),
      end: locate(end),
      path,
    });
  }
  const unsupported =
    'Use only literal objects, arrays, strings, finite signed numbers, booleans, and null.';

  function read(
    node: Expression,
    path: (string | number)[]
  ): DataAppLiteralValue {
    node = unwrapExpression(node);
    if (node.type === 'Literal') {
      if (typeof node.value === 'string' || typeof node.value === 'boolean')
        return node.value;
      if (node.raw === 'null') return null;
    }
    if (
      node.type === 'TemplateLiteral' &&
      !node.expressions.length &&
      typeof node.quasis[0]!.value.cooked === 'string'
    )
      return node.quasis[0]!.value.cooked;
    const signed =
      node.type === 'UnaryExpression' &&
      (node.operator === '+' || node.operator === '-')
        ? node
        : undefined;
    const operand = signed ? unwrapExpression(signed.argument) : node;
    if (operand.type === 'Literal' && typeof operand.value === 'number') {
      const value = operand.value * (signed?.operator === '-' ? -1 : 1);
      if (Number.isFinite(value)) return value;
      report('Numbers must be finite.', node, path);
      return null;
    }
    if (node.type === 'ArrayExpression') {
      // A hole has no node: it is reported after the previous comma or bracket.
      let hole = node.start + 1;
      return node.elements.map((element, index) => {
        const elementPath = [...path, index];
        const at = element ?? { start: hole, end: hole };
        hole = skipTrivia(source, at.end) + 1;
        if (element && element.type !== 'SpreadElement')
          return read(element, elementPath);
        report(unsupported, at, elementPath);
        return null;
      });
    }
    if (node.type === 'ObjectExpression') return readObject(node, path);
    report(unsupported, node, path);
    return null;
  }
  function readObject(
    node: ObjectExpression,
    path: (string | number)[]
  ): DataAppManifest {
    const entries: [string, DataAppLiteralValue][] = [];
    const keys = new Set<string>();
    for (const property of node.properties) {
      if (!isLiteralPropertyAssignment(property)) {
        report(
          'Use explicit literal properties without spreads, computed keys, shorthand, methods, or accessors.',
          property,
          path
        );
        continue;
      }
      const key = propertyKey(property);
      const propertyPath = [...path, key];
      if (keys.has(key))
        report(`Duplicate property ${key}.`, property.key, propertyPath);
      keys.add(key);
      entries.push([key, read(property.value, propertyPath)]);
    }
    return Object.fromEntries(entries);
  }
  const manifest = readObject(node, []);
  if (diagnostics.length) return { manifest: null, diagnostics };
  return { manifest, diagnostics: [] };
}

function isExpressionWrapper(node: Node): node is ExpressionWrapper {
  return (
    node.type === 'ParenthesizedExpression' ||
    node.type === 'TSAsExpression' ||
    node.type === 'TSSatisfiesExpression'
  );
}

export function unwrapExpression(node: Expression): Expression {
  while (isExpressionWrapper(node)) node = node.expression;
  return node;
}

export type LiteralProperty = ObjectProperty & {
  computed: false;
  key: Extract<
    ObjectProperty['key'],
    { type: 'Identifier' } | { type: 'Literal'; value: string | number }
  >;
};

/** A property with an identifier, string, or number key and an explicit value. */
export function isLiteralPropertyAssignment(
  node: ObjectExpression['properties'][number]
): node is LiteralProperty {
  return (
    node.type === 'Property' &&
    node.kind === 'init' &&
    !node.method &&
    !node.shorthand &&
    !node.computed &&
    (node.key.type === 'Identifier' ||
      (node.key.type === 'Literal' &&
        (typeof node.key.value === 'string' ||
          typeof node.key.value === 'number')))
  );
}

/** The key as JavaScript reads it: `0x1` and `1` are the same property. */
export function propertyKey({ key }: LiteralProperty): string {
  return key.type === 'Identifier' ? key.name : String(key.value);
}
