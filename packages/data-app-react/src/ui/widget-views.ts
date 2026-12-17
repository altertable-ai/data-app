import { useAuthoringWarning } from '@altertable/data-app-visualization/internal';
import { assertAuthoring } from '@altertable/data-app/internal';

/** The selected tab, or the first one when the selection names no tab. */
export function useSelectedWidgetView(
  label: string,
  views: readonly { id: string }[],
  selected: string
) {
  const ids = new Set(views.map(view => view.id));
  const [first] = views;
  assertAuthoring(
    first && ids.size === views.length && views.every(view => !!view.id.trim()),
    'Widget tab IDs must be nonempty and unique.'
  );
  const known = ids.has(selected);
  useAuthoringWarning(
    `${label} tabs`,
    known ? undefined : `Unknown widget tab ${selected}; showing ${first.id}.`
  );
  return known ? selected : first.id;
}
