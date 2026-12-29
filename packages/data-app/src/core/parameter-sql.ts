import type { QueryParameters, QueryParameterValue } from './queries.ts';

/** Write a query's parameter values into its SQL, so the statement runs on its own,
 * such as in a query editor. Strings, comments, and unknown parameters stay as written. */
export function inlineQueryParameters(
  statement: string,
  params: QueryParameters = {}
): string {
  let sql = '';
  let end = 0;
  for (const { name, start } of parameterReferences(statement)) {
    const value = Object.hasOwn(params, name) ? params[name] : undefined;
    if (value === undefined) continue;
    sql += statement.slice(end, start) + sqlLiteral(value);
    end = start + 1 + name.length;
  }
  return sql + statement.slice(end);
}

function sqlLiteral(value: QueryParameterValue): string {
  if (value === null) return 'NULL';
  if (typeof value === 'string') return `'${value.replaceAll("'", "''")}'`;
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  // Parentheses keep `-$amount` from becoming a `--` comment.
  return value < 0 ? `(${value})` : String(value);
}

/** Find SDK-only parameter syntax in SQL code, ignoring strings and comments. */
export function unsupportedParameterReference(
  statement: string
): string | null {
  for (const { text, sdkOnly } of parameterReferences(statement))
    if (sdkOnly) return text;
  return null;
}

type ParameterReference = {
  name: string;
  /** Where the parameter's `$` is in the statement. */
  start: number;
  /** The reference with any SDK-only suffix, such as `$period.from`. */
  text: string;
  sdkOnly: boolean;
};

/** Each `$name` in SQL code, in order, skipping strings, comments, and quoted or
 * plain identifiers, which may contain `$`. */
function* parameterReferences(
  statement: string
): Generator<ParameterReference, void> {
  const token =
    /[eE]'(?:\\.|''|[^'\\])*'|'(?:''|[^'])*'|"(?:""|[^"])*"|[\p{L}_][\p{L}\p{N}_$]*|\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$|--[^\n]*(?:\n|$)|\/\*|\$([A-Za-z0-9_]+)(?:\.(from|to)\b|\.matches\(\s*([A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*)\s*\))?/gsu;
  for (
    let match = token.exec(statement);
    match;
    match = token.exec(statement)
  ) {
    const text = match[0];
    if (text === '/*') {
      let depth = 1;
      let end = token.lastIndex;
      while (depth && end < statement.length) {
        if (statement.slice(end, end + 2) === '/*') {
          depth++;
          end += 2;
        } else if (statement.slice(end, end + 2) === '*/') {
          depth--;
          end += 2;
        } else end++;
      }
      token.lastIndex = end;
    } else if (/^\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$$/.test(text)) {
      const closing = statement.indexOf(text, token.lastIndex);
      token.lastIndex = closing < 0 ? statement.length : closing + text.length;
    } else if (match[1])
      yield {
        name: match[1],
        start: match.index,
        text,
        sdkOnly: Boolean(match[2] ?? match[3]),
      };
  }
}
