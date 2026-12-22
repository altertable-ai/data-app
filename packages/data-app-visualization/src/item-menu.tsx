import { useCallback, useState, type ReactNode } from 'react';

import {
  filledSections,
  itemTriggerProps,
  primaryAction,
  useMenu,
  withOrigin,
  type MenuAnchor,
  type MenuOrigin,
  type MenuRequest,
  type MenuSections,
} from './action-menu.tsx';
import { rowMenu, type ItemActions } from './ExplorationActionControl.tsx';
import { AppIcon } from './icons.ts';

export type ItemMenuOptions<Item> = {
  /** The visualization's name, which leads a copied summary, as in a Chart's. */
  ariaLabel: string;
  itemActions: ItemActions<Item> | undefined;
  menu: ((item: Item) => MenuSections) | undefined;
  /** The item's name, which titles its menu, and its reading, a line per value. */
  describe: (item: Item) => { label: string; reading: string };
  /** Every item as a row of cells under a header row, for "Copy data". */
  table: () => string[][];
  /** Draws an item's menu, in place of the host's renderer. */
  renderMenu?: (item: Item, request: MenuRequest) => ReactNode;
  /** Renders the owner as a menu opens and closes, for `openItem`. */
  trackOpen?: boolean;
};

/** One item's menu in a visualization of separate items, such as slices, points,
 * rows, or steps: its actions, the app's entries, then copying the item, and
 * apart from those, copying every item. The host draws it. */
export function useItemMenu<Item>({
  ariaLabel,
  itemActions,
  menu,
  describe,
  table,
  renderMenu,
  trackOpen,
}: ItemMenuOptions<Item>) {
  const host = useMenu({ trackVisible: trackOpen });
  const [lastItem, setLastItem] = useState<Item | null>(null);
  const { copy, status } = useCopy();
  const declared = rowMenu(itemActions, menu);

  function sections(item: Item): MenuSections {
    const { label, reading } = describe(item);
    return filledSections([
      ...(declared?.(item) ?? []),
      ...copyEntries(copy, {
        label,
        summary: `${ariaLabel} · ${label}\n${reading}`,
        table,
      }),
    ]);
  }

  function open(item: Item, origin: MenuOrigin, anchor: MenuAnchor) {
    if (trackOpen) setLastItem(() => item);
    host.open({
      origin,
      render: renderMenu && (request => renderMenu(item, request)),
      anchor,
      label: describe(item).label,
      sections: withOrigin(sections(item), origin),
    });
  }

  /** What a press runs instead of opening the menu: a sole action, or the primary one. */
  function primary(item: Item) {
    return primaryAction(declared?.(item) ?? []);
  }

  /** Whether the item has actions of its own, beyond copying. */
  function hasActions(item: Item) {
    return filledSections(declared?.(item) ?? []).length > 0;
  }

  /** Handlers for an element that stands for `item`, as `itemTriggerProps`. */
  function triggerProps(item: Item, origin?: () => MenuOrigin | null) {
    return itemTriggerProps({
      primary: primary(item),
      pressOpens: hasActions(item),
      open: (target, anchor) => open(item, target, anchor),
      origin,
    });
  }

  return {
    open,
    primary,
    hasActions,
    triggerProps,
    /** Whether focus leaving now goes to the menu being opened. */
    isOpen: host.isOpen,
    /** The item whose menu is open; tracked only with `trackOpen`. */
    openItem: host.visible ? lastItem : null,
    node: (
      <>
        {host.node}
        {status}
      </>
    ),
  };
}

/** Copies text to the clipboard, with a status message when it fails. */
export function useCopy() {
  const [error, setError] = useState('');
  const copy = useCallback(async (text: string) => {
    setError('');
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      setError('Couldn’t copy. Try again.');
    }
  }, []);
  return {
    copy,
    status: error ? (
      <output className="altertable-chart-copy-status">{error}</output>
    ) : null,
  };
}

/** The entries every item's menu ends with: copying the item's name and its
 * summary, and apart from those, the whole visualization as a table. */
export function copyEntries(
  copy: (text: string) => Promise<void>,
  {
    label,
    summary,
    summaryDetail,
    table,
  }: {
    label: string;
    summary: string;
    /** What the summary covers, such as "Every series". */
    summaryDetail?: string;
    table: () => string[][];
  }
): MenuSections {
  return [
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
        detail: summaryDetail,
        icon: <AppIcon name="copy" />,
        onSelect: () => void copy(summary),
      },
    ],
    [
      {
        id: '$copy-table',
        label: 'Copy data',
        detail: 'As a table',
        icon: <AppIcon name="table" />,
        onSelect: () => void copy(tabSeparated(table())),
      },
    ],
  ];
}

/** A tab or line break inside a value would paste as another cell or row. */
function tabSeparated(rows: string[][]) {
  return rows
    .map(cells =>
      cells.map(cell => cell.replaceAll(/[\t\r\n]+/g, ' ')).join('\t')
    )
    .join('\n');
}
