import type { Expression, Node, ObjectExpression } from 'oxc-parser';
import { walk } from 'oxc-walker';

import {
  findManifestDeclarationNode,
  isLiteralPropertyAssignment,
  nodeToManifest,
  propertyKey,
  unwrapExpression,
  type DataAppLiteralValue,
  type DataAppManifest,
  type DataAppManifestDiagnostic,
  type LiteralProperty,
} from './declaration.ts';
import { lastTrailingComment, lineStart, skipTrivia } from './source-text.ts';

/** The rewritten source, or the extraction diagnostics that prevent rewriting it. */
export type DataAppManifestOverride =
  | { source: string; diagnostics: [] }
  | { source: null; diagnostics: DataAppManifestDiagnostic[] };

type Path = (string | number)[];

type Member = {
  key: string;
  property: LiteralProperty;
  /** Whitespace and comments before the property. */
  leading: string;
  /** Whitespace and comments between the property and its comma. */
  beforeComma: string;
  comma: boolean;
  /** Comments that follow the property or its comma on the same line. */
  trailing: string;
  lineComment: boolean;
};

// ECMAScript IdentifierName: such keys need no quotes.
const identifierName = /^[\p{ID_Start}$_][\p{ID_Continue}$\u200C\u200D]*$/u;

/**
 * Rewrite the literal argument of the defineDataApp declaration that
 * extractDataAppManifest() reads, so that it extracts as `manifest`. Accepts the
 * same sources and otherwise returns their extraction diagnostics, without
 * executing source. Unchanged values keep their authored text and comments,
 * changed values are replaced in place, removed properties are deleted with their
 * comments, and new properties are appended in `manifest` order.
 * Throws a TypeError for values that literals cannot express, such as non-finite
 * numbers.
 */
export function overrideDataAppManifest(
  source: string,
  manifest: DataAppManifest
): DataAppManifestOverride {
  if (!isObject(manifest))
    throw new TypeError('The manifest must be a plain object.');
  const declaration = findManifestDeclarationNode(source);
  if (!declaration.node)
    return { source: null, diagnostics: declaration.diagnostics };
  const { node } = declaration;
  const current = nodeToManifest(node, source);
  if (!current.manifest)
    return { source: null, diagnostics: current.diagnostics };
  return {
    source:
      source.slice(0, node.start) +
      applyManifestChanges(node, source, current.manifest, manifest) +
      source.slice(node.end),
    diagnostics: [],
  };
}

function applyManifestChanges(
  declaration: ObjectExpression,
  text: string,
  current: DataAppManifest,
  next: DataAppManifest
): string {
  const authoredString = firstStringLiteral(declaration);
  const quoteMark =
    authoredString && text[authoredString.start] !== "'" ? '"' : "'";

  function rewrite(
    node: Expression,
    before: DataAppLiteralValue,
    after: unknown,
    path: Path
  ): string {
    if (sameLiteral(before, after)) return text.slice(node.start, node.end);
    const value = unwrapExpression(node);
    if (value !== node)
      return (
        text.slice(node.start, value.start) +
        rewrite(value, before, after, path) +
        text.slice(value.end, node.end)
      );
    if (node.type === 'ObjectExpression' && isObject(before) && isObject(after))
      return rewriteObject(node, before, after, path);
    return print(after, path, node);
  }

  function rewriteObject(
    node: ObjectExpression,
    before: DataAppManifest,
    after: DataAppManifest,
    path: Path
  ): string {
    const keys = Object.keys(after);
    if (!keys.length) return '{}';
    if (!node.properties.length) return print(after, path);

    const members: Member[] = [];
    let start = node.start + 1;
    for (const property of node.properties) {
      // Extraction accepted the object, so every property is a literal-named
      // assignment.
      if (!isLiteralPropertyAssignment(property)) continue;
      const next = skipTrivia(text, property.end);
      const comma = text[next] === ',';
      const end = comma ? next + 1 : property.end;
      const comment = lastTrailingComment(text, end);
      const memberEnd = comment?.end ?? end;
      members.push({
        key: propertyKey(property),
        property,
        leading: text.slice(start, property.start),
        beforeComma: comma ? text.slice(property.end, next) : '',
        comma,
        trailing: text.slice(end, memberEnd),
        lineComment: !!comment?.line,
      });
      start = memberEnd;
    }
    const closing = text.slice(start, node.end);

    // New properties follow the indentation and trailing comma of the last one.
    const last = members.at(-1)!;
    const lineEnding =
      /\r\n|\n/.exec(text.slice(node.start, node.end))?.[0] ?? '\n';
    const newline = last.leading.lastIndexOf('\n');
    const separator =
      newline < 0
        ? ' '
        : lineEnding + /^[ \t]*/.exec(last.leading.slice(newline + 1))![0];
    const parts = [
      ...members
        .filter(member => Object.hasOwn(after, member.key))
        .map(
          ({ key, property, leading, beforeComma, trailing, lineComment }) => ({
            body:
              leading +
              text.slice(property.start, property.value.start) +
              rewrite(property.value, before[key]!, after[key], [
                ...path,
                key,
              ]) +
              text.slice(property.value.end, property.end),
            beforeComma,
            trailing,
            resume: lineComment ? indentAt(property.start) : undefined,
          })
        ),
      ...keys
        .filter(key => !Object.hasOwn(before, key))
        .map(key => ({
          body: `${separator}${printKey(key)}: ${print(after[key], [...path, key])}`,
          beforeComma: '',
          trailing: '',
          resume: undefined,
        })),
    ];

    // Text that would continue a line comment moves to a new line.
    let object = '{';
    let resume: string | undefined;
    function append(chunk: string) {
      object +=
        resume === undefined || /^[ \t]*[\r\n\u2028\u2029]/.test(chunk)
          ? chunk
          : chunk.replace(/^[ \t]*/, lineEnding + resume);
    }
    for (const [index, part] of parts.entries()) {
      append(part.body);
      object +=
        part.beforeComma +
        (index < parts.length - 1 || last.comma ? ',' : '') +
        part.trailing;
      resume = part.resume;
    }
    if (resume !== undefined) resume = indentAt(node.start);
    append(closing);
    return object;
  }

  function indentAt(position: number): string {
    return /^[ \t]*/.exec(text.slice(lineStart(text, position)))![0];
  }

  function print(value: unknown, path: Path, replaced?: Node): string {
    if (typeof value === 'string') return printString(value, replaced);
    if (typeof value === 'number' && Number.isFinite(value))
      return Object.is(value, -0) ? '-0' : String(value);
    if (typeof value === 'boolean' || value === null) return String(value);
    if (Array.isArray(value)) {
      const elements: string[] = [];
      // Indexes rather than map(), which would skip holes.
      for (let index = 0; index < value.length; index++)
        elements.push(print(value[index], [...path, index]));
      return `[${elements.join(', ')}]`;
    }
    if (isObject(value)) {
      const entries = Object.entries(value);
      if (!entries.length) return '{}';
      return `{ ${entries
        .map(
          ([key, item]) => `${printKey(key)}: ${print(item, [...path, key])}`
        )
        .join(', ')} }`;
    }
    throw new TypeError(
      `${describe(path)}: use only strings, finite numbers, booleans, null, arrays, and plain objects.`
    );
  }

  function printString(value: string, replaced?: Node): string {
    // Templates keep multiline strings such as SQL readable.
    if (value.includes('\n') || replaced?.type === 'TemplateLiteral')
      return quote(value, '`');
    const authored = replaced?.type === 'Literal' && text[replaced.start];
    return quote(
      value,
      authored === "'" || authored === '"' ? authored : quoteMark
    );
  }

  function printKey(key: string): string {
    return identifierName.test(key) ? key : quote(key, quoteMark);
  }

  return rewrite(declaration, current, next, []);
}

function sameLiteral(before: DataAppLiteralValue, after: unknown): boolean {
  if (Array.isArray(before))
    return (
      Array.isArray(after) &&
      before.length === after.length &&
      before.every(
        (value, index) => index in after && sameLiteral(value, after[index])
      )
    );
  if (isObject(before)) {
    if (!isObject(after)) return false;
    const keys = Object.keys(before);
    return (
      keys.length === Object.keys(after).length &&
      keys.every(
        key =>
          Object.hasOwn(after, key) && sameLiteral(before[key]!, after[key])
      )
    );
  }
  return Object.is(before, after);
}

function isObject(value: unknown): value is DataAppManifest {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function firstStringLiteral(node: Node): Node | undefined {
  let first: Node | undefined;
  walk(node, {
    enter(child) {
      if (first) this.skip();
      else if (child.type === 'Literal' && typeof child.value === 'string')
        first = child;
    },
  });
  return first;
}

const escapes: Record<string, string> = {
  '\t': '\\t',
  '\v': '\\v',
  '\f': '\\f',
  '\b': '\\b',
  '\r': '\\r',
  '\n': '\\n',
  '\\': '\\\\',
  '"': '\\"',
  "'": "\\'",
  '`': '\\`',
  '\r\n': '\\r\\n',
};
// The parser reads source as well-formed Unicode, so an unpaired surrogate must
// be an escape to read back.
const unpaired =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
// Templates keep their line feeds; a `\r\n` or `\r` would read back as `\n`.
const escaped = {
  // oxlint-disable-next-line no-control-regex -- Control characters are escaped.
  "'": escapedBy(/[\\'\u0000-\u001f\u2028\u2029\u0085]/),
  // oxlint-disable-next-line no-control-regex -- Control characters are escaped.
  '"': escapedBy(/[\\"\u0000-\u001f\u2028\u2029\u0085]/),
  // oxlint-disable-next-line no-control-regex -- Control characters are escaped.
  '`': escapedBy(/\r\n|[\\`\u0000-\u0009\u000b-\u001f\u2028\u2029\u0085]/),
};
function escapedBy(delimited: RegExp): RegExp {
  return new RegExp(`${delimited.source}|${unpaired.source}`, 'g');
}

/**
 * A string or template literal that reads back as `value`. Only the delimiter,
 * backslashes, control characters, and line separators are escaped, so other
 * non-ASCII text stays readable.
 */
function quote(value: string, mark: keyof typeof escaped): string {
  const body = value.replace(escaped[mark], (match, offset: number) => {
    if (match === '\0')
      // A digit after `\0` would read as an octal escape.
      return /\d/.test(value[offset + 1] ?? '') ? '\\x00' : '\\0';
    return (
      escapes[match] ??
      `\\u${match.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}`
    );
  });
  return mark + (mark === '`' ? body.replaceAll('${', '\\${') : body) + mark;
}

function describe(path: Path): string {
  return path.length
    ? path
        .map((segment, index) =>
          typeof segment === 'number'
            ? `[${segment}]`
            : index
              ? `.${segment}`
              : segment
        )
        .join('')
    : 'The manifest';
}
