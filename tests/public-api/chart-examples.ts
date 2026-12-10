/**
 * The `/chart-legends` URL that renders only the named examples. The full page
 * renders dozens of charts, which on a loaded CI runner can take longer than an
 * action timeout, so each test renders only the charts it uses.
 */
export function chartExamples(
  names: readonly string[],
  { palette = false } = {}
) {
  const search = new URLSearchParams(names.map(name => ['example', name]));
  if (palette) search.set('palette', '');
  return `/chart-legends?${search}`;
}
