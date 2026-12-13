import { useCallback, type Ref, type RefCallback } from 'react';

function attach<T>(ref: Ref<T> | undefined, value: T | null) {
  if (typeof ref === 'function') {
    const cleanup = ref(value);
    return typeof cleanup === 'function' ? cleanup : () => ref(null);
  }
  if (!ref) return undefined;
  ref.current = value;
  return () => {
    ref.current = null;
  };
}

/** One callback ref that forwards to both refs, with React 19 cleanup. */
export function useMergedRefs<T>(
  first: Ref<T> | undefined,
  second: Ref<T> | undefined
): RefCallback<T> {
  return useCallback(
    (value: T | null) => {
      const cleanups = [attach(first, value), attach(second, value)];
      return () => cleanups.forEach(cleanup => cleanup?.());
    },
    [first, second]
  );
}
