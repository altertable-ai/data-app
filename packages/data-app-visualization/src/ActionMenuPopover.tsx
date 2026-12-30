import {
  Fragment,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type FocusEvent,
  type ReactNode,
} from 'react';
import { I18nProvider, SubmenuTrigger, useLocale } from 'react-aria-components';
import { createPortal } from 'react-dom';

import {
  filledSections,
  type MenuCheckboxes,
  type MenuEntry,
  type MenuRequest,
  type MenuSections,
} from './action-menu.tsx';
import { isRightToLeft } from './direction.ts';
import { ControlIcon, DisclosureIcon } from './icons.ts';
import {
  Menu,
  MenuItem,
  MenuPopover,
  MenuSection,
  MenuSeparator,
} from './Menu.tsx';
import { NARROW_WIDTH } from './narrow.ts';

/** What `ActionMenu` loads on demand. */
export function ActionMenuPopover({
  label,
  description,
  sections,
  anchor,
  onClose,
}: MenuRequest) {
  const descriptionId = useId();
  const point = useRef<ComponentRef<'span'>>(null);
  const element = anchor instanceof Element ? anchor : null;
  const triggerRef = useMemo(
    () => (element ? { current: element } : point),
    [element]
  );
  const [rtl] = useState(() =>
    isRightToLeft(
      anchor instanceof Element
        ? anchor
        : document.elementFromPoint(anchor.x, anchor.y)
    )
  );
  return (
    <MenuDirection rtl={rtl}>
      {!(anchor instanceof Element) &&
        // On the body, as a dialog that slides in would offset a fixed element. React
        // Aria misplaces a menu whose anchor is itself fixed, so it measures a child.
        createPortal(
          <span
            aria-hidden="true"
            className="altertable-menu-point"
            style={{ left: anchor.x, top: anchor.y }}
          >
            <span ref={point} />
          </span>,
          document.body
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
        {description && (
          <>
            <div id={descriptionId} className="altertable-menu-description">
              {description}
            </div>
            <MenuSeparator />
          </>
        )}
        <div role="presentation" onFocus={focusFirstEntry}>
          <MenuEntries
            label={label}
            describedBy={description ? descriptionId : undefined}
            sections={sections}
            onClose={onClose}
          />
        </div>
      </MenuPopover>
    </MenuDirection>
  );
}

/** Passes focus from the menu itself to its first entry. A button pressed by keyboard
 * clicks as a screen reader does, and React Aria then focuses only the menu, where
 * Enter does nothing. */
function focusFirstEntry({ target, currentTarget }: FocusEvent<HTMLElement>) {
  // Submenus report focus here too, from outside this element.
  if (target.role !== 'menu' || !currentTarget.contains(target)) return;
  target
    .querySelector<HTMLElement>(
      '[role^="menuitem"]:not([aria-disabled="true"])'
    )
    ?.focus({ preventScroll: true });
}

type MenuDirectionProps = { rtl: boolean; children: ReactNode };

/** React Aria takes a menu's side and arrow keys from the locale. Where the page
 * runs the other way, the same locale in a script of that direction keeps its
 * words and turns the menu. */
function MenuDirection({ rtl, children }: MenuDirectionProps) {
  const { locale, direction } = useLocale();
  const turned =
    (direction === 'rtl') === rtl
      ? locale
      : new Intl.Locale(locale, { script: rtl ? 'Arab' : 'Latn' }).toString();
  return <I18nProvider locale={turned}>{children}</I18nProvider>;
}

type MenuEntriesProps = {
  label: string;
  describedBy?: string;
  sections: MenuSections;
  /** Closes the whole menu, also from a submenu, which would close only itself. */
  onClose: () => void;
};

function MenuEntries({
  label,
  describedBy,
  sections,
  onClose,
}: MenuEntriesProps) {
  const shown = filledSections(sections);
  return (
    <Menu
      aria-label={label}
      aria-describedby={describedBy}
      // A menu opened on request takes focus, as a native context menu does.
      // oxlint-disable-next-line jsx-a11y/no-autofocus -- Menus move focus to their first item.
      autoFocus="first"
    >
      {shown.map((section, index) => (
        <Fragment key={index}>
          {index > 0 && <MenuSeparator />}
          {'kind' in section ? (
            <MenuCheckboxSection {...section} />
          ) : (
            <MenuSection>
              {section.map(entry => (
                <MenuEntryItem key={entry.id} entry={entry} onClose={onClose} />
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

type MenuEntryItemProps = { entry: MenuEntry; onClose: () => void };

function MenuEntryItem({ entry, onClose }: MenuEntryItemProps) {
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
        <ControlIcon
          icon={DisclosureIcon}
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
          <MenuEntries
            label={entry.label}
            sections={entry.sections}
            onClose={onClose}
          />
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
      onAction={() => {
        entry.onSelect?.();
        onClose();
      }}
    >
      {content}
    </MenuItem>
  );
}
