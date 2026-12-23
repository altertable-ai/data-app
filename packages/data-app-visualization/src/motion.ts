import { useSyncExternalStore } from 'react';

const reducedMotion = '(prefers-reduced-motion: reduce)';

/** Scripted scrolling jumps instead of animating when the reader asks for reduced motion. */
export function scrollBehavior(): ScrollBehavior {
  return window.matchMedia(reducedMotion).matches ? 'instant' : 'smooth';
}

/** Whether the reader asks for reduced motion, kept current. */
export function usePrefersReducedMotion() {
  return useSyncExternalStore(
    onChange => {
      const query = window.matchMedia(reducedMotion);
      query.addEventListener('change', onChange);
      return () => query.removeEventListener('change', onChange);
    },
    () => window.matchMedia(reducedMotion).matches,
    () => false
  );
}
