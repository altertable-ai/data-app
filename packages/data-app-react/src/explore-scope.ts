import {
  appUrlKeys,
  isRecord,
  type FilterCollection,
} from '@altertable/data-app/internal';

import type { FilterScope } from './filter-scope.ts';
import { searchParams, subscribeSearch, writeSearch } from './ui/search.ts';

/** The filter URL values one step changed; null restores a filter's default. */
export type ExploreStep = Readonly<Record<string, string | null>>;

const maxSteps = 20;
const maxLength = 16_384;

export type ExploreScope = FilterScope & {
  steps: () => readonly ExploreStep[];
  /** The filter values after the first `count` steps. */
  paramsAt: (count: number) => URLSearchParams;
  /** Go back to the first `count` steps. */
  truncate: (count: number) => void;
  /** Give the page the panel's filters, and close the panel. */
  applyToPage: () => void;
};

/** An Explore panel's filters: the page's, then the steps the reader took. The URL holds
 * the steps, so Back undoes one and a link opens the same data. */
export function createExploreScope(filters: FilterCollection): ExploreScope {
  const keys = new Set(
    Object.values(filters).flatMap(filter => filter.urlKeys)
  );

  function steps() {
    return parseSteps(searchParams().get(appUrlKeys.explore), keys);
  }
  function save(next: readonly ExploreStep[], mode?: 'push' | 'replace') {
    const used = next.filter(step => Object.keys(step).length > 0);
    writeSearch(
      { [appUrlKeys.explore]: used.length ? JSON.stringify(used) : null },
      mode
    );
  }
  function paramsAt(count: number) {
    return withSteps(searchParams(), steps().slice(0, count));
  }
  function params() {
    return paramsAt(maxSteps);
  }
  /** The filters of this view that the changes would really change. */
  function changed(changes: ExploreStep): ExploreStep {
    const current = params();
    return Object.fromEntries(
      Object.entries(changes).filter(
        ([key, value]) => keys.has(key) && current.get(key) !== (value || null)
      )
    );
  }

  return {
    params,
    paramsAt,
    steps,
    subscribe: subscribeSearch,
    /** A control edits the step that set its filter, or adds one. */
    write(changes, mode) {
      const page = searchParams();
      const next = steps().map(step => ({ ...step }));
      const added: Record<string, string | null> = {};
      for (const [key, value] of Object.entries(changed(changes))) {
        const owner = next.findLast(step => Object.hasOwn(step, key));
        if (page.get(key) === (value || null))
          for (const step of next) delete step[key];
        else (owner ?? added)[key] = value;
      }
      save(limited(next, added), mode);
    },
    narrow(changes) {
      save(limited(steps(), changed(changes)), 'push');
    },
    truncate(count) {
      save(steps().slice(0, count), 'push');
    },
    applyToPage() {
      writeSearch(
        {
          ...Object.assign({}, ...steps()),
          [appUrlKeys.explore]: null,
          [appUrlKeys.about]: null,
          [appUrlKeys.tab]: null,
        },
        'push'
      );
    },
  };
}

/** Open a subject's panel already narrowed by one step, which Back undoes. */
export function openExploration(subject: string, step: ExploreStep) {
  writeSearch(
    {
      [appUrlKeys.about]: subject,
      [appUrlKeys.tab]: null,
      [appUrlKeys.explore]: JSON.stringify([step]),
    },
    'push'
  );
}

/** Past the limit, the last step takes further changes. */
function limited(steps: readonly ExploreStep[], added: ExploreStep) {
  if (steps.length < maxSteps) return [...steps, added];
  return [...steps.slice(0, -1), { ...steps.at(-1), ...added }];
}

function withSteps(params: URLSearchParams, steps: readonly ExploreStep[]) {
  for (const step of steps)
    for (const [key, value] of Object.entries(step))
      if (value) params.set(key, value);
      else params.delete(key);
  return params;
}

/** The URL is untrusted: keep only this view's filters, whose own `read` checks values. */
function parseSteps(
  raw: string | null,
  keys: ReadonlySet<string>
): readonly ExploreStep[] {
  if (!raw || raw.length > maxLength) return [];
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(value)) return [];
  return value.slice(0, maxSteps).flatMap((item: unknown) => {
    if (!isRecord(item)) return [];
    const step = Object.fromEntries(
      Object.entries(item).filter(
        (entry): entry is [string, string | null] =>
          keys.has(entry[0]) &&
          (entry[1] === null || typeof entry[1] === 'string')
      )
    );
    return Object.keys(step).length ? [step] : [];
  });
}
