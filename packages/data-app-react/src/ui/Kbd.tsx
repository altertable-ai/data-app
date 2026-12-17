import { classNames } from '@altertable/data-app-visualization/internal';
import { type ComponentProps } from 'react';

import { shortcutLabel, type Shortcut } from './shortcuts.ts';

export type KbdProps = ComponentProps<'kbd'> & { shortcut?: Shortcut };

/** A visible key or shortcut. Keep aria-keyshortcuts on the associated control. */
export function Kbd({ shortcut, children, className, ...props }: KbdProps) {
  return (
    <kbd {...props} className={classNames('altertable-kbd', className)}>
      {shortcut ? shortcutLabel(shortcut) : children}
    </kbd>
  );
}
