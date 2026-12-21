import { KEY_SEPARATOR } from '@altertable/data-app/internal';
import { createContext } from 'react';

import { searchItems } from './ui/searchItems.ts';
import type { SearchSuggestion } from './ui/SearchTypeahead.tsx';

/** `<DataApp showSearchSuggestions>`: the first declared search suggests filter values. */
export const SearchSuggestionsContext = createContext(false);

/** The search the primary view displays: its tables mark the query, and the search
 * field states the scope it narrowed the page to. */
export const DisplayedSearchContext = createContext<{
  owner: object;
  query: string;
  scope: string;
  /** Searches the page for another query; an empty one clears the search. */
  setSearch?: (query: string) => void;
} | null>(null);

/** A scope filter whose values the search can suggest. Each option carries the
 * filter value that selecting it applies. */
export type SearchRefinement = {
  name: string;
  label: string;
  options: readonly { id: string; label: string; value: unknown }[];
};

/** Filter values whose labels contain every word of the query, like `searchItems`:
 * values with a word starting with a match first, then the others, in
 * declaration order within each rank. */
export function suggestRefinements(
  refinements: readonly SearchRefinement[],
  query: string,
  select: (name: string, value: unknown) => void
): SearchSuggestion[] {
  if (!query.trim()) return [];
  const values = refinements.flatMap(refinement =>
    refinement.options.map(option => ({ refinement, option }))
  );
  return searchItems(values, query, {
    attributes: [{ name: 'label', getter: value => value.option.label }],
  })
    .map(({ item, matches }) => {
      const label = item.option.label;
      const startsWord = (matches.label?.ranges ?? []).some(
        range =>
          range.start === 0 || /[\s\p{P}]/u.test(label[range.start - 1] ?? '')
      );
      return { ...item, rank: startsWord ? 0 : 1 };
    })
    .sort((left, right) => left.rank - right.rank)
    .slice(0, 6)
    .map(({ refinement, option }) => ({
      id: [refinement.name, option.id].join(KEY_SEPARATOR),
      title: option.label,
      description: refinement.label,
      onSelect: () => select(refinement.name, option.value),
    }));
}
