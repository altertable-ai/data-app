import {
  autoUpdate,
  flip,
  FloatingPortal,
  offset,
  shift,
  useFloating,
  useMergeRefs,
} from '@floating-ui/react';
import {
  Children,
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  type ComponentRef,
} from 'react';

import { classNames } from './classNames.ts';
import { followDirection } from './direction.ts';
import { useOutsidePointerDown } from './outside-pointer.ts';
import { type TooltipProps } from './Tooltip.tsx';
import { TooltipSurface } from './TooltipSurface.tsx';

const chartPointerPositions = new WeakMap<Document, { x: number; y: number }>();

function chartPointerMoved(document: Document, x: number, y: number) {
  const previous = chartPointerPositions.get(document);
  chartPointerPositions.set(document, { x, y });
  return !previous || previous.x !== x || previous.y !== y;
}

/** Samples that share one tooltip, so a chart mounts one tooltip however many samples it has. */
export type ChartTooltipSamples = {
  /**
   * The sample a pointer or focus event inspects, or undefined where it
   * inspects none. Called after the trigger's own handler for the same event.
   */
  at(event: { target: EventTarget | null }): number | undefined;
  /**
   * The sample gets `data-open` while inspected. Its control is the sample
   * itself when focusable, or its first child when wrapped.
   */
  element(sample: number): Element | null;
};

export function ChartTooltip({
  content,
  children,
  onOpenChange,
  variant = 'chart',
  align = 'center',
  placement,
  followCursor = true,
  anchorRect,
  boundaryRefs,
  samples,
  portalRoot,
  className,
  ref,
  onPointerEnter,
  onPointerMove,
  onPointerLeave,
  onPointerDown,
  onFocus,
  onBlur,
  ...props
}: Omit<TooltipProps, 'content' | 'onOpenChange'> & {
  /** With `samples`, renders the inspected sample. */
  content: ReactNode | ((sample: number) => ReactNode);
  onOpenChange?: (open: boolean, sample: number) => void;
  /** Internal geometry anchor for charts whose hit area extends beyond the mark. */
  anchorRect?: (sample: number) => DOMRect | null;
  boundaryRefs?: readonly RefObject<Element | null>[];
  /** Inspect several samples from one trigger. Without it, the trigger is sample 0. */
  samples?: ChartTooltipSamples;
}) {
  const tooltipId = useId();
  const [open, setOpen] = useState(false);
  const [sample, setSample] = useState(0);
  // Read when floating-ui measures the anchor, after the event that set it.
  const inspected = useRef(0);
  const pointer = useRef({ x: 0, y: 0 });
  const inspectedRect = useRef<DOMRect | null>(null);
  const latestAnchorRect = useRef(anchorRect);
  const latestSamples = useRef(samples);
  useLayoutEffect(() => {
    latestAnchorRect.current = anchorRect;
    latestSamples.current = samples;
  });
  const body =
    typeof content === 'function' ? open && content(sample) : content;
  const visible = open && body != null && body !== false;
  const notifyOpenChange = useEffectEvent((value: boolean, current: number) =>
    onOpenChange?.(value, current)
  );
  useEffect(() => {
    notifyOpenChange(visible, sample);
  }, [visible, sample]);
  // New data can leave no sample to inspect: close rather than reopen later.
  if (samples && open && !visible) setOpen(false);
  const [dialogRoot, setDialogRoot] = useState<ComponentRef<'dialog'> | null>(
    null
  );
  const suppressed = useRef(false);
  const side = placement ?? 'top';

  function close() {
    setOpen(false);
  }

  /** Inspects `next`, positioned from the pointer unless the chart anchors it. */
  function inspectAt(
    next: number,
    event: { clientX: number; clientY: number }
  ) {
    inspected.current = next;
    setSample(next);
    pointer.current = { x: event.clientX, y: event.clientY };
    if (visible) update();
  }

  const closeFromEffect = useEffectEvent(close);

  useEffect(() => {
    if (!visible) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      suppressed.current = true;
      closeFromEffect();
    }

    document.addEventListener('keydown', onKeyDown);

    return () => document.removeEventListener('keydown', onKeyDown);
  }, [visible]);

  // Shared samples are marked in place, so inspecting one renders no sample.
  // Checked after every render: new data can move another sample into place.
  const marked = useRef<{
    element: Element;
    control: Element | null;
    describedBy: string | null;
  }>(null);
  function unmark() {
    const current = marked.current;
    if (!current) return;
    marked.current = null;
    current.element.removeAttribute('data-open');
    if (current.describedBy)
      current.control?.setAttribute('aria-describedby', current.describedBy);
    else current.control?.removeAttribute('aria-describedby');
  }
  const unmarkFromEffect = useEffectEvent(unmark);
  useLayoutEffect(() => {
    const element = (visible && samples?.element(sample)) || null;
    const control = element?.hasAttribute('tabindex')
      ? element
      : (element?.firstElementChild ?? null);
    if (
      marked.current?.element === element &&
      marked.current.control === control
    )
      return;
    unmark();
    if (!element) return;
    const describedBy = control?.getAttribute('aria-describedby') ?? null;
    marked.current = { element, control, describedBy };
    element.setAttribute('data-open', 'true');
    control?.setAttribute(
      'aria-describedby',
      describedBy ? `${describedBy} ${tooltipId}` : tooltipId
    );
  });
  useLayoutEffect(() => () => unmarkFromEffect(), []);

  const boundaries = boundaryRefs?.flatMap(ref =>
    ref.current ? [ref.current] : []
  );
  const overflowOptions = boundaries?.length
    ? { boundary: boundaries, padding: 8 }
    : undefined;
  const { refs, floatingStyles, update } = useFloating({
    open: visible,
    onOpenChange: setOpen,
    placement: align === 'center' ? side : `${side}-${align}`,
    strategy: 'fixed',
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(16),
      flip(overflowOptions),
      shift({
        padding: 12,
        ...overflowOptions,
        crossAxis: Boolean(overflowOptions),
      }),
    ],
  });

  // One reference for the trigger's lifetime: moving between samples only
  // repositions, instead of restarting autoUpdate's ancestor observers.
  // A shared trigger may have no box, so autoUpdate watches the sample that
  // opened the tooltip for layout shifts; its samples move together.
  const positionReference = useMemo(
    () => ({
      get contextElement() {
        const sample = latestSamples.current?.element(inspected.current);
        return sample ?? refs.domReference.current ?? undefined;
      },
      getBoundingClientRect() {
        const anchor = latestAnchorRect.current?.(inspected.current);
        if (anchor) return anchor;
        const { x, y } = pointer.current;
        return new DOMRect(x, y, 0, 0);
      },
    }),
    [refs]
  );
  const attachTrigger = useCallback(
    (element: ComponentRef<'span'> | null) => {
      setDialogRoot(element?.closest('dialog') ?? null);
      refs.setPositionReference(element ? positionReference : null);
    },
    [refs, positionReference]
  );

  // A scroll event is dispatched after the scroll, possibly after the pointer
  // moved onto a sample the scroll had brought into place. Such a scroll
  // leaves the sample where it was inspected; any other scroll closes.
  // Measured on commit, when the browser lays out the tooltip anyway.
  const measureInspection = useEffectEvent(() => {
    inspectedRect.current =
      samples?.element(inspected.current)?.getBoundingClientRect() ?? null;
  });
  useLayoutEffect(() => {
    if (visible) measureInspection();
  }, [visible, sample]);
  const scrollPreceded = useEffectEvent((target: EventTarget | null) => {
    const element = samples?.element(inspected.current);
    const inspectedAt = inspectedRect.current;
    if (!element || !inspectedAt || !(target instanceof Node)) return false;
    if (!target.contains(element)) return false;
    const rect = element.getBoundingClientRect();
    return rect.x === inspectedAt.x && rect.y === inspectedAt.y;
  });

  useEffect(() => {
    if (!visible) return;
    function onScroll(event: Event) {
      if (scrollPreceded(event.target)) return;
      suppressed.current = false;
      closeFromEffect();
    }
    window.addEventListener('scroll', onScroll, true);
    return () => window.removeEventListener('scroll', onScroll, true);
  }, [visible]);

  useOutsidePointerDown(
    visible,
    () => [refs.domReference.current, refs.floating.current],
    close
  );

  function inspectPointer(event: ReactPointerEvent<ComponentRef<'span'>>) {
    const next = samples ? samples.at(event) : 0;
    if (next === undefined) {
      suppressed.current = false;
      close();
      return;
    }
    const changed = next !== inspected.current;
    // Escape suppresses only the sample it dismissed.
    if (changed) suppressed.current = false;
    // A fixed tooltip stays at its entry position while it inspects one
    // sample, but real mouse movement can resume inspection after dismissal.
    if (changed || !visible) inspectAt(next, event);
    else if (followCursor) {
      pointer.current = { x: event.clientX, y: event.clientY };
      update();
    }
    if (!suppressed.current) setOpen(true);
  }

  const triggerRef = useMergeRefs([refs.setReference, ref, attachTrigger]);
  const floatingRef = useCallback(
    (element: ComponentRef<'span'> | null) => {
      followDirection(element, refs.domReference);
      refs.setFloating(element);
    },
    [refs]
  );

  return (
    <>
      <span
        {...props}
        ref={triggerRef}
        data-variant={variant}
        data-open={visible || undefined}
        className={classNames('altertable-tooltip-trigger', className)}
        onPointerEnter={event => {
          onPointerEnter?.(event);
          if (
            event.defaultPrevented ||
            event.pointerType !== 'mouse' ||
            suppressed.current
          )
            return;
          if (
            chartPointerMoved(
              event.currentTarget.ownerDocument,
              event.clientX,
              event.clientY
            )
          )
            inspectPointer(event);
        }}
        onPointerMove={event => {
          onPointerMove?.(event);
          if (event.defaultPrevented || event.pointerType !== 'mouse') return;
          if (
            chartPointerMoved(
              event.currentTarget.ownerDocument,
              event.clientX,
              event.clientY
            )
          )
            inspectPointer(event);
        }}
        onPointerLeave={event => {
          onPointerLeave?.(event);
          suppressed.current = false;
          if (event.pointerType === 'mouse' && !event.defaultPrevented) close();
        }}
        onFocus={event => {
          onFocus?.(event);
          // A sample reached by keyboard shows its tooltip, above its middle.
          if (!samples || !(event.target instanceof Element)) return;
          if (!event.target.matches(':focus-visible')) return;
          const next = samples.at(event);
          const element = next === undefined ? null : samples.element(next);
          if (next === undefined || !element) return;
          const rect = element.getBoundingClientRect();
          suppressed.current = false;
          inspectAt(next, {
            clientX: rect.x + rect.width / 2,
            clientY: rect.y,
          });
          setOpen(true);
        }}
        onBlur={event => {
          onBlur?.(event);
          if (!samples) return;
          const next = event.relatedTarget;
          if (!(next instanceof Node) || !event.currentTarget.contains(next))
            close();
        }}
        onPointerDown={event => {
          onPointerDown?.(event);
          if (event.defaultPrevented || event.pointerType === 'mouse') return;
          // A tap toggles the sample it inspects and switches between samples.
          const next = samples ? samples.at(event) : 0;
          if (next === undefined || (visible && next === inspected.current)) {
            close();
            return;
          }
          inspectAt(next, event);
          setOpen(true);
        }}
      >
        {samples
          ? children
          : Children.map(children, child =>
              isValidElement<{ 'aria-describedby'?: string }>(child)
                ? cloneElement(child, {
                    'aria-describedby':
                      [
                        child.props['aria-describedby'],
                        visible ? tooltipId : undefined,
                      ]
                        .filter(Boolean)
                        .join(' ') || undefined,
                  })
                : child
            )}
      </span>
      {visible && (
        <FloatingPortal root={portalRoot ?? dialogRoot ?? undefined}>
          <TooltipSurface
            ref={floatingRef}
            data-variant={variant}
            style={floatingStyles}
            role="tooltip"
            id={tooltipId}
          >
            {body}
          </TooltipSurface>
        </FloatingPortal>
      )}
    </>
  );
}
