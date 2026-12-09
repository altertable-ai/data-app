import { KEY_SEPARATOR } from '@altertable/data-app/internal';
import { createContext } from 'react';

import { matchSearchText } from './ui/searchItems.ts';
import type { SearchSuggestion } from './ui/SearchTypeahead.tsx';

/** `<DataApp showSearchSuggestions>`: the first declared search suggests filter values. */
export const SearchSuggestionsContext = createContext(false);

/** The search the primary view displays: its tables mark the query, and the search
 * field states the scope it narrowed the page to. */
export const DisplayedSearchContext = createContext<{
  owner: object;
  query: string;
  scope: string;
} | null>(null);

/** A scope filter whose values the search can suggest. Each option carries the
 * filter value that selecting it applies. */
export type SearchRefinement = {
  name: string;
  label: string;
  options: readonly { id: string; label: string; value: unknown }[];
};

/** Filter values whose labels match the query: values with a word starting with
 * the query first, then the others, in declaration order within each rank. */
export function suggestRefinements(
  refinements: readonly SearchRefinement[],
  query: string,
  select: (name: string, value: unknown) => void
): SearchSuggestion[] {
  if (!query.trim()) return [];
  return refinements
    .flatMap(refinement =>
      refinement.options.flatMap(option => {
        const { ranges } = matchSearchText(option.label, query);
        if (!ranges.length) return [];
        const startsWord = ranges.some(
          range =>
            range.start === 0 ||
            /[\s\p{P}]/u.test(option.label[range.start - 1] ?? '')
        );
        return [{ refinement, option, rank: startsWord ? 0 : 1 }];
      })
    )
    .sort((left, right) => left.rank - right.rank)
    .slice(0, 6)
    .map(({ refinement, option }) => ({
      id: [refinement.name, option.id].join(KEY_SEPARATOR),
      title: option.label,
      description: refinement.label,
      onSelect: () => select(refinement.name, option.value),
    }));
}
