/** The longest start of `text` that fits `width` with an ellipsis, or all of
 * it when it fits. */
export function fitText(
  text: string,
  width: number,
  measure: (text: string) => number
) {
  if (measure(text) <= width) return text;
  let low = 0;
  let high = text.length;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (measure(`${text.slice(0, middle).trimEnd()}…`) <= width) low = middle;
    else high = middle - 1;
  }
  return `${text.slice(0, low).trimEnd()}…`;
}
