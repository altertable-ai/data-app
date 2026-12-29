import type { HistoryMode } from '@altertable/data-app/internal';
import { createContext } from 'react';

import { searchParams, subscribeSearch, writeSearch } from './ui/search.ts';

type SearchChanges = Record<string, string | null>;

/** Where filters are read and written: the page's URL, or an Explore panel that keeps
 * its own values over the page's. Controls, views, and actions all go through it. */
export type FilterScope = {
  params: () => URLSearchParams;
  /** The time relative ranges count from; otherwise each view takes its own. */
  reference?: Date;
  subscribe: (listener: () => void) => () => void;
  /** Change filter values, as a control does. */
  write: (changes: SearchChanges, mode?: HistoryMode) => void;
  /** Narrow to what a reader picked in the data, which Back undoes. `pinned` names the
   * filter that now keeps a single member. */
  narrow: (changes: SearchChanges, pinned?: string) => void;
};

export const pageScope: FilterScope = {
  params: searchParams,
  subscribe: subscribeSearch,
  write: writeSearch,
  narrow: changes => writeSearch(changes, 'push'),
};

export const FilterScopeContext = createContext(pageScope);
