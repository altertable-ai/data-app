import { DataTableShare } from '@altertable/data-app-react/ui';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';

function read(value: number) {
  return renderToStaticMarkup(<DataTableShare value={value} />)
    .replace(/<[^>]+>/g, '')
    .replace('&lt;', '<');
}

test('a share never rounds to zero and marks a missing value', () => {
  expect(read(0.3333)).toBe('33.3%');
  expect(read(0.00001)).toBe('<0.01%');
  expect(read(0)).toBe('0%');
  expect(read(1.2)).toBe('100%');
  expect(read(NaN)).toBe('—');
  expect(read(Infinity)).toBe('—');
});
