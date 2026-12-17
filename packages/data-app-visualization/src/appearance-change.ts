/** Calls `onChange` whenever what a drawing reads from styles may have changed:
 * attributes on the root, such as `data-atbl-theme` or `data-atbl-radius`, the
 * system color scheme, or web fonts that finish loading. Returns the cleanup. */
export function observeAppearance(onChange: () => void): () => void {
  const root = new MutationObserver(onChange);
  root.observe(document.documentElement, { attributes: true });
  const scheme = matchMedia('(prefers-color-scheme: dark)');
  scheme.addEventListener('change', onChange);
  document.fonts.addEventListener('loadingdone', onChange);
  return () => {
    root.disconnect();
    scheme.removeEventListener('change', onChange);
    document.fonts.removeEventListener('loadingdone', onChange);
  };
}
