import { createContext, use, useLayoutEffect, useMemo } from 'react';

type Check = () => boolean;

export type Capture = ReturnType<typeof createCapture>;
export const CaptureContext = createContext<Capture | null>(null);

export function useCapture(onReady: (() => void) | undefined) {
  const parent = use(CaptureContext);
  const enabled = Boolean(onReady);
  const capture = useMemo(() => (enabled ? createCapture() : null), [enabled]);

  useLayoutEffect(() => {
    return onReady
      ? capture?.listen(() => {
          onReady();
          parent?.schedule();
        })
      : undefined;
  });

  useLayoutEffect(() => {
    return capture ? parent?.register(capture.isReady) : undefined;
  }, [capture, parent]);

  return capture ?? parent;
}

function createCapture() {
  const checks = new Set<Check>();
  let notify: (() => void) | undefined;
  let ready = false;
  let frame: number | undefined;

  function schedule() {
    if (!notify || frame !== undefined) return;
    ready = false;
    frame = requestAnimationFrame(() => {
      frame = undefined;
      // Layout discovers fonts used by newly committed text. A loadingdone
      // event can in turn schedule new measurements before fonts.ready resolves.
      document.documentElement.getBoundingClientRect();
      if (document.fonts.status === 'loading') {
        void document.fonts.ready.then(schedule);
        return;
      }
      for (const check of checks) if (!check()) return;
      ready = true;
      notify?.();
    });
  }

  return {
    listen(callback: () => void) {
      notify = callback;
      schedule();

      return () => {
        notify = undefined;
        if (frame !== undefined) cancelAnimationFrame(frame);
        frame = undefined;
      };
    },
    register(check: Check) {
      checks.add(check);
      schedule();

      return () => {
        checks.delete(check);
        schedule();
      };
    },
    isReady: () => ready,
    schedule,
  };
}

/** A check describes the committed render, never a pending React update. */
export function useCaptureCheck(check: Check) {
  const capture = use(CaptureContext);

  useLayoutEffect(() => capture?.register(check));
}
