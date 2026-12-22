/** The first position in ascending `values[start, end)` at or past `target`. */
export function lowerBound(
  values: ArrayLike<number>,
  target: number,
  start = 0,
  end = values.length
) {
  let low = start;
  let high = end;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if ((values[middle] ?? 0) < target) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** The first position in ascending `values` past `target`. */
export function upperBound(values: readonly number[], target: number) {
  let low = 0;
  let high = values.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if ((values[middle] ?? 0) <= target) low = middle + 1;
    else high = middle;
  }
  return low;
}
