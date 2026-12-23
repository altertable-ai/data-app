import type { MenuRequest } from './action-menu.tsx';
import { onDemand, useOnDemand } from './on-demand.ts';
import { useOutsidePointerDown } from './outside-pointer.ts';

/** The popup, with React Aria. */
export const actionMenuPopover = onDemand(
  () => import('./ActionMenuPopover.tsx')
);

/** The package's menu, for hosts that wrap or extend it. It loads when first needed,
 * so a host that draws its own menus never downloads it. */
export function ActionMenu(request: MenuRequest) {
  const popover = useOnDemand(actionMenuPopover, request.onClose);
  // A press while it loads moves on, so the menu must not open late.
  useOutsidePointerDown(!popover, () => [], request.onClose);
  return popover ? <popover.ActionMenuPopover {...request} /> : null;
}
