import { toDate } from './vega-lite-dates.ts';
import {
  datePattern,
  dayOfYear,
  numberPattern,
  weekOfYear,
} from './vega-lite-format.ts';

// Vega expressions, read into closures: a spec is data, so none of it may run
// as code. Only the names listed here exist.

type Scope = {
  datum: unknown;
  params: ReadonlyMap<string, unknown>;
};
type Expression = (scope: Scope) => unknown;
type Token = { kind: 'number' | 'text' | 'name' | 'sign'; text: string };

const longest = 10_000;
const deepest = 100;
/** Keeps generated text and lists small. */
const largest = 10_000;

/** Read an expression, or throw with the reason it is not supported. */
export function parseExpression(source: string): Expression {
  if (source.length > longest) throw new Error('this expression is too long.');
  const tokens = tokenize(source);
  let at = 0;
  let depth = 0;
  const result = ternary();
  if (at < tokens.length) unexpected();
  return result;

  function unexpected(): never {
    const token = tokens[at];
    throw new Error(
      token
        ? `unexpected "${token.text}" in this expression.`
        : 'this expression ends too soon.'
    );
  }

  function take(...signs: string[]) {
    const token = tokens[at];
    if (token?.kind !== 'sign' || !signs.includes(token.text)) return undefined;
    at += 1;
    return token.text;
  }

  function expect(sign: string) {
    if (!take(sign)) unexpected();
  }

  function ternary(): Expression {
    depth += 1;
    if (depth > deepest) throw new Error('this expression nests too deeply.');
    const test = binary(0);
    let read = test;
    if (take('?')) {
      const yes = ternary();
      expect(':');
      const no = ternary();
      read = scope => (test(scope) ? yes(scope) : no(scope));
    }
    depth -= 1;
    return read;
  }

  function binary(level: number): Expression {
    const signs = levels[level];
    if (!signs) return unary();
    let left = binary(level + 1);
    for (let sign = take(...signs); sign; sign = take(...signs)) {
      const [first, right] = [left, binary(level + 1)];
      if (sign === '&&') left = scope => first(scope) && right(scope);
      else if (sign === '||') left = scope => first(scope) || right(scope);
      else {
        const apply = operators[sign];
        if (!apply) return unexpected();
        left = scope => apply(first(scope), right(scope));
      }
    }
    return left;
  }

  function unary(): Expression {
    const sign = take('!', '-', '+', '~');
    if (!sign) return member();
    depth += 1;
    if (depth > deepest) throw new Error('this expression nests too deeply.');
    const value = unary();
    depth -= 1;
    if (sign === '!') return scope => !value(scope);
    if (sign === '-') return scope => -numeric(value(scope));
    if (sign === '+') return scope => numeric(value(scope));
    return scope => ~numeric(value(scope));
  }

  function member(): Expression {
    let value = primary();
    for (;;) {
      if (take('.')) {
        const token = tokens[at];
        if (token?.kind !== 'name') return unexpected();
        at += 1;
        const [owner, key] = [value, token.text];
        value = scope => property(owner(scope), key);
      } else if (take('[')) {
        const [owner, key] = [value, ternary()];
        expect(']');
        value = scope => property(owner(scope), key(scope));
      } else return value;
    }
  }

  function primary(): Expression {
    const token = tokens[at];
    if (!token) return unexpected();
    if (take('(')) {
      const value = ternary();
      expect(')');
      return value;
    }
    if (take('[')) {
      const items = list(']');
      return scope => items.map(item => item(scope));
    }
    if (take('{')) return record();
    at += 1;
    if (token.kind === 'number') {
      const value = Number(token.text);
      return () => value;
    }
    if (token.kind === 'text') return () => token.text;
    if (token.kind !== 'name') {
      at -= 1;
      return unexpected();
    }
    return take('(') ? call(token.text) : name(token.text);
  }

  function list(end: string) {
    const items: Expression[] = [];
    if (take(end)) return items;
    do items.push(ternary());
    while (take(','));
    expect(end);
    return items;
  }

  function record(): Expression {
    const entries: [string, Expression][] = [];
    if (!take('}')) {
      do {
        const key = tokens[at];
        if (!key || key.kind === 'sign') return unexpected();
        at += 1;
        expect(':');
        entries.push([key.text, ternary()]);
      } while (take(','));
      expect('}');
    }
    return scope =>
      Object.fromEntries(entries.map(([key, value]) => [key, value(scope)]));
  }

  function name(text: string): Expression {
    if (text === 'datum') return scope => scope.datum;
    if (Object.hasOwn(constants, text)) {
      const value = constants[text];
      return () => value;
    }
    return ({ params }) => {
      if (params.has(text)) return params.get(text);
      throw new Error(
        `"${text}" is not defined. Use datum.${text} for a column.`
      );
    };
  }

  function call(text: string): Expression {
    const args = list(')');
    const [test, yes, no] = args;
    if (text === 'if' && test && yes && no)
      return scope => (test(scope) ? yes(scope) : no(scope));
    if (!Object.hasOwn(functions, text))
      throw new Error(`the ${text}() function is not supported.`);
    const apply = functions[text];
    return scope => apply?.(...args.map(argument => argument(scope)));
  }
}

const levels = [
  ['||'],
  ['&&'],
  ['|'],
  ['^'],
  ['&'],
  ['==', '!=', '===', '!=='],
  ['<', '>', '<=', '>='],
  ['<<', '>>', '>>>'],
  ['+', '-'],
  ['*', '/', '%'],
];

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  const pattern =
    /\s*(?:(0[xX][\da-fA-F]+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)|([A-Za-z_$][\w$]*)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|(===|!==|>>>|==|!=|<=|>=|<<|>>|&&|\|\||[-+*/%!~<>&|^?:.,()[\]{}]))/y;
  const end = source.trimEnd().length;
  while (pattern.lastIndex < end) {
    const from = pattern.lastIndex;
    const match = pattern.exec(source);
    if (!match)
      throw new Error(
        `cannot read this expression at "${source.slice(from, from + 12).trim()}".`
      );
    const [, number, word, text, sign = ''] = match;
    if (number !== undefined) tokens.push({ kind: 'number', text: number });
    else if (word !== undefined) tokens.push({ kind: 'name', text: word });
    else if (text !== undefined)
      tokens.push({ kind: 'text', text: unescape(text.slice(1, -1)) });
    else tokens.push({ kind: 'sign', text: sign });
  }
  return tokens;
}

const escapes: Record<string, string> = { n: '\n', t: '\t', r: '\r' };

function unescape(text: string) {
  return text.replaceAll(
    /\\(?:u([\da-fA-F]{4})|(.))/g,
    (_, code: string | undefined, character: string) =>
      code
        ? String.fromCharCode(parseInt(code, 16))
        : (escapes[character] ?? character)
  );
}

/** Only a value's own data: never a method or a prototype. */
function property(owner: unknown, key: unknown): unknown {
  if (owner === null || owner === undefined)
    throw new Error(`cannot read "${textOf(key)}" of ${String(owner)}.`);
  if (typeof owner === 'string')
    return key === 'length' ? owner.length : owner[Number(key)];
  return typeof owner === 'object' && Object.hasOwn(owner, textOf(key))
    ? (owner as Record<string, unknown>)[textOf(key)]
    : undefined;
}

function numeric(value: unknown): number {
  if (value === undefined) return NaN;
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'object' && value !== null) return NaN;
  return Number(value);
}

function textOf(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return typeof value === 'object' && value !== null
    ? JSON.stringify(value)
    : String(value);
}

/** Dates come from queries as text, so text next to a date reads as one. */
function comparable(a: unknown, b: unknown): [unknown, unknown] {
  function read(value: unknown, other: unknown) {
    if (value instanceof Date) return value.getTime();
    return other instanceof Date && typeof value === 'string'
      ? (toDate(value)?.getTime() ?? NaN)
      : value;
  }
  return [read(a, b), read(b, a)];
}

function equal(a: unknown, b: unknown) {
  const [left, right] = comparable(a, b);
  return left === right;
}

function looselyEqual(a: unknown, b: unknown) {
  const [left, right] = comparable(a, b);
  if (left === null || left === undefined)
    return right === null || right === undefined;
  if (right === null || right === undefined) return false;
  if (typeof left === typeof right) return left === right;
  return numeric(left) === numeric(right);
}

function ordered(a: unknown, b: unknown, test: (order: number) => boolean) {
  const [left, right] = comparable(a, b);
  if (typeof left === 'string' && typeof right === 'string')
    return test(left < right ? -1 : left > right ? 1 : 0);
  const [low, high] = [numeric(left), numeric(right)];
  return !Number.isNaN(low) && !Number.isNaN(high) && test(low - high);
}

const operators: Record<string, (a: unknown, b: unknown) => unknown> = {
  '+': (a, b) =>
    typeof a === 'string' || typeof b === 'string'
      ? limited(textOf(a) + textOf(b))
      : numeric(a) + numeric(b),
  '-': (a, b) => numeric(a) - numeric(b),
  '*': (a, b) => numeric(a) * numeric(b),
  '/': (a, b) => numeric(a) / numeric(b),
  '%': (a, b) => numeric(a) % numeric(b),
  '&': (a, b) => numeric(a) & numeric(b),
  '|': (a, b) => numeric(a) | numeric(b),
  '^': (a, b) => numeric(a) ^ numeric(b),
  '<<': (a, b) => numeric(a) << numeric(b),
  '>>': (a, b) => numeric(a) >> numeric(b),
  '>>>': (a, b) => numeric(a) >>> numeric(b),
  '===': equal,
  '!==': (a, b) => !equal(a, b),
  '==': looselyEqual,
  '!=': (a, b) => !looselyEqual(a, b),
  '<': (a, b) => ordered(a, b, order => order < 0),
  '>': (a, b) => ordered(a, b, order => order > 0),
  '<=': (a, b) => ordered(a, b, order => order <= 0),
  '>=': (a, b) => ordered(a, b, order => order >= 0),
};

const constants: Record<string, unknown> = {
  true: true,
  false: false,
  null: null,
  undefined,
  NaN,
  Infinity,
  E: Math.E,
  LN2: Math.LN2,
  LN10: Math.LN10,
  LOG2E: Math.LOG2E,
  LOG10E: Math.LOG10E,
  PI: Math.PI,
  SQRT1_2: Math.SQRT1_2,
  SQRT2: Math.SQRT2,
  MIN_VALUE: Number.MIN_VALUE,
  MAX_VALUE: Number.MAX_VALUE,
};

function limited(text: string) {
  if (text.length > largest)
    throw new Error('this expression makes long text.');
  return text;
}

function listOf(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  throw new Error('this expression needs a list.');
}

function dated(read: (date: Date) => number) {
  return (value: unknown) => {
    const date = toDate(value);
    return date ? read(date) : NaN;
  };
}

function datetime(...values: unknown[]) {
  const [year, month = 0, date = 1, ...time] = values.map(numeric);
  if (values.length === 0) return new Date();
  if (values.length === 1) return toDate(values[0]) ?? new Date(NaN);
  const [hours = 0, minutes = 0, seconds = 0, milliseconds = 0] = time;
  return new Date(
    Date.UTC(year ?? NaN, month, date, hours, minutes, seconds, milliseconds)
  );
}

function formatDate(value: unknown, pattern: unknown) {
  const date = toDate(value);
  return date ? datePattern(textOf(pattern))(date) : 'Invalid Date';
}

const maths = [
  'abs',
  'acos',
  'asin',
  'atan',
  'atan2',
  'ceil',
  'cos',
  'exp',
  'floor',
  'hypot',
  'log',
  'max',
  'min',
  'pow',
  'round',
  'sin',
  'sqrt',
  'tan',
] as const;

const dateParts: Record<string, (value: unknown) => number> = {
  year: dated(date => date.getUTCFullYear()),
  quarter: dated(date => Math.floor(date.getUTCMonth() / 3) + 1),
  month: dated(date => date.getUTCMonth()),
  week: dated(weekOfYear),
  date: dated(date => date.getUTCDate()),
  day: dated(date => date.getUTCDay()),
  dayofyear: dated(dayOfYear),
  hours: dated(date => date.getUTCHours()),
  minutes: dated(date => date.getUTCMinutes()),
  seconds: dated(date => date.getUTCSeconds()),
  milliseconds: dated(date => date.getUTCMilliseconds()),
};

const functions: Record<string, (...args: unknown[]) => unknown> = {
  ...Object.fromEntries(
    maths.map(name => [
      name,
      (...args: unknown[]) =>
        (Math[name] as (...values: number[]) => number)(...args.map(numeric)),
    ])
  ),
  ...dateParts,
  ...Object.fromEntries(
    Object.entries(dateParts).map(([name, read]) => [`utc${name}`, read])
  ),
  time: dated(date => date.getTime()),
  now: () => Date.now(),
  datetime,
  utc: (...values) => datetime(...values).getTime(),
  timeOffset: (unit, date, step = 1) => {
    const start = toDate(date);
    const span = unitSpans[textOf(unit)];
    if (!start || !span) return new Date(NaN);
    const end = new Date(start);
    if (span.months)
      end.setUTCMonth(end.getUTCMonth() + span.months * numeric(step));
    else end.setTime(end.getTime() + (span.time ?? 0) * numeric(step));
    return end;
  },
  timeFormat: formatDate,
  utcFormat: formatDate,
  monthFormat: month =>
    datePattern('%B')(new Date(Date.UTC(2012, numeric(month)))),
  monthAbbrevFormat: month =>
    datePattern('%b')(new Date(Date.UTC(2012, numeric(month)))),
  dayFormat: day =>
    datePattern('%A')(new Date(Date.UTC(2012, 0, 1 + numeric(day)))),
  dayAbbrevFormat: day =>
    datePattern('%a')(new Date(Date.UTC(2012, 0, 1 + numeric(day)))),
  format: (value, pattern) => {
    const write = numberPattern(textOf(pattern));
    if (!write) throw new Error(`"${textOf(pattern)}" is not a number format.`);
    return write(numeric(value));
  },
  isNaN: value => Number.isNaN(numeric(value)),
  isFinite: value => Number.isFinite(numeric(value)),
  isValid: value =>
    value !== null && value !== undefined && !Number.isNaN(value),
  isDefined: (value?: unknown) => value !== undefined,
  isArray: value => Array.isArray(value),
  isBoolean: value => typeof value === 'boolean',
  isDate: value => value instanceof Date,
  isNumber: value => typeof value === 'number',
  isString: value => typeof value === 'string',
  isObject: value => typeof value === 'object' && value !== null,
  toBoolean: value =>
    value === null || value === ''
      ? null
      : value === 'false' || value === '0'
        ? false
        : Boolean(value),
  toDate: value =>
    value === null || value === '' ? null : (toDate(value)?.getTime() ?? NaN),
  toNumber: value => (value === null || value === '' ? null : numeric(value)),
  toString: (value: unknown) =>
    value === null || value === '' ? null : textOf(value),
  parseFloat: value => parseFloat(textOf(value)),
  parseInt: (value, radix) =>
    parseInt(textOf(value), radix === undefined ? undefined : numeric(radix)),
  clamp: (value, low, high) =>
    Math.max(numeric(low), Math.min(numeric(high), numeric(value))),
  length: value =>
    typeof value === 'string' || Array.isArray(value)
      ? value.length
      : undefined,
  lower: value => textOf(value).toLowerCase(),
  upper: value => textOf(value).toUpperCase(),
  trim: value => textOf(value).trim(),
  substring: (value, from, to) =>
    textOf(value).substring(
      numeric(from),
      to === undefined ? undefined : numeric(to)
    ),
  slice: (value, from, to) => {
    const [start, end] = [
      numeric(from),
      to === undefined ? undefined : numeric(to),
    ];
    return Array.isArray(value)
      ? value.slice(start, end)
      : textOf(value).slice(start, end);
  },
  split: (value, separator) => textOf(value).split(textOf(separator)),
  replace: (value, from, to) =>
    limited(textOf(value).replace(textOf(from), () => textOf(to))),
  indexof: (value, item) =>
    Array.isArray(value)
      ? value.indexOf(item)
      : textOf(value).indexOf(textOf(item)),
  lastindexof: (value, item) =>
    Array.isArray(value)
      ? value.lastIndexOf(item)
      : textOf(value).lastIndexOf(textOf(item)),
  pad: (value, size, fill = ' ', align = 'right') => {
    const text = textOf(value);
    const missing = Math.min(largest, numeric(size)) - text.length;
    if (!(missing > 0)) return text;
    const extra = textOf(fill).repeat(missing).slice(0, missing);
    const half = Math.floor(missing / 2);
    if (align === 'left') return extra + text;
    return align === 'center'
      ? extra.slice(0, half) + text + extra.slice(half)
      : text + extra;
  },
  truncate: (value, size, align = 'right', mark = '…') => {
    const [text, end] = [textOf(value), textOf(mark)];
    if (text.length <= numeric(size)) return text;
    const room = Math.max(0, numeric(size) - end.length);
    return align === 'left'
      ? end + text.slice(text.length - room)
      : text.slice(0, room) + end;
  },
  join: (value, separator = ',') =>
    limited(listOf(value).map(textOf).join(textOf(separator))),
  reverse: value => listOf(value).toReversed(),
  sort: value =>
    listOf(value).toSorted((a, b) =>
      ordered(a, b, order => order < 0)
        ? -1
        : ordered(a, b, order => order > 0)
          ? 1
          : 0
    ),
  peek: value => listOf(value).at(-1),
  extent: value => {
    const numbers = listOf(value).map(numeric).filter(Number.isFinite);
    return [
      numbers.reduce((low, number) => Math.min(low, number), Infinity),
      numbers.reduce((high, number) => Math.max(high, number), -Infinity),
    ];
  },
  span: value => {
    const range = listOf(value);
    return numeric(range.at(-1)) - numeric(range[0]);
  },
  inrange: (value, range) => {
    const [first, last] = [
      numeric(listOf(range)[0]),
      numeric(listOf(range).at(-1)),
    ];
    const number = numeric(value);
    return number >= Math.min(first, last) && number <= Math.max(first, last);
  },
  sequence: (...values) => {
    const numbers = values.map(numeric);
    const [start = 0, stop = 0, step = 1] =
      numbers.length === 1 ? [0, numbers[0]] : numbers;
    const size = Math.max(0, Math.ceil((stop - start) / step));
    if (!(size <= largest))
      throw new Error('sequence() makes too many values.');
    return Array.from({ length: size }, (_, index) => start + index * step);
  },
};

const unitSpans: Record<string, { months?: number; time?: number }> = {
  year: { months: 12 },
  quarter: { months: 3 },
  month: { months: 1 },
  week: { time: 604_800_000 },
  day: { time: 86_400_000 },
  date: { time: 86_400_000 },
  hours: { time: 3_600_000 },
  minutes: { time: 60_000 },
  seconds: { time: 1000 },
  milliseconds: { time: 1 },
};
