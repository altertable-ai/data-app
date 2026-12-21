import { formatNumber, type MetricFormat } from '@altertable/data-app/format';
import { numberFormat } from '@altertable/data-app/format';

/** Use one magnitude for every tick, and enough precision to distinguish them. */
export function axisValueFormatter(
  values: readonly number[],
  format?: MetricFormat
) {
  const magnitude = Math.max(0, ...values.map(Math.abs));
  const compact =
    format?.kind !== 'ratio' &&
    !(format?.kind === 'count' && format.compact === false);
  const exponent =
    compact && magnitude >= 1000
      ? Math.min(12, Math.floor(Math.log10(magnitude) / 3) * 3)
      : 0;
  const divisor = 10 ** exponent;
  const sorted = [...new Set(values)].sort((a, b) => a - b);
  let step = Infinity;
  let previous: number | undefined;
  for (const value of sorted) {
    if (previous !== undefined) step = Math.min(step, value - previous);
    previous = value;
  }
  const displayStep = (step / divisor) * (format?.kind === 'ratio' ? 100 : 1);
  const digits =
    Number.isFinite(displayStep) && displayStep > 0
      ? Math.min(20, Math.max(0, -Math.floor(Math.log10(displayStep)) + 1))
      : 2;
  const locale = format?.locale ?? 'en-US';
  const options: Intl.NumberFormatOptions = {
    maximumFractionDigits: digits,
    minimumFractionDigits: 0,
    ...(format?.kind === 'currency'
      ? { style: 'currency', currency: format.currency }
      : {}),
    ...(format?.kind === 'ratio' ? { style: 'percent' } : {}),
  };
  const formatter = numberFormat(locale, options);
  return (value: unknown) => {
    if (typeof value !== 'number') return String(value);
    if (!Number.isFinite(value)) return formatNumber(value);
    return scaled(formatter, value, exponent);
  };
}

/** One value in three significant digits, scaled like the axis: "$57.6k". */
export function compactValue(value: number, format?: MetricFormat) {
  const magnitude = Math.abs(value);
  const exponent =
    magnitude >= 1000
      ? Math.min(12, Math.floor(Math.log10(magnitude) / 3) * 3)
      : 0;
  const formatter = numberFormat(format?.locale ?? 'en-US', {
    maximumSignificantDigits: 3,
    ...(format?.kind === 'currency'
      ? { style: 'currency', currency: format.currency }
      : {}),
  });
  return scaled(formatter, value, exponent);
}

/** Formats `value` divided by 10^exponent, with its k/M/B/T suffix after the digits. */
function scaled(formatter: Intl.NumberFormat, value: number, exponent: number) {
  // Exponent 0 reads index -1, which charAt returns as no suffix.
  const suffix = 'kMBT'.charAt(exponent / 3 - 1);
  const parts = formatter.formatToParts(
    value === 0 ? 0 : value / 10 ** exponent
  );
  const index = parts.findLastIndex(
    part => part.type === 'integer' || part.type === 'fraction'
  );
  return parts
    .map((part, i) => part.value + (i === index && value !== 0 ? suffix : ''))
    .join('');
}

/** A fraction of a total as a percentage, such as "12.5%". */
export function shareText(share: number) {
  return numberFormat('en-US', {
    style: 'percent',
    maximumFractionDigits: 1,
  }).format(share);
}
