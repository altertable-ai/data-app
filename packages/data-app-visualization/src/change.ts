/** How a value moved from its previous period, as a reader sees it. */
export type Change = {
  text: string;
  tone: 'positive' | 'negative' | 'neutral';
};

/** The percent change from `before`, colored only when the direction is known
 * to be good or bad news. A value after a missing or zero `before` reads as new, and
 * nothing in either period as no change. */
export function changeOf(
  value: number,
  before: number | null | undefined,
  favorableDirection: 'up' | 'down' | undefined
): Change | undefined {
  if (before === undefined) return undefined;
  if (before === null || before === 0)
    return value === 0 ? undefined : { text: 'New', tone: 'neutral' };
  const percent = Math.round(((value - before) / Math.abs(before)) * 100);
  const text = `${percent > 0 ? '+' : percent < 0 ? '−' : ''}${Math.abs(percent)}%`;
  // Changes that round to 0% are not worth a color.
  if (percent === 0 || !favorableDirection) return { text, tone: 'neutral' };
  return {
    text,
    tone:
      percent > 0 === (favorableDirection === 'up') ? 'positive' : 'negative',
  };
}
