/** Calls `onChange` whenever what a drawing reads from styles may have changed:
 * attributes on the root, such as `data-atbl-theme` or `data-atbl-radius`, the
 * system color scheme, or web fonts that finish loading. Returns the cleanup.
 * The root's inline style counts only for custom properties, fonts, and the
 * color scheme: a menu that locks page scrolling writes `overflow` there, and
 * redrawing every chart for it made menus slow to open and close. */
export function observeAppearance(onChange: () => void): () => void {
  const element = document.documentElement;
  let styled = rootAppearance(element);
  const root = new MutationObserver(records => {
    const next = rootAppearance(element);
    if (
      next === styled &&
      records.every(record => record.attributeName === 'style')
    )
      return;
    styled = next;
    onChange();
  });
  root.observe(element, { attributes: true });
  const scheme = matchMedia('(prefers-color-scheme: dark)');
  scheme.addEventListener('change', onChange);
  document.fonts.addEventListener('loadingdone', onChange);
  return () => {
    root.disconnect();
    scheme.removeEventListener('change', onChange);
    document.fonts.removeEventListener('loadingdone', onChange);
  };
}

/** The root's inline declarations that can change how charts look. */
function rootAppearance(element: HTMLElement) {
  const { style } = element;
  const declarations: string[] = [];
  for (const name of style)
    if (
      name.startsWith('--') ||
      name.startsWith('font') ||
      name === 'color-scheme'
    )
      declarations.push(`${name}:${style.getPropertyValue(name)}`);
  return declarations.join(';');
}
