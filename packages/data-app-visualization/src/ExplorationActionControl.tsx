import { useMergeRefs } from '@floating-ui/react';
import { useRef, type ComponentRef, type Ref } from 'react';

import {
  filledSections,
  isContextMenuKey,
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

/** A resolved action available for one displayed exploration item. */
export type ExplorationAction = {
  id: string;
  label: string;
  onSelect: (trigger?: HTMLElement | SVGElement) => void;
  /** Keep this action directly available when other actions require a menu. */
  primary?: boolean;
  /** Keep utility actions separate from exploration destinations. */
  group?: 'clipboard';
};

/** Resolves the actions available for a displayed domain row. */
export type ItemActions<Row> = (row: Row) => readonly ExplorationAction[];

export type ExplorationActionControlProps = {
  actions: readonly ExplorationAction[];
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
  actions,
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
  const primary = getPrimaryExplorationAction(actions);
  const hiddenMenuTrigger = contextOnly || actions.length === 1;

  if (actions.length === 0) return null;

  // The host draws the menu, as it does for chart items.
  function open(origin: MenuOrigin, anchor: MenuAnchor) {
    menu.open({
      origin,
      anchor,
      label: `${ariaLabel} actions`,
      sections: withOrigin(explorationSections(actions), origin),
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
          onClick={event => primary.onSelect(event.currentTarget)}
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
      ...explorationSections(itemActions?.(row) ?? []),
      ...(menu?.(row) ?? []),
    ]);
}

/** Exploration actions as menu sections, with clipboard utilities kept apart. */
export function explorationSections(
  actions: readonly ExplorationAction[]
): MenuSections {
  function entry(action: ExplorationAction): MenuAction {
    return {
      id: action.id,
      label: action.label,
      primary: action.primary,
      onSelect: origin =>
        action.onSelect(
          origin instanceof HTMLElement || origin instanceof SVGElement
            ? origin
            : undefined
        ),
    };
  }
  return [
    actions.filter(action => action.group !== 'clipboard').map(entry),
    actions.filter(action => action.group === 'clipboard').map(entry),
  ];
}

/** The direct action for an item, when the action declaration supplies one. */
export function getPrimaryExplorationAction(
  actions: readonly ExplorationAction[]
): ExplorationAction | undefined {
  return actions.length === 1
    ? actions[0]
    : actions.find(action => action.primary);
}
