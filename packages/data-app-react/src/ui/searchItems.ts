import fuzzysort from 'fuzzysort';

export type SearchRange = { start: number; end: number };
/** The exact displayed text and its offsets stay together for safe rendering. */
export type SearchMatchValue = { text: string; ranges: readonly SearchRange[] };
export type SearchAttribute<Item> = {
  name: string;
  getter: (item: Item) => string;
  weight?: number;
};
export type SearchHit<Item> = {
  item: Item;
  score: number;
  /** Render displayed fields with <SearchMatch match={hit.matches.fieldName} />. */
  matches: Record<string, SearchMatchValue>;
};
export type SearchItemsOptions<Item> = {
  attributes: readonly [SearchAttribute<Item>, ...SearchAttribute<Item>[]];
  /** Literal filtering preserves source order; fuzzy search ranks discovery results. */
  mode?: 'literal' | 'fuzzy';
  limit?: number;
  fuzzyThreshold?: number;
};

function mergeRanges(ranges: SearchRange[]): SearchRange[] {
  const sorted = ranges.sort((a, b) => a.start - b.start || a.end - b.end);
  const merged: SearchRange[] = [];
  for (const range of sorted) {
    const previous = merged.at(-1);
    if (previous && range.start <= previous.end)
      previous.end = Math.max(previous.end, range.end);
    else merged.push({ ...range });
  }

  return merged;
}

/** Fold accents without losing offsets into the original string. */
function fold(text: string) {
  let value = '';
  const offsets: SearchRange[] = [];
  let start = 0;
  for (const original of text) {
    const end = start + original.length;
    const normalized = original
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLocaleLowerCase();
    for (let index = 0; index < normalized.length; index++)
      offsets.push({ start, end });
    value += normalized;
    start = end;
  }

  return { value, offsets };
}

function literalRanges(
  folded: ReturnType<typeof fold>,
  terms: readonly string[]
): SearchRange[][] {
  return terms.map(term => {
    const ranges: SearchRange[] = [];
    for (
      let index = folded.value.indexOf(term);
      index !== -1;
      index = folded.value.indexOf(term, index + term.length)
    ) {
      const first = folded.offsets[index];
      const last = folded.offsets[index + term.length - 1];
      if (first && last) ranges.push({ start: first.start, end: last.end });
    }

    return ranges;
  });
}

/** Highlight literal query terms in supplied text without filtering or reordering results. */
export function matchSearchText(text: string, query: string): SearchMatchValue {
  const terms = fold(query.trim()).value.split(/\s+/).filter(Boolean);
  return { text, ranges: mergeRanges(literalRanges(fold(text), terms).flat()) };
}

/**
 * Search only a complete local collection. Empty queries retain every item.
 * When a searched field is displayed, render its match with SearchMatch:
 * `hits.map(hit => <SearchMatch match={hit.matches.name} />)`.
 * Fields used only to find a row need no visible highlight.
 */
export function searchItems<Item>(
  items: readonly Item[],
  query: string,
  options: SearchItemsOptions<Item>
): SearchHit<Item>[] {
  return search(items, query, options);
}

/** Cache normalized fields while a table displays the same immutable rows. */
export function createSearchItems<Item>(items: readonly Item[]) {
  const prepared: PreparedField[][] = [];
  return (query: string, options: SearchOptions<Item>) =>
    search(items, query, options, prepared);
}

/** Fields derived from columns can be none, which matches nothing. */
type SearchOptions<Item> = Omit<SearchItemsOptions<Item>, 'attributes'> & {
  attributes: readonly SearchAttribute<Item>[];
};
type PreparedField = { text: string; folded: ReturnType<typeof fold> };

function search<Item>(
  items: readonly Item[],
  query: string,
  options: SearchOptions<Item>,
  prepared?: PreparedField[][]
): SearchHit<Item>[] {
  const { attributes } = options;
  const trimmedQuery = query.trim();
  const normalizedQuery = fold(trimmedQuery).value;
  const terms = normalizedQuery.split(/\s+/).filter(Boolean);
  const mode = options.mode ?? 'literal';
  const hits: SearchHit<Item>[] = [];

  const limit =
    options.limit === undefined
      ? Infinity
      : Math.max(0, Math.trunc(options.limit) || 0);
  if (limit === 0) return hits;
  for (const [index, item] of items.entries()) {
    const matches: Record<string, SearchMatchValue> = {};
    let score = 0;
    let matched = terms.length === 0;
    const matchedTerms = new Set<number>();

    const fields =
      prepared && mode === 'literal' && terms.length
        ? (prepared[index] ??= [])
        : undefined;
    if (fields) fields.length = attributes.length;
    for (const [fieldIndex, attribute] of attributes.entries()) {
      const value = attribute.getter(item);
      const fuzzy =
        mode === 'fuzzy' && normalizedQuery
          ? fuzzysort.single(trimmedQuery, value)
          : null;
      if (fuzzy && fuzzy.score >= (options.fuzzyThreshold ?? 0.3)) {
        matched = true;
        score = Math.max(score, fuzzy.score * (attribute.weight ?? 1));
        matches[attribute.name] = {
          text: value,
          ranges: mergeRanges(
            [...fuzzy.indexes].map(index => ({
              start: index,
              end: index + 1,
            }))
          ),
        };
      } else if (mode === 'literal' && terms.length) {
        let field = fields?.[fieldIndex];
        if (!field || field.text !== value) {
          field = { text: value, folded: fold(value) };
          if (fields) fields[fieldIndex] = field;
        }
        const termMatches = literalRanges(field.folded, terms);
        termMatches.forEach((ranges, index) => {
          if (ranges.length) matchedTerms.add(index);
        });
        matches[attribute.name] = {
          text: value,
          ranges: mergeRanges(termMatches.flat()),
        };
      } else {
        matches[attribute.name] = { text: value, ranges: [] };
      }
    }

    if (mode === 'literal' && terms.length)
      matched = matchedTerms.size === terms.length;
    if (matched) {
      hits.push({ item, score, matches });
      if ((mode === 'literal' || !terms.length) && hits.length >= limit) break;
    }
  }
  if (mode === 'fuzzy' && terms.length) hits.sort((a, b) => b.score - a.score);

  return hits.length <= limit ? hits : hits.slice(0, limit);
}
