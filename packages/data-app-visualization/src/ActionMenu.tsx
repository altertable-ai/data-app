import { useEffect, useEffectEvent, useState } from 'react';

import type { MenuRequest } from './action-menu.tsx';

/** The package's menu, for hosts that wrap or extend it. It loads when first needed,
 * so a host that draws its own menus never downloads it. */
export function ActionMenu(request: MenuRequest) {
  const [Popover, setPopover] = useState(() => loadedMenu);
  const close = useEffectEvent(() => request.onClose());

  useEffect(() => {
    if (Popover) return;
    let current = true;
    loadMenu().then(
      menu => {
        if (current) setPopover(() => menu);
      },
      (error: unknown) => {
        reportError(error);
        // The next request tries again.
        if (current) close();
      }
    );
    // Until the menu can dismiss itself, a press elsewhere or Escape withdraws
    // the request, so that it does not open late over other work.
    const dismissal = new AbortController();
    const options = { capture: true, signal: dismissal.signal };
    document.addEventListener('pointerdown', () => close(), options);
    document.addEventListener(
      'keydown',
      event => {
        if (event.key === 'Escape') close();
      },
      options
    );
    return () => {
      current = false;
      dismissal.abort();
    };
  }, [Popover]);

  return Popover ? <Popover {...request} /> : null;
}

let loadedMenu:
  | typeof import('./ActionMenuPopover.tsx').ActionMenuPopover
  | undefined;

async function loadMenu() {
  const module = await import('./ActionMenuPopover.tsx');
  loadedMenu = module.ActionMenuPopover;
  return loadedMenu;
}

let awaitingInteraction = false;

/** Loads the menu once someone starts to use the page, so it is there by the time
 * they open it, and a page that nobody touches, such as a capture, skips it. */
export function loadMenuOnInteraction() {
  if (awaitingInteraction || loadedMenu) return;
  awaitingInteraction = true;
  const interaction = new AbortController();
  for (const type of ['pointerover', 'pointerdown', 'keydown'])
    document.addEventListener(
      type,
      () => {
        interaction.abort();
        // Opening a menu loads it again and reports a failure.
        loadMenu().catch(() => {});
      },
      { capture: true, passive: true, signal: interaction.signal }
    );
}
