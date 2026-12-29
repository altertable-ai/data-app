import { useCallback, useState, type ReactNode } from 'react';

import {
  itemTriggerProps,
  primaryAction,
  useMenu,
  withOrigin,
  type MenuAnchor,
  type MenuOrigin,
  type MenuRequest,
  type MenuSections,
} from './action-menu.tsx';
import { copyText } from './copy-text.ts';
import { rowMenu, type ItemActions } from './ExplorationActionControl.tsx';
import { ControlIcon, CopyIcon, TableIcon } from './icons.ts';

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
}: ItemMenuOptions<Item>) {
  const host = useMenu({ hasOwnRender: Boolean(renderMenu) });
  const [openItem, setOpenItem] = useState<Item | null>(null);
  const { copy, status } = useCopy();
  const declared = rowMenu(itemActions, menu);

  function sections(item: Item): MenuSections {
    const { label, reading } = describe(item);
    return [
      ...(declared?.(item) ?? []),
      ...copyEntries(copy, {
        label,
        summary: `${ariaLabel} · ${label}\n${reading}`,
        table,
      }),
    ];
  }

  function open(item: Item, origin: MenuOrigin, anchor: MenuAnchor) {
    host.open({
      origin,
      render: renderMenu && (request => renderMenu(item, request)),
      anchor,
      label: describe(item).label,
      sections: withOrigin(sections(item), origin),
      onClose: () => setOpenItem(null),
    });
    setOpenItem(() => item);
  }

  /** What a press runs instead of opening the menu: a sole action, or the primary one. */
  function primary(item: Item) {
    return primaryAction(declared?.(item) ?? []);
  }

  /** Whether the item has actions of its own, beyond copying. */
  function hasActions(item: Item) {
    return (declared?.(item) ?? []).length > 0;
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
    /** The item whose menu is open. */
    openItem,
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
      await copyText(text);
    } catch {
      setError('Couldn’t copy. Try again.');
    }
  }, []);
  return {
    copy,
    status: error ? (
      // An alert is read out even though it mounts with its text.
      <span role="alert" className="altertable-chart-copy-status">
        {error}
      </span>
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
        icon: <ControlIcon icon={CopyIcon} />,
        onSelect: () => void copy(label),
      },
      {
        id: '$copy-details',
        label: 'Copy summary',
        detail: summaryDetail,
        icon: <ControlIcon icon={CopyIcon} />,
        onSelect: () => void copy(summary),
      },
    ],
    [
      {
        id: '$copy-table',
        label: 'Copy data',
        detail: 'As a table',
        icon: <ControlIcon icon={TableIcon} />,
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
