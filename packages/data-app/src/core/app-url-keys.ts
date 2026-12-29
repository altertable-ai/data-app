/** Search keys the runtime owns. Filter keys cannot start with this prefix. */
export const APP_URL_KEY_PREFIX = '_';

export const appUrlKeys = {
  view: '_view',
  about: '_about',
  tab: '_tab',
  /** The steps an open Explore panel took from the page's filters. */
  explore: '_explore',
  details: '_details',
  widget: '_widget',
  theme: '_theme',
  /** Prefixes of a dataset table's own state, followed by `.` and the
   * dataset's slug, as in `_sort.customers=arr:desc`. */
  tableSort: '_sort',
  tableFilters: '_filter',
  tableColumns: '_columns',
} as const;
