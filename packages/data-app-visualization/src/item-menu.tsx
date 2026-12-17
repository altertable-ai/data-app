import { useState, type KeyboardEvent, type MouseEvent } from 'react';

import {
  filledSections,
  primaryAction,
  useMenu,
  withOrigin,
  type MenuAnchor,
  type MenuSections,
  runAction,
} from './action-menu.tsx';
import {
  isContextMenuKey,
  rowMenu,
  type ItemActions,
} from './ExplorationActionControl.tsx';
import { AppIcon } from './icons.ts';

export type ItemMenuOptions<Item> = {
  /** The visualization's name, which leads a copied summary, as in a Chart's. */
  ariaLabel: string;
  itemActions: ItemActions<Item> | undefined;
  menu: ((item: Item) => MenuSections) | undefined;
  /** The item's name, which titles its menu, and its reading, a line per value. */
  describe: (item: Item) => { label: string; reading: string };
  /** Every item as tab-separated rows with a header, for "Copy data". */
  table: () => string;
};

type MenuOrigin = HTMLElement | SVGElement;

/** One item's menu in a visualization of separate items, such as slices or
 * points: its actions, the app's entries, then copying the item, and apart from
 * those, copying every item. The host draws it. */
export function useItemMenu<Item>({
  ariaLabel,
  itemActions,
  menu,
  describe,
  table,
}: ItemMenuOptions<Item>) {
  const host = useMenu();
  const [copyError, setCopyError] = useState('');
  const declared = rowMenu(itemActions, menu);

  async function copy(text: string) {
    setCopyError('');
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      setCopyError('Couldn’t copy. Try again.');
    }
  }

  function sections(item: Item): MenuSections {
    const { label, reading } = describe(item);
    return filledSections([
      ...(declared?.(item) ?? []),
      [
        {
          id: '$copy-label',
          label: `Copy “${label}”`,
          icon: <AppIcon name="copy" />,
          onSelect: () => void copy(label),
        },
        {
          id: '$copy-details',
          label: 'Copy summary',
          icon: <AppIcon name="copy" />,
          onSelect: () => void copy(`${ariaLabel} · ${label}\n${reading}`),
        },
      ],
      [
        {
          id: '$copy-table',
          label: 'Copy data',
          detail: 'As a table',
          icon: <AppIcon name="table" />,
          onSelect: () => void copy(table()),
        },
      ],
    ]);
  }

  function open(item: Item, origin: MenuOrigin, anchor: MenuAnchor) {
    host.open({
      origin,
      anchor,
      label: describe(item).label,
      sections: withOrigin(sections(item), origin),
    });
  }

  /** What a press runs instead of opening the menu: a sole action, or the primary one. */
  function primary(item: Item) {
    return primaryAction(declared?.(item) ?? []);
  }

  /** Handlers for an element that stands for `item`: a press runs its primary
   * action or opens a menu of its actions; the context menu, by right-click,
   * Shift+F10, or the Menu key, always opens, with copying. A mark that cannot
   * take focus names `origin`, the control that stands for it, for actions
   * to return focus to. */
  function triggerProps(item: Item, origin?: () => MenuOrigin | null) {
    const action = primary(item);
    // Copying alone stays on the context menu, so a press can still inspect.
    const pressOpens = !action && (declared?.(item).length ?? 0) > 0;
    return {
      'aria-haspopup': pressOpens ? ('menu' as const) : undefined,
      onClick: (event: MouseEvent<MenuOrigin>) => {
        const target = origin?.() ?? event.currentTarget;
        if (action) runAction(action, target);
        else if (pressOpens)
          open(
            item,
            target,
            // A keyboard press has no pointer position to open at.
            event.detail === 0 ? target : { x: event.clientX, y: event.clientY }
          );
      },
      onContextMenu: (event: MouseEvent<MenuOrigin>) => {
        event.preventDefault();
        open(item, origin?.() ?? event.currentTarget, {
          x: event.clientX,
          y: event.clientY,
        });
      },
      onKeyDown: (event: KeyboardEvent<MenuOrigin>) => {
        if (!isContextMenuKey(event)) return;
        event.preventDefault();
        open(item, event.currentTarget, event.currentTarget);
      },
    };
  }

  return {
    open,
    primary,
    triggerProps,
    /** Whether focus leaving now goes to the menu being opened. */
    isOpen: host.isOpen,
    node: (
      <>
        {host.node}
        {copyError && (
          <output className="altertable-chart-copy-status">{copyError}</output>
        )}
      </>
    ),
  };
}
