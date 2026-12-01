import { matchSearchText, searchItems } from '@altertable/data-app-react/ui';
import { expect, test } from 'vitest';

test('literal search preserves accent offsets and matches terms across fields', () => {
  const rows = [
    { name: '😀 Café', city: 'Montréal' },
    { name: 'Cafe', city: 'Paris' },
  ];
  const attributes = [
    { name: 'name', getter: (row: (typeof rows)[number]) => row.name },
    { name: 'city', getter: (row: (typeof rows)[number]) => row.city },
  ] as const;
  const hits = searchItems(rows, 'cafe montreal', { attributes });
  expect(hits.map(hit => hit.item)).toEqual([rows[0]]);
  expect(hits[0]!.matches.name).toEqual({
    text: '😀 Café',
    ranges: [{ start: 3, end: 7 }],
  });
  expect(hits[0]!.matches.city).toEqual({
    text: 'Montréal',
    ranges: [{ start: 0, end: 8 }],
  });
  expect(matchSearchText('Café', 'cafe af')).toEqual({
    text: 'Café',
    ranges: [{ start: 0, end: 4 }],
  });
});

test('limited literal and empty searches read only enough rows to fill the result', () => {
  const rows = Array.from({ length: 10_000 }, (_, id) => ({
    id,
    name: `Customer ${id}`,
  }));
  let reads = 0;
  const attributes = [
    {
      name: 'name',
      getter: (row: (typeof rows)[number]) => {
        reads++;
        return row.name;
      },
    },
  ] as const;
  for (const query of ['', 'customer']) {
    reads = 0;
    const hits = searchItems(rows, query, { attributes, limit: 10 });
    expect(hits.map(hit => hit.item.id)).toEqual(
      Array.from({ length: 10 }, (_, id) => id)
    );
    expect(reads).toBe(10);
  }
  for (const limit of [0, -1, NaN]) {
    reads = 0;
    expect(searchItems(rows, 'customer', { attributes, limit })).toEqual([]);
    expect(reads).toBe(0);
  }
});

test('limited fuzzy search ranks all matches before selecting the best result', () => {
  const rows = ['cartwheel', 'cat', 'caterpillar'];
  const attributes = [
    { name: 'name', getter: (item: string) => item },
  ] as const;
  const options = { attributes, mode: 'fuzzy' as const, fuzzyThreshold: 0 };
  const all = searchItems(rows, 'cat', options);
  expect(all[0]!.item).toBe('cat');
  expect(searchItems(rows, 'cat', { ...options, limit: 1 })).toEqual(
    all.slice(0, 1)
  );
  expect(searchItems(rows, '', { ...options, limit: 1 })[0]!.item).toBe(
    rows[0]
  );
});

test('limited literal search scans past nonmatches and returns fewer results when exhausted', () => {
  const rows = ['unrelated', 'Café one', 'skip', 'Café two', 'Café three'];
  const attributes = [{ name: 'name', getter: (row: string) => row }] as const;
  expect(
    searchItems(rows, 'cafe', { attributes, limit: 2 }).map(hit => hit.item)
  ).toEqual(['Café one', 'Café two']);
  expect(
    searchItems(rows, 'cafe', { attributes, limit: 10 }).map(hit => hit.item)
  ).toEqual(['Café one', 'Café two', 'Café three']);
  expect(searchItems(rows, 'missing', { attributes, limit: 2 })).toEqual([]);
});
