import type { Point } from './geography.ts';

const CLICK_DISTANCE_PX = 4;
/** A pause this long before letting go means the world should stay there. */
const GLIDE_PAUSE_MS = 60;

type MapPointerOptions = {
  /** Where an event is on the canvas. */
  getPosition: (event: PointerEvent) => Point;
  /** Whether two fingers zoom, which moves the world by itself. */
  isPinching: () => boolean;
  /** `isTouch` tells a finger, which could not hover first. */
  onPress: (at: Point, isTouch: boolean) => void;
  onHover: (at: Point) => void;
  onDragStart: () => void;
  onDrag: (from: Point, to: Point, elapsed: number) => void;
  /** `hasPaused` when the world rested before it was let go. */
  onDragEnd: (hasPaused: boolean) => void;
  /** A press that let go where it began. */
  onClick: (at: Point, event: PointerEvent) => void;
  onLeave: () => void;
};

type PointerState = Point & { isDown: boolean; isDragging: boolean };

/** Tells hovers, clicks, and drags of one pointer apart. */
export function listenToMapPointer(
  canvas: HTMLCanvasElement,
  {
    getPosition,
    isPinching,
    onPress,
    onHover,
    onDragStart,
    onDrag,
    onDragEnd,
    onClick,
    onLeave,
  }: MapPointerOptions
) {
  const controller = new AbortController();
  let pointer: PointerState | null = null;
  let pressedAt: Point = { x: 0, y: 0 };
  let lastDragTime = 0;

  function listen(
    type: `pointer${'down' | 'move' | 'up' | 'leave' | 'cancel'}`,
    handle: (event: PointerEvent) => void
  ) {
    canvas.addEventListener(type, handle, { signal: controller.signal });
  }

  listen('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary) return;
    pressedAt = getPosition(event);
    lastDragTime = event.timeStamp;
    pointer = { ...pressedAt, isDown: true, isDragging: false };
    canvas.setPointerCapture(event.pointerId);
    onPress(pressedAt, event.pointerType === 'touch');
  });

  listen('pointermove', event => {
    if (!event.isPrimary) return;
    const position = getPosition(event);
    if (!pointer?.isDown) {
      // A finger whose press was canceled has nothing left to do.
      if (event.pointerType === 'touch') return;
      pointer = { ...position, isDown: false, isDragging: false };
      onHover(position);
      return;
    }
    const isDragging =
      isPinching() ||
      pointer.isDragging ||
      Math.hypot(position.x - pressedAt.x, position.y - pressedAt.y) >
        CLICK_DISTANCE_PX;
    if (isDragging && !pointer.isDragging) onDragStart();
    if (isDragging && !isPinching())
      onDrag(pointer, position, Math.max(event.timeStamp - lastDragTime, 1));
    lastDragTime = event.timeStamp;
    pointer = { ...position, isDown: true, isDragging };
  });

  listen('pointerup', event => {
    if (!pointer?.isDown || !event.isPrimary) return;
    const { isDragging } = pointer;
    const position = getPosition(event);
    pointer =
      event.pointerType === 'touch'
        ? null
        : { ...position, isDown: false, isDragging: false };
    if (isDragging) onDragEnd(event.timeStamp - lastDragTime > GLIDE_PAUSE_MS);
    else onClick(position, event);
  });

  listen('pointerleave', event => {
    // A finger always leaves as it lifts; what it tapped stays named.
    if (pointer?.isDown || event.pointerType === 'touch') return;
    pointer = null;
    onLeave();
  });

  listen('pointercancel', event => {
    if (!event.isPrimary) return;
    pointer = null;
    onLeave();
  });

  return {
    isDown: () => pointer?.isDown ?? false,
    isOver: () => pointer !== null,
    /** Ends a press without a click, once something else took it over. */
    cancel() {
      pointer = null;
    },
    stop: () => controller.abort(),
  };
}
