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
import { ControlIcon, DisclosureIcon, MoreActionsIcon } from './icons.ts';

/** @deprecated Return `MenuAction`s: an item's actions are menu actions. */
export type ExplorationAction = {
  id: string;
  label: string;
  onSelect: (trigger?: HTMLElement | SVGElement) => void;
  primary?: boolean;
  /** Puts the action in its own menu section, after the others. */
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
  /** Takes the buttons out of the tab order inside a container that owns focus,
   * such as a table cell. */
  tabIndex?: -1;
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
  tabIndex,
}: ExplorationActionControlProps) {
  const menu = useMenu();
  const trigger = useRef<ComponentRef<'button'> | null>(null);
  const mergedTrigger = useMergeRefs([trigger, ref]);
  const sections = actionSections(suppliedActions);
  const primary = primaryAction(sections);
  const single = suppliedActions.length === 1;
  const hidden = contextOnly || (hidePrimary && single);
  // A sole disabled action has no direct button, so its menu shows it.
  const hiddenMenuTrigger = hidden || (single && primary !== undefined);

  if (suppliedActions.length === 0) return null;

  // The host draws the menu, as it does for chart items.
  function open(origin: MenuOrigin, anchor: MenuAnchor) {
    menu.open({
      origin,
      anchor,
      label: `${ariaLabel} actions`,
      sections: withOrigin(sections, origin),
    });
  }

  return (
    <span
      className={classNames('altertable-exploration-actions', className)}
      data-context-only={hidden || undefined}
    >
      {primary && !hidePrimary && !contextOnly && (
        <Button
          variant="inline"
          onClick={event => runAction(primary, event.currentTarget)}
          tabIndex={tabIndex}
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
          tabIndex={hiddenMenuTrigger ? -1 : tabIndex}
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
          <ControlIcon
            icon={indicator === 'chevron' ? DisclosureIcon : MoreActionsIcon}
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
      ...actionSections(itemActions?.(row) ?? []),
      ...(menu?.(row) ?? []),
    ]);
}

/** Item actions as menu sections, with a deprecated `ExplorationAction` in
 * the `clipboard` group kept apart as before. Such an action takes an HTML or
 * SVG element where a menu action takes any element; every origin a chart or
 * list passes is one of those. */
export function actionSections(
  actions: readonly (MenuAction | ExplorationAction)[]
): MenuSections {
  function apart(action: MenuAction | ExplorationAction) {
    return 'group' in action && action.group === 'clipboard';
  }
  return [
    actions.filter(action => !apart(action)) as MenuAction[],
    actions.filter(apart) as MenuAction[],
  ];
}
