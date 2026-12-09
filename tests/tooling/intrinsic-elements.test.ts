import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { expect, test } from 'vitest';

const GENERIC_ELEMENT_TYPES = new Set(['HTMLElement', 'SVGElement']);
// `tag: React.DetailedHTMLProps<React.XHTMLAttributes<E>, E>;` or
// `tag: React.SVGProps<E>;`, or another React attribute type for SVG.
const MEMBER =
  /^\s+(?:"([^"]+)"|(\w+)): React\.(?:DetailedHTMLProps<React\.(\w+)<\w+>, (\w+)>|(\w+)<(\w+)>);/gm;

/** JSX.IntrinsicElements as `@types/react` declares it, minus generic elements. */
function readReactIntrinsicElements() {
  const types = readFileSync(
    resolve('node_modules/@types/react/index.d.ts'),
    'utf8'
  );
  const start = types.indexOf('interface IntrinsicElements {');
  const body = types.slice(start, types.indexOf('\n        }', start));
  const elements = new Map<string, [string, string]>();
  for (const [
    ,
    quoted,
    plain,
    attributes,
    element,
    svg,
    svgElement,
  ] of body.matchAll(MEMBER)) {
    const elementType = element ?? svgElement ?? '';
    if (GENERIC_ELEMENT_TYPES.has(elementType)) continue;
    elements.set(quoted ?? plain ?? '', [attributes ?? svg ?? '', elementType]);
  }
  return elements;
}

test('the intrinsic element table matches @types/react', async () => {
  const { REACT_INTRINSIC_ELEMENTS } = (await import(
    /* @vite-ignore */ resolve('rules/intrinsic-elements.lib.mjs')
  )) as { REACT_INTRINSIC_ELEMENTS: Map<string, [string, string]> };
  const expected = readReactIntrinsicElements();
  const entries = [...expected]
    .map(
      ([tag, [attributes, element]]) =>
        `  ['${tag}', ['${attributes}', '${element}']],`
    )
    .join('\n');

  expect(expected.size).toBeGreaterThan(100);
  expect(
    REACT_INTRINSIC_ELEMENTS,
    `Replace the entries of REACT_INTRINSIC_ELEMENTS with:\n\n${entries}\n`
  ).toEqual(expected);
});
