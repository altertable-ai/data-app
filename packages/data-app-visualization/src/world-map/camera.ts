import { ease, mix } from './easing.ts';
import {
  type Coordinates,
  type MapArea,
  type Place,
  type Point,
  type Vector,
  WORLD_MAP_SIZE,
  clamp,
  projectToGlobe,
  projectToMap,
  unprojectFromGlobe,
  unprojectFromMap,
} from './geography.ts';

const GLOBE_RADIUS_SHARE = 0.47;
/** The edges only hold empty sea, so they can go out of sight. */
const MAP_WIDTH_SHARE = 1.05;
const MAP_HEIGHT_SHARE = 0.98;
/** Beyond it, the outlines look rough. */
const MAX_ZOOM = 6;
const ZOOM_STEP = 2;
const ZOOM_MS = 80;
/** How long the world keeps gliding once let go. */
const GLIDE_MS = 280;
const MIN_GLIDE_PX_PER_MS = 0.02;
/** Too close to the rim, a place moves too little to follow the pointer. */
const HOLDABLE_DEPTH = 0.25;
const SLIDE_MS = 140;
const SPIN_PER_MS = 0.00006;
const MAX_PITCH = 1.1;
/** How quickly the globe reaches a country, starting and stopping softly. */
const TURN_RATE_PER_MS = 0.006;
const ARRIVAL_DISTANCE = 0.01;
/** A country this close to the front is easy to see, so the globe stays put. */
const IN_VIEW_DEPTH = 0.6;
/** Once zoomed, the edges are too far out to notice a country. */
const IN_VIEW_SHARE = 0.75;

/** Framing an area leaves this much around it, for bubbles and their labels… */
const FRAME_PADDING_PX = 48;
/** …and enough of the world to recognize where it is. */
const MAX_FRAME_ZOOM = 4;

/** A spring that never overshoots, so changing course midway stays smooth. */
function getTurnAcceleration(distance: number, speed: number): number {
  return TURN_RATE_PER_MS * (TURN_RATE_PER_MS * distance - 2 * speed);
}

type Size = { width: number; height: number };

type CameraStep = {
  /** A finger or a button holds the world in place. */
  isHeld: boolean;
  /** Someone looks at a place, so the globe does not turn by itself. */
  isWatched: boolean;
};

/**
 * Where the world is on screen, flat or as a globe, and how it moves there:
 * dragged, gliding once let go, zooming around a point, or turning to a place.
 * It moves on each `step`, and at once when `isStill`.
 */
export function createWorldMapCamera({ isStill }: { isStill: boolean }) {
  let size: Size = { width: 0, height: 0 };
  let isGlobe = false;
  let yaw = 0;
  let pitch = 0.2;
  let spin = 0;
  let tilt = 0;
  /** Where the globe is turning to, until it arrives or is dragged away. */
  let destination: Vector | null = null;
  /** A globe someone has turned stays where they left it. */
  let hasBeenTurned = false;
  let zoom = 1;
  let targetZoom = 1;
  /** The point on screen that keeps its place while the world zooms. */
  let zoomAnchor: Point = { x: 0, y: 0 };
  /** How fast the world moves by itself, in pixels per millisecond. */
  let glide: Point = { x: 0, y: 0 };
  /** How far the zoomed flat map has moved, never past its edges. */
  let offset: Point = { x: 0, y: 0 };
  /** The offset that the flat map is sliding to. */
  let slideTarget: Point | null = null;

  function getMiddle(): Point {
    return { x: size.width / 2, y: size.height / 2 };
  }

  function getGlobeRadius(): number {
    return Math.min(size.width, size.height) * GLOBE_RADIUS_SHARE * zoom;
  }

  /** Pixels for each unit of the projection. */
  function getMapScale(): number {
    return (
      zoom *
      Math.min(
        (size.width * MAP_WIDTH_SHARE) / WORLD_MAP_SIZE.width,
        (size.height * MAP_HEIGHT_SHARE) / WORLD_MAP_SIZE.height
      )
    );
  }

  function getMapOrigin(): Point {
    const scale = getMapScale();
    return {
      x: offset.x + (size.width * zoom - WORLD_MAP_SIZE.width * scale) / 2,
      // A little higher, above the timeline.
      y: offset.y + (size.height * zoom - WORLD_MAP_SIZE.height * scale) * 0.45,
    };
  }

  function keepOnScreen({ x, y }: Point): Point {
    return {
      x: clamp(x, size.width * (1 - zoom), 0),
      y: clamp(y, size.height * (1 - zoom), 0),
    };
  }

  function setZoom(nextZoom: number) {
    const growth = nextZoom / zoom;
    const place = isGlobe ? getCoordinatesAt(zoomAnchor) : null;
    zoom = nextZoom;
    if (isGlobe) {
      if (place) turnPlaceTo(place, zoomAnchor);
      return;
    }
    offset = keepOnScreen({
      x: zoomAnchor.x - (zoomAnchor.x - offset.x) * growth,
      y: zoomAnchor.y - (zoomAnchor.y - offset.y) * growth,
    });
  }

  /** Turns the globe until a place is at a point on screen. */
  function turnPlaceTo(coordinates: Coordinates, to: Point) {
    const radius = getGlobeRadius();
    const { x, z } = projectToGlobe(coordinates);
    // Both angles depend on each other, so a few rounds settle them.
    for (let round = 0; round < 4; round++) {
      const spot = createPlacer()(coordinates);
      const turnedZ = x * Math.sin(yaw) + z * Math.cos(yaw);
      yaw -= (to.x - spot.x) / (radius * Math.max(turnedZ, HOLDABLE_DEPTH));
      pitch = clamp(
        pitch +
          (to.y - spot.y) / (radius * Math.max(spot.depth, HOLDABLE_DEPTH)),
        -MAX_PITCH,
        MAX_PITCH
      );
    }
  }

  /** Moves the world along, so what was under one point ends under the other. */
  function pan(from: Point, to: Point) {
    if (!isGlobe) {
      offset = keepOnScreen({
        x: offset.x + to.x - from.x,
        y: offset.y + to.y - from.y,
      });
      return;
    }
    const place = getCoordinatesAt(from);
    if (place && createPlacer()(place).depth > HOLDABLE_DEPTH) {
      turnPlaceTo(place, to);
      return;
    }
    yaw -= (to.x - from.x) / getGlobeRadius();
    pitch = clamp(
      pitch + (to.y - from.y) / getGlobeRadius(),
      -MAX_PITCH,
      MAX_PITCH
    );
  }

  /** Finds places on the shape on screen. */
  function createPlacer(): (coordinates: Coordinates) => Place {
    if (!isGlobe) {
      const scale = getMapScale();
      const origin = getMapOrigin();
      return coordinates => {
        const { x, y } = projectToMap(coordinates);
        return { x: origin.x + x * scale, y: origin.y + y * scale, depth: 1 };
      };
    }
    const radius = getGlobeRadius();
    const [sinYaw, cosYaw] = [Math.sin(yaw), Math.cos(yaw)];
    const [sinPitch, cosPitch] = [Math.sin(pitch), Math.cos(pitch)];

    return coordinates => {
      const globe = projectToGlobe(coordinates);
      const turnedZ = globe.x * sinYaw + globe.z * cosYaw;
      const globeX = globe.x * cosYaw - globe.z * sinYaw;
      const globeY = globe.y * cosPitch - turnedZ * sinPitch;
      const depth = globe.y * sinPitch + turnedZ * cosPitch;
      return {
        x: size.width / 2 + globeX * radius,
        y: size.height / 2 - globeY * radius,
        depth,
      };
    };
  }

  function getCoordinatesAt(point: Point): Coordinates | null {
    if (!isGlobe) {
      const origin = getMapOrigin();
      const scale = getMapScale();
      return unprojectFromMap({
        x: (point.x - origin.x) / scale,
        y: (point.y - origin.y) / scale,
      });
    }
    const x = (point.x - size.width / 2) / getGlobeRadius();
    const y = (size.height / 2 - point.y) / getGlobeRadius();
    const distance = Math.hypot(x, y);
    if (distance > 1) return null;
    const depth = Math.sqrt(1 - distance ** 2);
    const turnedZ = depth * Math.cos(pitch) - y * Math.sin(pitch);
    return unprojectFromGlobe({
      x: x * Math.cos(yaw) + turnedZ * Math.sin(yaw),
      y: y * Math.cos(pitch) + depth * Math.sin(pitch),
      z: turnedZ * Math.cos(yaw) - x * Math.sin(yaw),
    });
  }

  function stop() {
    slideTarget = null;
    destination = null;
    spin = 0;
    tilt = 0;
    glide = { x: 0, y: 0 };
  }

  function zoomTo(nextZoom: number, at: Point) {
    targetZoom = clamp(nextZoom, 1, MAX_ZOOM);
    zoomAnchor = at;
    stop();
  }

  function face(center: Coordinates) {
    stop();
    const { x, y, z } = projectToGlobe(center);
    yaw = Math.atan2(x, z);
    pitch = clamp(Math.asin(y), -MAX_PITCH, MAX_PITCH);
  }

  function bringIntoView(center: Coordinates) {
    const { x, y, depth } = createPlacer()(center);
    const isInView =
      depth >= IN_VIEW_DEPTH &&
      Math.abs(x / size.width - 0.5) <= IN_VIEW_SHARE / 2 &&
      Math.abs(y / size.height - 0.5) <= IN_VIEW_SHARE / 2;
    if (isInView) return;
    if (isGlobe) {
      destination = projectToGlobe(center);
    } else {
      slideTarget = keepOnScreen({
        x: offset.x + size.width / 2 - x,
        y: offset.y + size.height / 2 - y,
      });
    }
  }

  /** Moves on by `elapsed`. Returns whether there is more to move. */
  function step(elapsed: number, { isHeld, isWatched }: CameraStep): boolean {
    let isMoving = false;
    if (zoom !== targetZoom) {
      const isThere = isStill || Math.abs(targetZoom / zoom - 1) < 0.002;
      // Each moment grows it by the same share, so it looks even.
      const growth = (targetZoom / zoom) ** ease(elapsed, ZOOM_MS);
      setZoom(isThere ? targetZoom : zoom * growth);
      isMoving = true;
    }
    if (slideTarget) {
      const { x, y } = slideTarget;
      const isThere = isStill || Math.hypot(x - offset.x, y - offset.y) < 0.5;
      const share = isThere ? 1 : ease(elapsed, SLIDE_MS);
      offset = { x: mix(offset.x, x, share), y: mix(offset.y, y, share) };
      if (isThere) slideTarget = null;
      isMoving = true;
    }

    if (isHeld) return isMoving;
    if (Math.hypot(glide.x, glide.y) > MIN_GLIDE_PX_PER_MS && !isStill) {
      const middle = getMiddle();
      pan(middle, {
        x: middle.x + glide.x * elapsed,
        y: middle.y + glide.y * elapsed,
      });
      const share = ease(elapsed, GLIDE_MS);
      glide = { x: mix(glide.x, 0, share), y: mix(glide.y, 0, share) };
      isMoving = true;
    }
    if (!isGlobe) return isMoving;

    if (destination) {
      const targetYaw = Math.atan2(destination.x, destination.z);
      const yawLeft = Math.atan2(
        Math.sin(targetYaw - yaw),
        Math.cos(targetYaw - yaw)
      );
      const pitchLeft = Math.asin(destination.y) - pitch;
      if (isStill) {
        yaw += yawLeft;
        pitch += pitchLeft;
        stop();
        return isMoving;
      }
      spin += getTurnAcceleration(yawLeft, spin) * elapsed;
      tilt += getTurnAcceleration(pitchLeft, tilt) * elapsed;
      yaw += spin * elapsed;
      pitch += tilt * elapsed;
      if (Math.hypot(yawLeft, pitchLeft) < ARRIVAL_DISTANCE) stop();
      return true;
    }

    const isWaiting = isStill || hasBeenTurned || zoom > 1 || isWatched;
    spin = mix(spin, isWaiting ? 0 : -SPIN_PER_MS, ease(elapsed, 350));
    yaw += spin * elapsed;
    return isMoving || Math.abs(spin) > 0.000001;
  }

  return {
    createPlacer,
    getCoordinatesAt,
    bringIntoView,
    face,
    step,
    stop,
    zoomTo,
    /** What the GPU draws the world with. */
    getView: () => ({
      size,
      isGlobe,
      zoom,
      yaw,
      pitch,
      mapOrigin: getMapOrigin(),
      mapScale: getMapScale(),
      globeRadius: getGlobeRadius(),
    }),
    /** The zoom it is on its way to, and the end of the range that is, if any. */
    getTargetZoom: () => targetZoom,
    getZoomLimit(): 'min' | 'max' | null {
      if (targetZoom === 1) return 'min';
      return targetZoom === MAX_ZOOM ? 'max' : null;
    },
    canDrag: () => isGlobe || zoom > 1,
    /** Whether it still shows what it opened with. */
    isUntouched: () => !hasBeenTurned && zoom === 1,
    resize(nextSize: Size) {
      size = nextSize;
      offset = keepOnScreen(offset);
    },
    /** Starts over with one shape, showing all of it. */
    show(shape: { isGlobe: boolean }) {
      isGlobe = shape.isGlobe;
      zoomTo(1, zoomAnchor);
      zoom = 1;
      offset = { x: 0, y: 0 };
      hasBeenTurned = false;
    },
    /** Shows an area of the flat map as large as it fits. */
    frame({ left, right, top, bottom }: MapArea) {
      stop();
      const wholeScale = getMapScale() / zoom;
      const nextZoom = Math.min(
        (size.width - 2 * FRAME_PADDING_PX) / ((right - left) * wholeScale),
        (size.height - 2 * FRAME_PADDING_PX) / ((bottom - top) * wholeScale)
      );
      zoom = clamp(nextZoom, 1, MAX_FRAME_ZOOM);
      targetZoom = zoom;
      offset = { x: 0, y: 0 };
      const origin = getMapOrigin();
      const scale = getMapScale();
      offset = keepOnScreen({
        x: size.width / 2 - origin.x - ((left + right) / 2) * scale,
        y: size.height / 2 - origin.y - ((top + bottom) / 2) * scale,
      });
    },
    zoomBy(change: 'in' | 'out' | 'fit') {
      const nextZoom = {
        in: targetZoom * ZOOM_STEP,
        out: targetZoom / ZOOM_STEP,
        fit: 1,
      }[change];
      zoomTo(nextZoom, getMiddle());
    },
    /** Grows the world by up to `growth`, with a place on it in the middle. */
    zoomInto(growth: number, at: Point, center: Coordinates | undefined) {
      const nextZoom = clamp(zoom * growth, 1, MAX_ZOOM);
      const middle = getMiddle();
      hasBeenTurned = true;
      if (isGlobe) {
        zoomTo(nextZoom, middle);
        if (center) destination = projectToGlobe(center);
        return;
      }
      // Growing around this point carries the place to the middle.
      const shownGrowth = nextZoom / zoom;
      if (shownGrowth <= 1) return;
      zoomTo(nextZoom, {
        x: (middle.x - at.x * shownGrowth) / (1 - shownGrowth),
        y: (middle.y - at.y * shownGrowth) / (1 - shownGrowth),
      });
    },
    /** Two fingers spread by `factor` as the point between them moves along. */
    pinch(factor: number, from: Point, to: Point) {
      zoomTo(zoom * factor, to);
      hasBeenTurned = true;
      pan(from, to);
      // Fingers already move smoothly, so the world keeps up with them.
      setZoom(targetZoom);
    },
    /** Stops a glide, as pressing the world does. */
    catch() {
      glide = { x: 0, y: 0 };
    },
    /** Moves the world along with the pointer, and keeps its speed to glide on. */
    drag(from: Point, to: Point, elapsed: number) {
      const previousGlide = glide;
      stop();
      hasBeenTurned = true;
      pan(from, to);
      glide = {
        x: mix(previousGlide.x, (to.x - from.x) / elapsed, 0.6),
        y: mix(previousGlide.y, (to.y - from.y) / elapsed, 0.6),
      };
    },
  };
}
