import {
  createContext,
  use,
  useLayoutEffect,
  useMemo,
  useEffectEvent,
  useRef,
  type RefObject,
} from 'react';

type Check = () => boolean;

type Capture = ReturnType<typeof createCapture>;
export const CaptureContext = createContext<Capture | null>(null);

export function useCapture(
  onReady: (() => void) | undefined,
  container: RefObject<HTMLElement | null>
) {
  const parent = use(CaptureContext);
  const enabled = Boolean(onReady);
  const capture = useMemo(() => (enabled ? createCapture() : null), [enabled]);

  const notify = useEffectEvent(() => onReady?.());
  const width = useRef<number | undefined>(undefined);

  useLayoutEffect(() => {
    const element = container.current;
    if (!capture || !element) return;

    // React may render the parent in response to onReady. Only changes to the
    // committed content should start another capture.
    const observer = new MutationObserver(records => {
      if (contentChanged(records)) capture.schedule();
    });
    observer.observe(element, {
      subtree: true,
      childList: true,
      characterData: true,
      attributeOldValue: true,
    });
    const unregister = parent?.register(capture.isReady);
    const stop = capture.listen(() => {
      notify();
      parent?.schedule();
    });

    return () => {
      observer.disconnect();
      unregister?.();
      stop();
    };
  }, [capture, container, parent]);

  // A host can widen the page without changing any of the children.
  useLayoutEffect(() => {
    if (!capture) return;
    const next = container.current?.parentElement?.clientWidth;
    if (width.current !== next) capture.schedule();
    width.current = next;
  });

  return capture ?? parent;
}

// React can temporarily clear and restore an attribute (such as an input's
// name) during a single commit. Compare the first value with the final one.
function contentChanged(records: MutationRecord[]) {
  const seen = new Map<Element, Set<string>>();
  for (const { target, attributeName, oldValue } of records) {
    if (!attributeName || !(target instanceof Element)) return true;
    const names = seen.get(target);
    if (names?.has(attributeName)) continue;
    if (target.getAttribute(attributeName) !== oldValue) return true;
    if (names) names.add(attributeName);
    else seen.set(target, new Set([attributeName]));
  }
  return false;
}

function createCapture() {
  const checks = new Set<Check>();
  let notify: (() => void) | undefined;
  let ready = false;
  let frame: number | undefined;

  function checksPass() {
    for (const check of checks) if (!check()) return false;
    return true;
  }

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
      if (!checksPass()) return;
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
    // An ancestor can resize before ResizeObserver delivers the new dimensions.
    isReady: () => ready && checksPass(),
    schedule,
  };
}

/** A check describes the committed render, never a pending React update. */
export function useCaptureCheck<T>(
  measurement: T,
  check: (value: T) => boolean
) {
  const capture = use(CaptureContext);
  const matches = useEffectEvent(check);

  useLayoutEffect(
    () => capture?.register(() => matches(measurement)),
    [capture, measurement]
  );
}
