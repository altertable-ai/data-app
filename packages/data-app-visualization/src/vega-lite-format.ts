import { formatNumber } from '@altertable/data-app/format';

const numberSyntax =
  /^(?:(.)?([<>=^]))?([+\-( ])?([$#])?(0)?(\d+)?(,)?(?:\.(\d+))?(~)?([a-zA-Z%])?$/;
const prefixes = [
  'y',
  'z',
  'a',
  'f',
  'p',
  'n',
  'µ',
  'm',
  '',
  'k',
  'M',
  'G',
  'T',
  'P',
  'E',
  'Z',
  'Y',
];
/** Radix types and the text `#` puts before them. */
const radixes: Record<string, [number, string]> = {
  b: [2, '0b'],
  o: [8, '0o'],
  x: [16, '0x'],
  X: [16, '0X'],
};

/** A d3 number format, such as `,.2f` or `.1%`; undefined if it is not one. */
export function numberPattern(
  pattern: string
): ((value: number) => string) | undefined {
  const match = numberSyntax.exec(pattern);
  if (!match) return undefined;
  const [, , , sign = '-', symbol, zero, size] = match;
  let [, fill = ' ', align = '>', , , , , comma] = match;
  let type = match[10];
  let trim = match[9] !== undefined;
  const precision = match[8];
  if (type === 'n') [comma, type] = [',', 'g'];
  if (type === undefined) [trim, type] = [true, 'g'];
  if (!/[%bcdefgoprsxX]/.test(type)) return undefined;
  if (zero) [fill, align] = ['0', '='];
  const width = Math.min(200, Number(size ?? 0));
  const places = Math.min(
    20,
    precision === undefined ? (match[10] ? 6 : 12) : Number(precision)
  );
  const digits = /[gprs]/.test(type) ? Math.max(1, places) : places;
  const kind = type;
  return value => {
    if (kind === 'c') return String(value);
    const size = Math.abs(value);
    let [body, suffix] = write(size, kind, digits);
    if (trim)
      body = body.replace(/(\.\d*?)0+(?=$|e)/, '$1').replace(/\.(?=$|e)/, '');
    const negative = (value < 0 || Object.is(value, -0)) && Number(body) !== 0;
    const open =
      (negative ? (sign === '(' ? '(' : '−') : /[+ ]/.test(sign) ? sign : '') +
      (symbol === '$' ? '$' : symbol === '#' ? (radixes[kind]?.[1] ?? '') : '');
    suffix += negative && sign === '(' ? ')' : '';
    const [, whole = body, rest = ''] = /^(\d+)(.*)$/.exec(body) ?? [];
    const grouped = comma ? whole.replaceAll(/\B(?=(\d{3})+$)/g, ',') : whole;
    const text = grouped + rest;
    const missing = Math.max(
      0,
      width - open.length - text.length - suffix.length
    );
    const pad = fill.repeat(missing);
    if (align === '=') return open + pad + text + suffix;
    if (align === '<') return open + text + suffix + pad;
    if (align === '^') {
      const half = missing >> 1;
      return pad.slice(0, half) + open + text + suffix + pad.slice(half);
    }
    return pad + open + text + suffix;
  };
}

/** A positive number's digits, and what follows them. */
function write(value: number, type: string, digits: number): [string, string] {
  if (!Number.isFinite(value)) return [String(value), ''];
  const radix = radixes[type];
  if (radix) {
    const text = Math.round(value).toString(radix[0]);
    return [type === 'X' ? text.toUpperCase() : text, ''];
  }
  switch (type) {
    case 'd':
      return [Math.round(value).toFixed(0), ''];
    case 'e':
      return [value.toExponential(digits), ''];
    case 'f':
      return [value.toFixed(digits), ''];
    case '%':
      return [(value * 100).toFixed(digits), '%'];
    case 'g':
      return [value.toPrecision(digits), ''];
    case 'r':
      return [rounded(value, digits), ''];
    case 'p':
      return [rounded(value * 100, digits), '%'];
    default: {
      if (value === 0) return [value.toFixed(digits - 1), ''];
      // Rounding can reach the next prefix, as 999.9 does in ".2s".
      const power = Number(
        value.toExponential(digits - 1).split('e')[1] ?? '0'
      );
      const step = Math.max(-8, Math.min(8, Math.floor(power / 3)));
      return [
        rounded(value / 10 ** (step * 3), digits),
        prefixes[step + 8] ?? '',
      ];
    }
  }
}

/** Decimal digits to a number of significant ones. */
function rounded(value: number, digits: number) {
  if (value === 0) return value.toFixed(Math.max(0, digits - 1));
  const exponential = value.toExponential(digits - 1);
  const power = Number(exponential.split('e')[1]);
  return Number(exponential).toFixed(
    Math.min(100, Math.max(0, digits - 1 - power))
  );
}

/** Numbers without a pattern, with the decimals that tell them apart. */
export function plainNumber(value: number) {
  const size = Math.abs(value);
  return formatNumber(value, {
    maximumFractionDigits:
      size > 0 && size < 1 ? Math.min(20, 2 - Math.floor(Math.log10(size))) : 2,
  });
}

/** What a bin covers, such as "50–60", as precise as its size needs. */
export function numberRange(
  from: number,
  to: number,
  format?: (value: unknown) => string
) {
  const digits = Math.ceil(-Math.log10(to - from)) + 1;
  const write =
    format ??
    ((value: number) =>
      formatNumber(value, {
        maximumFractionDigits: Math.min(100, Math.max(0, digits)),
      }));
  return `${write(from)}${from < 0 ? ' to ' : '–'}${write(to)}`;
}

/** Dates without a pattern, with a time unless it is midnight. */
export function dateName(date: Date) {
  return datePattern(
    date.getTime() % dayLength ? '%b %-d, %Y, %H:%M' : '%b %-d, %Y'
  )(date);
}

export const dayLength = 86_400_000;

export function yearStart(year: number) {
  return new Date(Date.UTC(year, 0)).setUTCFullYear(year);
}

export function dayOfYear(date: Date) {
  const start = yearStart(date.getUTCFullYear());
  return Math.floor((date.getTime() - start) / dayLength) + 1;
}

/** Weeks start on Sunday; days before the year's first Sunday are week 0. */
export function weekOfYear(date: Date) {
  return Math.floor((dayOfYear(date) + 6 - date.getUTCDay()) / 7);
}

export const months = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
export const weekdays = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

function pad(value: number, size = 2, fill = '0') {
  return String(value).padStart(size, fill);
}

function isoWeek(date: Date): [year: number, week: number] {
  // The ISO year of a week is the one its Thursday falls in.
  const thursday = new Date(date);
  thursday.setUTCDate(date.getUTCDate() + 4 - (date.getUTCDay() || 7));
  return [
    thursday.getUTCFullYear(),
    Math.floor((dayOfYear(thursday) - 1) / 7) + 1,
  ];
}

const directives: Record<string, (date: Date) => string> = {
  a: date => (weekdays[date.getUTCDay()] ?? '').slice(0, 3),
  A: date => weekdays[date.getUTCDay()] ?? '',
  b: date => (months[date.getUTCMonth()] ?? '').slice(0, 3),
  B: date => months[date.getUTCMonth()] ?? '',
  c: datePattern('%x, %X'),
  d: date => pad(date.getUTCDate()),
  e: date => pad(date.getUTCDate(), 2, ' '),
  f: date => `${pad(date.getUTCMilliseconds(), 3)}000`,
  g: date => pad(isoWeek(date)[0] % 100),
  G: date => String(isoWeek(date)[0]),
  H: date => pad(date.getUTCHours()),
  I: date => pad(date.getUTCHours() % 12 || 12),
  j: date => pad(dayOfYear(date), 3),
  L: date => pad(date.getUTCMilliseconds(), 3),
  m: date => pad(date.getUTCMonth() + 1),
  M: date => pad(date.getUTCMinutes()),
  p: date => (date.getUTCHours() < 12 ? 'AM' : 'PM'),
  q: date => String(Math.floor(date.getUTCMonth() / 3) + 1),
  Q: date => String(date.getTime()),
  s: date => String(Math.floor(date.getTime() / 1000)),
  S: date => pad(date.getUTCSeconds()),
  u: date => String(date.getUTCDay() || 7),
  U: date => pad(weekOfYear(date)),
  V: date => pad(isoWeek(date)[1]),
  w: date => String(date.getUTCDay()),
  W: date =>
    pad(Math.floor((dayOfYear(date) + 6 - ((date.getUTCDay() + 6) % 7)) / 7)),
  x: datePattern('%-m/%-d/%Y'),
  X: datePattern('%-I:%M:%S %p'),
  y: date => pad(date.getUTCFullYear() % 100),
  Y: date => pad(date.getUTCFullYear(), 4),
  Z: () => '+0000',
  '%': () => '%',
};

/** A d3 time format, such as `%b %Y`, in UTC. */
export function datePattern(pattern: string): (date: Date) => string {
  return date =>
    pattern.replaceAll(/%([-_0]?)([a-zA-Z%])/g, (all, flag: string, key) => {
      const text = directives[key]?.(date);
      if (text === undefined) return all;
      const bare = text.replace(/^[0 ]+(?=\d)/, '');
      if (flag === '-') return bare;
      return flag === '_' ? bare.padStart(text.length) : text;
    });
}
