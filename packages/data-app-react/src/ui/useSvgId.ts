import { useId } from 'react';

const svgIdCharacterPattern = /[a-zA-Z0-9-]/;

/** Stable React ID for SVG definitions and their URL references; safe with identifier prefixes. */
export function useSvgId(): string {
  const id = useId();
  const encodedId = Array.from(id, character => {
    if (svgIdCharacterPattern.test(character)) return character;
    // String iteration yields whole characters, so a code point always exists.
    const codePoint = character.codePointAt(0) ?? 0;
    return `_${codePoint.toString(16)}_`;
  }).join('');
  return ['svg', encodedId].join('-');
}
