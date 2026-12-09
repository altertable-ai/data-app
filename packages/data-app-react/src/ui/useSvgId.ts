import { invariant } from '@altertable/data-app/internal';
import { useId } from 'react';

const svgIdCharacterPattern = /[a-zA-Z0-9-]/;

/** Stable React ID for SVG definitions and their URL references; safe with identifier prefixes. */
export function useSvgId(): string {
  const id = useId();
  const encodedId = Array.from(id, character => {
    if (svgIdCharacterPattern.test(character)) return character;
    const codePoint = character.codePointAt(0);
    invariant(codePoint !== undefined, 'String iteration yields characters.');
    return `_${codePoint.toString(16)}_`;
  }).join('');
  return ['svg', encodedId].join('-');
}
