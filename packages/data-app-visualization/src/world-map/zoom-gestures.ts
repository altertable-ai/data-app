import { clamp } from './geography.ts';

type ClientPoint = { clientX: number; clientY: number };

/** Safari's own event for a trackpad pinch. Its scale starts at 1. */
type GestureEvent = Event & ClientPoint & { scale: number };

const LINE_PX = 16;
/** A notch of a mouse wheel moves as far as a fast pinch. */
const MAX_WHEEL_PX = 25;
const ZOOM_PER_WHEEL_PX = 0.01;

type ZoomGestureHandlers = {
  /** A step of a wheel or a trackpad, as a factor to zoom by. */
  onZoom: (factor: number, at: ClientPoint) => void;
  /** Two fingers that spread, close, or move along together. */
  onPinch: (factor: number, from: ClientPoint, to: ClientPoint) => void;
};

/**
 * Listens to pinches, and to scrolls with ⌘ or Ctrl. A plain scroll still moves
 * the page.
 */
export function listenToZoomGestures(
  element: HTMLElement,
  { onZoom, onPinch }: ZoomGestureHandlers
) {
  const controller = new AbortController();
  const touches = new Map<number, ClientPoint>();
  let gestureScale = 1;

  function listen<TEvent extends Event>(
    types: string[],
    handle: (event: TEvent) => void
  ) {
    for (const type of types) {
      element.addEventListener(type, event => handle(event as TEvent), {
        signal: controller.signal,
        passive: false,
      });
    }
  }

  listen<WheelEvent>(['wheel'], event => {
    // Browsers report a trackpad pinch as a scroll with Ctrl.
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    const distance =
      event.deltaY *
      (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? LINE_PX : 1);
    const limited = clamp(distance, -MAX_WHEEL_PX, MAX_WHEEL_PX);
    onZoom(Math.exp(-limited * ZOOM_PER_WHEEL_PX), event);
  });

  listen<PointerEvent>(['pointerdown'], event => {
    if (event.pointerType === 'touch') touches.set(event.pointerId, event);
  });
  listen<PointerEvent>(['pointermove'], event => {
    if (!touches.has(event.pointerId)) return;
    const before = getPinch(touches);
    touches.set(event.pointerId, event);
    const after = getPinch(touches);
    if (before && after) {
      onPinch(after.distance / before.distance, before, after);
    }
  });
  listen<PointerEvent>(['pointerup', 'pointercancel'], event => {
    touches.delete(event.pointerId);
  });
  // Two fingers zoom the map, so they must not scroll the page as well.
  listen<TouchEvent>(['touchstart'], event => {
    if (event.touches.length > 1) event.preventDefault();
  });

  listen<GestureEvent>(['gesturestart'], event => {
    event.preventDefault();
    gestureScale = event.scale;
  });
  listen<GestureEvent>(['gesturechange'], event => {
    event.preventDefault();
    // On touch screens, the pointers above already tell.
    if (touches.size === 0) onZoom(event.scale / gestureScale, event);
    gestureScale = event.scale;
  });

  return {
    isPinching: () => touches.size > 1,
    stop: () => controller.abort(),
  };
}

/** How far apart two fingers are, and the middle between them. */
function getPinch(touches: ReadonlyMap<number, ClientPoint>) {
  const [first, second] = touches.values();
  if (!first || !second || touches.size > 2) return null;
  return {
    distance: Math.max(
      1,
      Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY)
    ),
    clientX: (first.clientX + second.clientX) / 2,
    clientY: (first.clientY + second.clientY) / 2,
  };
}
