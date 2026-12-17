import { classNames } from '@altertable/data-app-visualization/internal';
import { KEY_SEPARATOR } from '@altertable/data-app/internal';
import type { ComponentProps } from 'react';

import type { SearchMatchValue } from './searchItems.ts';

export type SearchMatchProps = {
  match: SearchMatchValue;
} & Omit<ComponentProps<'span'>, 'children'>;

export function SearchMatch({ match, className, ...props }: SearchMatchProps) {
  const { text, ranges } = match;
  const parts = [];
  let position = 0;
  for (const range of ranges) {
    const start = Math.max(position, Math.min(text.length, range.start));
    const end = Math.max(start, Math.min(text.length, range.end));
    if (start > position) parts.push(text.slice(position, start));
    if (end > start)
      parts.push(
        <mark key={[start, end].join(KEY_SEPARATOR)}>
          {text.slice(start, end)}
        </mark>
      );
    position = end;
  }
  if (position < text.length) parts.push(text.slice(position));

  return (
    <span
      {...props}
      className={classNames('altertable-search-match', className)}
    >
      {parts}
    </span>
  );
}
