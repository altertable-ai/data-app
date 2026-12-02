/**
 * In a 4 MB worker thread stack, oxc-parser 0.161.0 aborts the whole process
 * after about 1,300 nested namespaces or 1,800 nested functions or template
 * substitutions; plain arrays last until about 3,500. This limit keeps a
 * fivefold margin and is far beyond hand-written app source.
 */
const MAX_DEPTH = 256;

const lineBreak = /[\n\r\u2028\u2029]/;
const closers: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
/** After these words, `/` starts a regular expression. */
const operatorWords = new Set([
  'return',
  'typeof',
  'instanceof',
  'in',
  'of',
  'new',
  'delete',
  'void',
  'throw',
  'case',
  'do',
  'else',
  'yield',
  'await',
]);

/**
 * The offset where `source` nests brackets or template substitutions too deeply
 * for oxc-parser to read it on a 4 MB thread stack, or null. Check before
 * parsing: a stack overflow there aborts the process. Strings, comments, and
 * regular expressions are skipped. Keep in sync with the copy in
 * data-app-manifest.
 */
export function findExcessiveNesting(source: string): number | null {
  // Open brackets; '`' marks a template literal, '${' its substitution.
  const stack: string[] = [];
  // Whether `/` starts a regular expression rather than a division.
  let expectsExpression = true;
  let index = 0;
  while (index < source.length) {
    const char = source[index]!;
    if (stack.at(-1) === '`') {
      if (char === '\\') index += 2;
      else if (char === '`') {
        stack.pop();
        expectsExpression = false;
        index++;
      } else if (source.startsWith('${', index)) {
        stack.push('${');
        if (stack.length > MAX_DEPTH) return index;
        index += 2;
      } else index++;
      continue;
    }
    if (/\s/.test(char)) {
      index++;
    } else if (source.startsWith('//', index)) {
      index = lineEnd(source, index);
    } else if (source.startsWith('/*', index)) {
      const end = source.indexOf('*/', index + 2);
      index = end < 0 ? source.length : end + 2;
    } else if (char === '"' || char === "'") {
      index = stringEnd(source, index, char);
      expectsExpression = false;
    } else if (char === '/' && expectsExpression) {
      index = regExpEnd(source, index);
      expectsExpression = false;
    } else if (/[\w$]/.test(char)) {
      const start = index;
      while (index < source.length && /[\w$]/.test(source[index]!)) index++;
      expectsExpression = operatorWords.has(source.slice(start, index));
    } else {
      if (char === '(' || char === '[' || char === '{' || char === '`') {
        stack.push(char);
        if (stack.length > MAX_DEPTH) return index;
      } else if (char === '}' && stack.at(-1) === '${') stack.pop();
      // A mismatched closer is a syntax error; keeping the stack is safe.
      else if (closers[char] && stack.at(-1) === closers[char]) stack.pop();
      expectsExpression = char !== ')' && char !== ']' && char !== '}';
      index++;
    }
  }
  return null;
}

function lineEnd(source: string, index: number): number {
  while (index < source.length && !lineBreak.test(source[index]!)) index++;
  return index;
}

/** Strings end at their quote or, unterminated, at the line end. */
function stringEnd(source: string, index: number, quote: string): number {
  for (index++; index < source.length; index++) {
    const char = source[index]!;
    if (char === quote) return index + 1;
    if (char === '\\') index++;
    else if (lineBreak.test(char)) return index;
  }
  return index;
}

function regExpEnd(source: string, index: number): number {
  let inClass = false;
  for (index++; index < source.length; index++) {
    const char = source[index]!;
    if (lineBreak.test(char)) return index;
    if (char === '\\') index++;
    else if (char === '[') inClass = true;
    else if (char === ']') inClass = false;
    else if (char === '/' && !inClass) return index + 1;
  }
  return index;
}
