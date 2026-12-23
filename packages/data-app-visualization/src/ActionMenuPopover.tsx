import {
  Fragment,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from 'react';
import { I18nProvider, SubmenuTrigger, useLocale } from 'react-aria-components';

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

/** What `ActionMenu` loads: everything here, with React Aria, stays out of the
 * bundle a page starts with. Import it only from there. */
export function ActionMenuPopover({
  label,
  sections,
  anchor,
  onClose,
}: MenuRequest) {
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
    </MenuDirection>
  );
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
