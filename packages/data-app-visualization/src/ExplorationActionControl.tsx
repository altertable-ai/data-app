import { useMergeRefs } from '@floating-ui/react';
import { useRef, type ComponentRef, type Ref } from 'react';

import {
  filledSections,
  isContextMenuKey,
  primaryAction,
  runAction,
  useMenu,
  withOrigin,
  type MenuAction,
  type MenuAnchor,
  type MenuOrigin,
  type MenuSections,
} from './action-menu.tsx';
import { Button } from './Button.tsx';
import { classNames } from './classNames.ts';
import { AppIcon } from './icons.ts';

/** @deprecated Return `MenuAction`s: an item's actions are menu actions. */
export type ExplorationAction = {
  id: string;
  label: string;
  onSelect: (trigger?: HTMLElement | SVGElement) => void;
  primary?: boolean;
  /** @deprecated Ignored. */
  group?: 'clipboard';
};

/** An item's actions, as menu actions: a sole action, or the one marked
 * `primary`, runs on press, and every action is in the item's menu. */
export type ItemActions<Row> = (
  row: Row
) => readonly (MenuAction | ExplorationAction)[];

export type ExplorationActionControlProps = {
  actions: readonly (MenuAction | ExplorationAction)[];
  /** Identifies the item whose actions the control exposes. */
  ariaLabel: string;
  /** Use when another item-level hit target already exposes the primary action. */
  hidePrimary?: boolean;
  /** Own a context menu without adding a second visible or keyboard trigger. */
  contextOnly?: boolean;
  /** Chart labels use a chevron; other action menus use an ellipsis. */
  indicator?: 'ellipsis' | 'chevron';
  /** Shares this menu trigger with an item's context and keyboard actions. */
  ref?: Ref<ComponentRef<'button'>>;
  className?: string;
};

/**
 * Presents exploration actions consistently: a sole action is direct, an explicit
 * primary action stays direct, and all available choices remain in the menu.
 */
export function ExplorationActionControl({
  actions: suppliedActions,
  ariaLabel,
  className,
  hidePrimary = false,
  contextOnly = false,
  indicator = 'ellipsis',
  ref,
}: ExplorationActionControlProps) {
  const menu = useMenu();
  const trigger = useRef<ComponentRef<'button'> | null>(null);
  const mergedTrigger = useMergeRefs([trigger, ref]);
  const actions = menuActions(suppliedActions);
  const primary = primaryAction([actions]);
  const hiddenMenuTrigger = contextOnly || actions.length === 1;

  if (actions.length === 0) return null;

  // The host draws the menu, as it does for chart items.
  function open(origin: MenuOrigin, anchor: MenuAnchor) {
    menu.open({
      origin,
      anchor,
      label: `${ariaLabel} actions`,
      sections: withOrigin([actions], origin),
    });
  }

  return (
    <span
      className={classNames('altertable-exploration-actions', className)}
      data-context-only={
        contextOnly || (hidePrimary && actions.length === 1) || undefined
      }
    >
      {primary && !hidePrimary && !contextOnly && (
        <Button
          variant="inline"
          onClick={event => runAction(primary, event.currentTarget)}
          aria-label={`${ariaLabel}: ${primary.label}`}
        >
          {primary.label}
        </Button>
      )}
      <span aria-hidden={hiddenMenuTrigger || undefined}>
        <Button
          ref={mergedTrigger}
          variant="ghost"
          size="icon-compact"
          className="altertable-exploration-action-trigger"
          data-context-only={hiddenMenuTrigger || undefined}
          tabIndex={hiddenMenuTrigger ? -1 : undefined}
          aria-hidden={hiddenMenuTrigger || undefined}
          aria-haspopup="menu"
          aria-label={`${ariaLabel}: more actions`}
          onClick={event => open(event.currentTarget, event.currentTarget)}
          onContextMenu={event => {
            event.preventDefault();
            open(event.currentTarget, { x: event.clientX, y: event.clientY });
          }}
          onKeyDown={event => {
            if (!isContextMenuKey(event)) return;
            event.preventDefault();
            open(event.currentTarget, event.currentTarget);
          }}
        >
          <AppIcon
            name={indicator === 'chevron' ? 'disclosure' : 'moreActions'}
          />
        </Button>
      </span>
      {menu.node}
    </span>
  );
}

/** One menu per row: its exploration actions, then the host's entries. */
export function rowMenu<Row>(
  itemActions: ItemActions<Row> | undefined,
  menu: ((row: Row) => MenuSections) | undefined
): ((row: Row) => MenuSections) | undefined {
  if (!itemActions && !menu) return undefined;
  return row =>
    filledSections([
      menuActions(itemActions?.(row) ?? []),
      ...(menu?.(row) ?? []),
    ]);
}

/** Item actions as menu actions. A deprecated `ExplorationAction` takes an
 * HTML or SVG element where a menu action takes any element; every origin a
 * chart or list passes is one of those. */
function menuActions(
  actions: readonly (MenuAction | ExplorationAction)[]
): MenuAction[] {
  return [...(actions as readonly MenuAction[])];
}
