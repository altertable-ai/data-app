import {
  createContext,
  Fragment,
  use,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { SubmenuTrigger } from 'react-aria-components';

import type { WarningReporter } from './data-warnings.ts';
import { WarningReporterContext } from './data-warnings.ts';
import { AppIcon } from './icons.ts';
import {
  Menu,
  MenuItem,
  MenuPopover,
  MenuSection,
  MenuSeparator,
} from './Menu.tsx';
import { NARROW_WIDTH } from './narrow.ts';

/** An entry that runs `onSelect`, follows `href`, or both: never neither. */
export type MenuAction = {
  kind?: 'action';
  id: string;
  label: string;
  icon?: ReactNode;
  /** Secondary text, such as a shortcut or a count. */
  detail?: string;
  /** Runs on a plain click of the item it belongs to, without opening the menu.
   * An item with a single action makes it primary. */
  primary?: boolean;
  disabled?: boolean;
  /** Marks an action that removes or discards something. */
  destructive?: boolean;
} & (
  | {
      /** Runs the action; `origin` is the element the menu or click came from. */
      onSelect: (origin?: Element) => void;
      href?: never;
      newTab?: never;
    }
  | {
      href: string;
      /** Opens `href` in a new tab. */
      newTab?: boolean;
      /** Runs as the link opens, such as to record it. */
      onSelect?: (origin?: Element) => void;
    }
);

/** A nested menu. */
export type MenuSubmenu = {
  kind: 'submenu';
  id: string;
  label: string;
  icon?: ReactNode;
  sections: MenuSections;
};

/** Options that each turn on or off, kept together in their own section. The menu
 * stays open as they change, and `checked` is their state as it opened, so a
 * renderer tracks changes from there. */
export type MenuCheckboxes = {
  kind: 'checkboxes';
  items: readonly {
    id: string;
    label: string;
    checked: boolean;
    disabled?: boolean;
  }[];
  onChange: (id: string, checked: boolean) => void;
};

export type MenuEntry = MenuAction | MenuSubmenu;

/** Groups of entries; a separator falls between non-empty groups. */
export type MenuSections = readonly (readonly MenuEntry[] | MenuCheckboxes)[];

/** Where a menu opens: a viewport point, as for a right-click, or beside an element. */
export type MenuAnchor = { x: number; y: number } | Element;

/** The element a menu returns focus to: an item's control, or the item itself. */
export type MenuOrigin = HTMLElement | SVGElement;

/** What a visualization asks its host to draw. Call `onClose` once the menu closes,
 * after any selection: the visualization then returns focus to what opened it. */
export type MenuRequest = {
  /** Names what the menu is for, such as the inspected sample. */
  label: string;
  sections: MenuSections;
  anchor: MenuAnchor;
  onClose: () => void;
};

/** Draws a requested menu. Hosts pass their own to match the rest of their interface. */
export type MenuRenderer = (request: MenuRequest) => ReactNode;

type VisualizationSettings = {
  renderMenu: MenuRenderer;
};

const VisualizationContext = createContext<VisualizationSettings>({
  renderMenu: request => <ActionMenu {...request} />,
});

export type VisualizationProviderProps = {
  /** Draws every menu that visualizations open. Defaults to `ActionMenu`. */
  renderMenu?: MenuRenderer;
  /** Receives data the visualizations could not draw and props that broke their contract. */
  reportWarning?: WarningReporter;
  children: ReactNode;
};

/** Sets how the visualizations inside draw menus and report warnings. Settings left
 * out come from the nearest provider above. */
export function VisualizationProvider({
  renderMenu,
  reportWarning,
  children,
}: VisualizationProviderProps) {
  const parent = use(VisualizationContext);
  const parentReporter = use(WarningReporterContext);
  const settings = useMemo(
    () => ({ renderMenu: renderMenu ?? parent.renderMenu }),
    [renderMenu, parent.renderMenu]
  );
  return (
    <VisualizationContext value={settings}>
      <WarningReporterContext value={reportWarning ?? parentReporter}>
        {children}
      </WarningReporterContext>
    </VisualizationContext>
  );
}

/** The package's menu, for hosts that wrap or extend it. */
export function ActionMenu({ label, sections, anchor, onClose }: MenuRequest) {
  const point = useRef<ComponentRef<'span'>>(null);
  const element = anchor instanceof Element ? anchor : null;
  const triggerRef = useMemo(
    () => (element ? { current: element } : point),
    [element]
  );
  return (
    <>
      {!(anchor instanceof Element) && (
        <span
          ref={point}
          aria-hidden="true"
          className="altertable-menu-point"
          style={{ left: anchor.x, top: anchor.y }}
        />
      )}
      <MenuPopover
        isOpen
        onOpenChange={open => {
          if (!open) onClose();
        }}
        triggerRef={triggerRef}
        placement="bottom start"
        offset={element ? undefined : 2}
        className="altertable-exploration-action-menu"
      >
        <MenuEntries label={label} sections={sections} onClose={onClose} />
      </MenuPopover>
    </>
  );
}

type MenuEntriesProps = {
  label: string;
  sections: MenuSections;
  onClose?: () => void;
};

function MenuEntries({ label, sections, onClose }: MenuEntriesProps) {
  const shown = filledSections(sections);
  return (
    // A menu opened on request takes focus, as a native context menu does.
    // oxlint-disable-next-line jsx-a11y/no-autofocus -- Menus move focus to their first item.
    <Menu aria-label={label} autoFocus="first" onClose={onClose}>
      {shown.map((section, index) => (
        <Fragment key={index}>
          {index > 0 && <MenuSeparator />}
          {'kind' in section ? (
            <MenuCheckboxSection {...section} />
          ) : (
            <MenuSection>
              {section.map(entry => (
                <MenuEntryItem key={entry.id} entry={entry} />
              ))}
            </MenuSection>
          )}
        </Fragment>
      ))}
    </Menu>
  );
}

function MenuCheckboxSection({ items, onChange }: MenuCheckboxes) {
  const [checked, setChecked] = useState<ReadonlySet<string>>(
    () => new Set(items.filter(item => item.checked).map(item => item.id))
  );
  return (
    <MenuSection
      selectionMode="multiple"
      selectedKeys={checked}
      onSelectionChange={keys => {
        const next = new Set(
          items
            .filter(item => keys === 'all' || keys.has(item.id))
            .map(item => item.id)
        );
        setChecked(next);
        for (const { id } of items)
          if (next.has(id) !== checked.has(id)) onChange(id, next.has(id));
      }}
    >
      {items.map(item => (
        <MenuItem key={item.id} id={item.id} isDisabled={item.disabled}>
          {item.label}
        </MenuItem>
      ))}
    </MenuSection>
  );
}

type MenuEntryItemProps = { entry: MenuEntry };

function MenuEntryItem({ entry }: MenuEntryItemProps) {
  const content = (
    <>
      {entry.icon && (
        <span className="altertable-menu-icon" aria-hidden="true">
          {entry.icon}
        </span>
      )}
      <span className="altertable-menu-label">{entry.label}</span>
      {entry.kind !== 'submenu' && entry.detail && (
        <span className="altertable-menu-detail">{entry.detail}</span>
      )}
      {entry.kind === 'submenu' && (
        <AppIcon
          name="disclosure"
          size={14}
          className="altertable-menu-submenu-mark"
        />
      )}
    </>
  );
  if (entry.kind === 'submenu')
    return (
      <SubmenuTrigger>
        <MenuItem id={entry.id} textValue={entry.label}>
          {content}
        </MenuItem>
        {/* A phone has no room beside the menu, so the submenu opens under its item. */}
        <MenuPopover
          placement={
            matchMedia(`(width < ${NARROW_WIDTH}px)`).matches
              ? 'bottom start'
              : 'end top'
          }
        >
          <MenuEntries label={entry.label} sections={entry.sections} />
        </MenuPopover>
      </SubmenuTrigger>
    );
  return (
    <MenuItem
      id={entry.id}
      textValue={entry.label}
      isDisabled={entry.disabled}
      href={entry.href}
      target={entry.href && entry.newTab ? '_blank' : undefined}
      rel={entry.href && entry.newTab ? 'noopener noreferrer' : undefined}
      data-destructive={entry.destructive || undefined}
      onAction={entry.onSelect}
    >
      {content}
    </MenuItem>
  );
}

/** The sections with entries: an empty one would draw a stray separator, and a
 * menu with none would open blank. */
export function filledSections(sections: MenuSections): MenuSections {
  return sections.filter(
    section => ('kind' in section ? section.items : section).length > 0
  );
}

/** Opens one menu at a time through the host's renderer, and returns focus to the
 * element that opened it once the menu closes. The open menu lives in its own
 * component, so opening or closing it leaves the owner, such as a table with
 * hundreds of cells, as it was. */
export function useMenu({
  trackVisible = false,
}: {
  /** Renders the owner as the menu opens and closes, for an owner that draws
   * differently meanwhile, such as a chart hiding its tooltip. */
  trackVisible?: boolean;
} = {}) {
  const { renderMenu } = use(VisualizationContext);
  const showRef = useRef<ShowMenu>(null);
  const [visible, setVisible] = useState(false);
  // Read during the blur that opening causes, before the state update renders.
  const opening = useRef(false);
  const closeRef = useRef<() => void>(null);
  const open = useCallback(
    ({
      origin,
      ...menu
    }: Omit<MenuRequest, 'onClose'> & {
      origin: HTMLElement | SVGElement | null;
    }) => {
      const sections = filledSections(menu.sections);
      if (sections.length === 0) return;
      opening.current = true;
      if (trackVisible) setVisible(true);
      function onClose() {
        opening.current = false;
        if (trackVisible) setVisible(false);
        showRef.current?.(null);
        origin?.removeAttribute('aria-expanded');
        origin?.focus({ preventScroll: true });
      }
      closeRef.current = onClose;
      // Set here because the owner does not render as its menu opens.
      if (origin?.getAttribute('aria-haspopup') === 'menu')
        origin.setAttribute('aria-expanded', 'true');
      showRef.current?.({ ...menu, sections, onClose });
    },
    [trackVisible]
  );
  // Stable, so memoized children that receive it skip renders.
  const isOpen = useCallback(() => opening.current, []);
  const node = useMemo(
    () => <MenuSlot showRef={showRef} renderMenu={renderMenu} />,
    [renderMenu]
  );
  const close = useCallback(() => closeRef.current?.(), []);
  return {
    open,
    /** Closes the menu before its anchor goes, which would leave it adrift. */
    close,
    /** Whether focus leaving now goes to the menu being opened. */
    isOpen,
    /** Whether a menu is open; tracked only with `trackVisible`. */
    visible,
    node,
  };
}

type ShowMenu = (request: MenuRequest | null) => void;

type MenuSlotProps = {
  showRef: RefObject<ShowMenu | null>;
  renderMenu: MenuRenderer;
};

function MenuSlot({ showRef, renderMenu }: MenuSlotProps) {
  const [request, setRequest] = useState<MenuRequest | null>(null);
  useLayoutEffect(() => {
    showRef.current = setRequest;
    return () => {
      showRef.current = null;
    };
  }, [showRef]);
  return request ? renderMenu(request) : null;
}

/** How an element that stands for one item opens its menu, the same in every
 * visualization: a press runs the item's primary action, or opens its menu when
 * the item has actions of its own; right-click, Shift+F10, or the Menu key
 * always opens it. A mark that cannot take focus names `origin`, the control
 * that stands for it, for actions to return focus to. */
export function itemTriggerProps({
  primary,
  pressOpens,
  open,
  origin,
}: {
  primary: MenuAction | undefined;
  /** Whether a press without a primary action opens the menu. Copying alone
   * stays on the context menu, so a press can still inspect. */
  pressOpens: boolean;
  open: (origin: MenuOrigin, anchor: MenuAnchor) => void;
  origin?: () => MenuOrigin | null;
}) {
  return {
    'aria-haspopup': !primary && pressOpens ? ('menu' as const) : undefined,
    onClick: (event: MouseEvent<MenuOrigin>) => {
      const target = origin?.() ?? event.currentTarget;
      if (primary) runAction(primary, target);
      else if (pressOpens)
        open(
          target,
          // A keyboard press has no pointer position to open at.
          event.detail === 0 ? target : { x: event.clientX, y: event.clientY }
        );
    },
    onContextMenu: (event: MouseEvent<MenuOrigin>) => {
      event.preventDefault();
      open(origin?.() ?? event.currentTarget, {
        x: event.clientX,
        y: event.clientY,
      });
    },
    onKeyDown: (event: KeyboardEvent<MenuOrigin>) => {
      if (!isContextMenuKey(event)) return;
      event.preventDefault();
      open(event.currentTarget, event.currentTarget);
    },
  };
}

/** The keys that ask for a context menu: the Menu key, or Shift+F10. */
export function isContextMenuKey(event: KeyboardEvent<Element>) {
  return event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10');
}

/** Runs an action from a plain click: its `onSelect`, then its link, the way
 * choosing it from a menu would. */
export function runAction(action: MenuAction, origin?: Element) {
  action.onSelect?.(origin);
  if (action.href === undefined) return;
  if (action.newTab) window.open(action.href, '_blank', 'noopener,noreferrer');
  else window.location.assign(action.href);
}

/** The action a plain click runs: a sole action, or the one marked primary,
 * unless it is disabled; then a click opens the menu, which shows it disabled. */
export function primaryAction(sections: MenuSections): MenuAction | undefined {
  const actions = sections.flatMap(section =>
    'kind' in section
      ? []
      : section.filter((entry): entry is MenuAction => entry.kind !== 'submenu')
  );
  const entries = sections.reduce(
    (count, section) =>
      count + ('kind' in section ? section.items.length : section.length),
    0
  );
  const primary =
    entries === 1 && actions.length === 1
      ? actions[0]
      : actions.find(action => action.primary);
  return primary?.disabled ? undefined : primary;
}

function bindAction(
  action: MenuAction,
  origin: Element | undefined
): MenuAction {
  const { onSelect } = action;
  if (!onSelect) return action;
  return { ...action, onSelect: () => onSelect(origin) };
}

/** Binds each action to the element it was asked for from, so a host renderer can
 * run `onSelect()` without knowing it. */
export function withOrigin(
  sections: MenuSections,
  origin: Element | undefined
): MenuSections {
  return sections.map(section =>
    'kind' in section
      ? section
      : section.map(entry =>
          entry.kind === 'submenu'
            ? { ...entry, sections: withOrigin(entry.sections, origin) }
            : bindAction(entry, origin)
        )
  );
}
