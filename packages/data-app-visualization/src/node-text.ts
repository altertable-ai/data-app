import { isValidElement, type ReactNode } from 'react';

/** The text a node reads as, such as a label with an icon before it: strings
 * and numbers, and the children of elements, joined. */
export function nodeText(node: ReactNode): string {
  if (typeof node === 'string') return node;
  if (typeof node === 'number' || typeof node === 'bigint') return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join('');
  if (isValidElement<{ children?: ReactNode }>(node))
    return nodeText(node.props.children);
  return '';
}
