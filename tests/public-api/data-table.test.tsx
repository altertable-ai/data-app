import { DataTableShare } from '@altertable/data-app-react/ui';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';

function read(value: number) {
  const markup = renderToStaticMarkup(<DataTableShare value={value} />);
  return /^<span[^>]*>([^<]*)<\/span>$/.exec(markup)?.[1];
}

test('a share never rounds to zero and marks a missing value', () => {
  expect(read(0.3333)).toBe('33.3%');
  expect(read(0.00001)).toBe('&lt;0.01%');
  expect(read(0)).toBe('0%');
  expect(read(1.2)).toBe('100%');
  expect(read(NaN)).toBe('—');
  expect(read(Infinity)).toBe('—');
});
