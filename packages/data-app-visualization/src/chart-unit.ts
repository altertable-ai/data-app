/** What a chart's values count, such as "visits", or its singular and plural
 * forms, such as `{ one: 'visit', other: 'visits' }`, for counts of one. */
export type ChartUnit = string | { one: string; other: string };

const pluralRules = new Intl.PluralRules('en-US');

/** The unit's name for a count; without a count, as headings read it. */
export function unitFor(unit: ChartUnit, count?: number) {
  if (typeof unit === 'string') return unit;
  return count !== undefined && pluralRules.select(count) === 'one'
    ? unit.one
    : unit.other;
}

/** A formatted amount with the unit that fits its count, such as "1 visit". */
export function withUnit(text: string, count: number, unit: ChartUnit) {
  return `${text} ${unitFor(unit, count)}`;
}
