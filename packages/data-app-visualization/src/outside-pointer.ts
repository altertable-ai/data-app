import { useEffect, useEffectEvent } from 'react';

/** Calls `onOutside` when a pointer goes down outside every element `inside`
 * returns, while `active`: a tap elsewhere ends a touch reading or tooltip. */
export function useOutsidePointerDown(
  active: boolean,
  inside: () => readonly (Node | null | undefined)[],
  onOutside: () => void
) {
  const onPointerDown = useEffectEvent((event: PointerEvent) => {
    const target = event.target as Node;
    if (inside().some(node => node?.contains(target))) return;
    onOutside();
  });
  useEffect(() => {
    if (!active) return;
    document.addEventListener('pointerdown', onPointerDown, true);
    return () =>
      document.removeEventListener('pointerdown', onPointerDown, true);
  }, [active]);
}
