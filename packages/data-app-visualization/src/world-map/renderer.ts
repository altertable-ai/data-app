import type { CanvasPlayback } from '../canvas-playback.ts';
import { createWorldMapCamera } from './camera.ts';
import {
  type HeatedBubble,
  getClusterCountries,
  getOpeningGrowth,
} from './clusters.ts';
import { toCountryCode } from './country-codes.ts';
import { ease, mix } from './easing.ts';
import { type ShownCluster, createGathering } from './gathering.ts';
import {
  type Coordinates,
  INNER_VALUE_RADIUS_PX,
  type Place,
  type Point,
  type Vector,
  clamp,
  getCountries,
  getCountryAt,
  getMapArea,
  getSunDirection,
} from './geography.ts';
import {
  COUNTRY_STATE_SIZE,
  type MapLight,
  type MapPalette,
  createWorldMapGpu,
} from './gpu.ts';
import { drawWorldMapLabels } from './labels.ts';
import { listenToMapPointer } from './pointer.ts';
import { listenToZoomGestures } from './zoom-gestures.ts';

/** One country on the map. */
type WorldMapItem = {
  /** Its ISO 3166-1 alpha-2 code. */
  id: string;
  label: string;
  value: number;
};

/** Something happening now in a country, such as a visitor who just arrived. */
export type WorldMapPulse = {
  /** A stable key, which also places the pulse near the country's middle. */
  id: string;
  /** Its ISO 3166-1 alpha-2 code. */
  country: string;
};

export type WorldMapProjection = 'flat' | 'globe';

export type WorldMapScene = {
  projection: WorldMapProjection;
  /**
   * Shown as bubbles, and labeled while they fit, the first ones in priority.
   * Zooming in names more.
   */
  items: readonly WorldMapItem[];
  /** The value of a full bubble, above 0. */
  maxValue: number;
  /** The others step back. */
  selectedIds: readonly string[];
  /** Lit together, such as the countries of a cluster under the pointer. */
  highlightedIds: readonly string[];
  /** The globe turns until it is in view, then waits there. */
  focusedId: string | null;
  /** The flat map shows the part of the world that has values, not all of it. */
  isFramed: boolean;
  pulses: readonly WorldMapPulse[];
  /** Shows where it is day and night at this time. */
  daylightAt: Date | null;
};

function isSameCountries(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((code, index) => code === b[index]);
}

/** Whether nothing on the map would change. */
function isSameScene(a: WorldMapScene, b: WorldMapScene): boolean {
  return (
    a.projection === b.projection &&
    a.items === b.items &&
    a.maxValue === b.maxValue &&
    isSameCountries(a.selectedIds, b.selectedIds) &&
    isSameCountries(a.highlightedIds, b.highlightedIds) &&
    a.focusedId === b.focusedId &&
    a.isFramed === b.isFramed &&
    a.pulses === b.pulses &&
    a.daylightAt?.getTime() === b.daylightAt?.getTime()
  );
}

export type WorldMapAppearance = {
  colors: {
    text: string;
    onValue: string;
    background: string;
  };
  palette: MapPalette;
  fontFamily: string;
  isDark: boolean;
};

export type WorldMapOptions = {
  appearance: WorldMapAppearance;
  playback: CanvasPlayback;
  /** Holds the map. */
  mapCanvas: HTMLCanvasElement;
  /** Holds the labels over it, and takes the pointer. */
  canvas: HTMLCanvasElement;
  formatValue: (value: number) => string;
  /** Whether pressing the country does something, which the cursor tells. */
  canSelect: (country: string) => boolean;
  /** The country under the pointer, or a cluster's countries, largest first. None is empty. */
  onHighlight: (countries: readonly string[]) => void;
  /** A press on a country, at a point of the viewport. */
  onSelect: (country: string, at: { x: number; y: number }) => void;
  /** Where to label the highlighted country, or `null` when it faces away. */
  onLabelMove: (position: Point | null) => void;
  onZoomLimitChange: (limit: 'min' | 'max' | null) => void;
  /** The map has drawn at once, as `immediate` playback does. */
  onDraw: () => void;
};

export type WorldMapRenderer = {
  setAppearance: (appearance: WorldMapAppearance) => void;
  update: (scene: WorldMapScene) => void;
  /** `fit` shows everything again. */
  zoom: (change: 'in' | 'out' | 'fit') => void;
  /** Ends a press without selecting, once something else took it over. */
  cancelPress: () => void;
  /** Whether the drawing matches the current canvas size. */
  isDrawn: () => boolean;
  destroy: () => void;
};

/** Of the shorter side of the canvas. */
const MAX_BUBBLE_SHARE = 0.075;
const MAX_BUBBLE_PX = 42;
const MIN_BUBBLE_PX = 3;
/** A cluster can hold more than the largest country, but not cover a continent. */
const MAX_CLUSTER_HEAT = 1.3;
/** The map leaves fast, and the globe settles in its place, or the reverse. */
const LEAVE_MS = 35;
const ENTER_MS = 75;
const ENTER_SCALE = 0.96;
/** On the whole map. Zooming in makes room for more. */
const NAMED_COUNTRIES = 8;
const PULSE_MS = 1_900;
const PULSE_RADIUS_PX = 2.5;
const PULSE_SPREAD_PX = 22;
/** Off screen this long, the map frees its GPU. Quick scrolls past keep it. */
const RELEASE_GPU_AFTER_MS = 3_000;
const NO_COUNTRIES: readonly string[] = [];

/** Follows the globe instead of cutting through it. */
function turnTowards(from: Vector, to: Vector, share: number): Vector {
  const x = mix(from.x, to.x, share);
  const y = mix(from.y, to.y, share);
  const z = mix(from.z, to.z, share);
  const length = Math.hypot(x, y, z) || 1;
  return { x: x / length, y: y / length, z: z / length };
}

function hashText(text: string): number {
  let hash = 0;
  for (const character of text) {
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  }
  return hash;
}

/**
 * The world on the GPU, flat or as a globe, with its labels on top. It keeps its
 * own motion, so a scene can change at any time, and rests when nothing moves.
 * `null` without WebGL 2.
 */
export function createWorldMapRenderer({
  mapCanvas,
  canvas,
  appearance,
  playback,
  formatValue,
  canSelect,
  onHighlight,
  onSelect,
  onLabelMove,
  onZoomLimitChange,
  onDraw,
}: WorldMapOptions): WorldMapRenderer | null {
  const mapGpu = createWorldMapGpu(mapCanvas, requestRender);
  if (!mapGpu) return null;
  // Narrowed for the functions below, which TypeScript checks on their own.
  const gpu = mapGpu;
  let { colors, palette, fontFamily, isDark } = appearance;
  /** Moves nothing on its own, and shows changes at once. */
  const isStill = playback !== 'animated';
  const isImmediate = playback === 'immediate';
  const context = canvas.getContext('2d');
  const { centers, outlined } = getCountries();
  /** Where each country's state sits in what the GPU reads. */
  const positionByCountry = new Map(
    outlined.map((code, index) => [code, index + 1])
  );
  const camera = createWorldMapCamera({ isStill });
  const gathering = createGathering({ getRadius, isStill, isImmediate });

  let scene: WorldMapScene | null = null;
  /** By country, read once for each list of items. */
  let values: ReadonlyMap<string, number> = new Map();
  let labels: ReadonlyMap<string, string> = new Map();
  /** The shape on screen, which the scene's replaces once it has left. */
  let shape: WorldMapProjection = 'flat';
  /** From 0 while the shapes swap to 1 once settled. */
  let presence = 1;
  let size = { width: 0, height: 0 };
  let frame: number | null = null;
  let lastTime = 0;
  let isOnScreen = false;
  /** What is drawn, on its way to what the scene asks for. */
  const heats = new Map<string, number>();
  let sun = getSunDirection(new Date());
  let daylight = 0;
  /** What the pointer is on, apart from what the scene lights for others. */
  let pointed = NO_COUNTRIES;
  /** What the pointer reaches: the clusters on screen, largest first. */
  let shownClusters: ShownCluster[] = [];
  const countryStates = new Uint8Array(COUNTRY_STATE_SIZE * 4);

  function moveCamera(change: () => void) {
    const previousLimit = camera.getZoomLimit();
    change();
    const limit = camera.getZoomLimit();
    // One finger scrolls the page past the whole map, and moves a zoomed one.
    canvas.style.touchAction = limit === 'min' ? '' : 'none';
    if (limit !== previousLimit) onZoomLimitChange(limit);
    requestRender();
  }

  function findClusterAt(point: Point): ShownCluster | undefined {
    // Small bubbles are drawn over large ones, so they are reached first.
    return shownClusters.findLast(
      ({ x, y, radius }) =>
        Math.hypot(x - point.x, y - point.y) <= Math.max(radius, 7)
    );
  }

  function findCountriesAt(point: Point): readonly string[] {
    const cluster = findClusterAt(point);
    if (cluster) return getClusterCountries(cluster);
    const coordinates = camera.getCoordinatesAt(point);
    const country = coordinates && getCountryAt(coordinates);
    return country && values.has(country) ? [country] : NO_COUNTRIES;
  }

  /** A globe opens facing the country with the most to show. */
  function faceTopCountry({ focusedId, items }: WorldMapScene) {
    const center = centers.get(focusedId ?? items[0]?.id ?? '');
    if (center) camera.face(center);
  }

  function showShape(next: WorldMapScene) {
    shape = next.projection;
    moveCamera(() => camera.show({ isGlobe: shape === 'globe' }));
    if (shape === 'globe') faceTopCountry(next);
  }

  /** Fades one shape out before the other comes in. Returns whether it is still at it. */
  function swapShapes(elapsed: number, next: WorldMapScene): boolean {
    if (next.projection !== shape) {
      presence = mix(presence, 0, ease(elapsed, LEAVE_MS));
      if (!isStill && presence > 0.05) return true;
      showShape(next);
      presence = 0;
    }
    presence =
      isStill || presence > 0.995
        ? 1
        : mix(presence, 1, ease(elapsed, ENTER_MS));
    return presence < 1;
  }

  /** Grows and shrinks what countries hold. Returns whether some still do. */
  function moveHeats(elapsed: number, maxValue: number): boolean {
    let isMoving = false;
    for (const code of new Set([...heats.keys(), ...values.keys()])) {
      const target = Math.sqrt((values.get(code) ?? 0) / maxValue);
      const heat = heats.get(code) ?? 0;
      const isThere = isStill || Math.abs(target - heat) < 0.002;
      const nextHeat = isThere ? target : mix(heat, target, ease(elapsed, 160));
      if (!isThere) isMoving = true;
      if (nextHeat === 0) heats.delete(code);
      else heats.set(code, nextHeat);
    }
    return isMoving;
  }

  /** Turns the sun around the world. Returns whether there is more to turn. */
  function moveDaylight(elapsed: number, daylightAt: Date | null): boolean {
    const target = daylightAt ? 1 : 0;
    daylight =
      isStill || Math.abs(target - daylight) < 0.005
        ? target
        : mix(daylight, target, ease(elapsed, 260));
    if (!daylightAt) return daylight !== target;
    const nextSun = getSunDirection(daylightAt);
    const distance = Math.hypot(
      nextSun.x - sun.x,
      nextSun.y - sun.y,
      nextSun.z - sun.z
    );
    if (isStill || distance < 0.002 || daylight < 0.05) {
      sun = nextSun;
      return daylight !== target;
    }
    sun = turnTowards(sun, nextSun, ease(elapsed, 140));
    return true;
  }

  function getRadius(heat: number): number {
    // The flat map is twice as wide as it is tall.
    const worldHeight = Math.min(
      shape === 'globe' ? size.width : size.width / 2,
      size.height
    );
    const maxRadius = clamp(
      worldHeight * MAX_BUBBLE_SHARE,
      INNER_VALUE_RADIUS_PX,
      MAX_BUBBLE_PX
    );
    return Math.max(
      MIN_BUBBLE_PX,
      Math.min(heat, MAX_CLUSTER_HEAT) * maxRadius
    );
  }

  /** Every country facing the viewer, on screen or not, so clusters don't change at the edges. */
  function placeBubbles(): ReadonlyMap<string, HeatedBubble> {
    const place = camera.createPlacer();
    const bubbles = new Map<string, HeatedBubble>();
    for (const [code, heat] of heats) {
      const center = centers.get(code);
      if (!center) continue;
      const spot = place(center);
      if (spot.depth <= 0) continue;
      bubbles.set(code, { ...spot, code, heat, radius: getRadius(heat) });
    }
    return bubbles;
  }

  function frameItems({ items, isFramed }: WorldMapScene) {
    if (!isFramed || shape === 'globe') return;
    const area = getMapArea(
      items.flatMap(({ id, value }) => (value > 0 ? [id] : []))
    );
    if (area) camera.frame(area);
  }

  /** Moves all of it on. Returns whether there is more to move. */
  function move(elapsed: number, current: WorldMapScene): boolean {
    const isSwapping = swapShapes(elapsed, current);
    frameItems(current);
    const moving = [
      isSwapping,
      moveHeats(elapsed, current.maxValue),
      moveDaylight(elapsed, current.daylightAt),
      camera.step(elapsed, {
        isHeld: pointer.isDown(),
        isWatched: pointer.isOver() || current.focusedId !== null,
      }),
      // Every country stands on its own at the closest zoom, as on maps that
      // cluster markers.
      gathering.step(elapsed, placeBubbles(), camera.getZoomLimit() !== 'max'),
      current.pulses.length > 0,
    ];
    return moving.includes(true);
  }

  function draw(time: number, current: WorldMapScene) {
    const { clusters, travelers } = gathering.getMarks();
    shownClusters = clusters.filter(
      ({ x, y, radius }) =>
        x > -radius &&
        x < size.width + radius &&
        y > -radius &&
        y < size.height + radius
    );
    updateCountryStates(current);
    for (const { style } of [mapCanvas, canvas]) {
      style.opacity = String(presence);
      style.scale = String(mix(ENTER_SCALE, 1, presence));
    }
    const view = camera.getView();
    gpu.draw({
      ...view,
      isDark,
      palette,
      sun,
      daylight,
      countryStates,
      lights: [
        ...[...shownClusters, ...travelers].map((mark): MapLight => ({
          kind: 'value',
          x: mark.x,
          y: mark.y,
          radius: mark.radius,
          clustered: mark.clustered,
          opacity:
            Math.min(mark.depth * 5, 1) *
            Math.max(
              ...getClusterCountries(mark).map(code =>
                getEmphasis(code, current)
              )
            ),
        })),
        ...getPulseLights(time, camera.createPlacer(), current),
      ],
    });
    if (!context) return;
    context.clearRect(0, 0, size.width, size.height);
    drawWorldMapLabels(context, {
      clusters: shownClusters,
      values,
      namedCountries: current.items
        .slice(0, Math.round(NAMED_COUNTRIES * view.zoom ** 2))
        .map(({ id }) => id),
      isDimmed: code => getEmphasis(code, current) < 1,
      mapSize: size,
      colors,
      fontFamily,
      labels,
      formatValue,
    });
  }

  function updateCountryStates({ selectedIds, highlightedIds }: WorldMapScene) {
    countryStates.fill(0);
    for (const [code, heat] of heats) {
      const position = positionByCountry.get(code);
      if (position === undefined) continue;
      const isLit = highlightedIds.includes(code) || selectedIds.includes(code);
      const isDimmed = selectedIds.length > 0 && !isLit;
      countryStates.set(
        [Math.min(heat, 1) * 255, isDimmed ? 70 : 255, isLit ? 255 : 0, 255],
        position * 4
      );
    }
  }

  /** The others step back once a country is selected. */
  function getEmphasis(
    code: string,
    { selectedIds, highlightedIds }: WorldMapScene
  ): number {
    return selectedIds.length === 0 ||
      selectedIds.includes(code) ||
      highlightedIds.includes(code)
      ? 1
      : 0.4;
  }

  function getPulseLights(
    time: number,
    place: (coordinates: Coordinates) => Place,
    { pulses }: WorldMapScene
  ): MapLight[] {
    return pulses.flatMap(({ id, country }) => {
      const center = centers.get(toCountryCode(country));
      if (!center) return [];
      const { x, y, depth } = place(center);
      if (depth <= 0) return [];
      // Only the country is known, so pulses gather around its middle.
      const hash = hashText(id);
      const angle = (hash % 360) * (Math.PI / 180);
      const distance = (hash >>> 9) % PULSE_SPREAD_PX;
      return [
        {
          kind: 'visitor',
          x: x + Math.cos(angle) * distance,
          y: y + Math.sin(angle) * distance,
          radius: PULSE_RADIUS_PX,
          opacity: 1,
          progress: isStill ? 0.4 : ((time + hash) % PULSE_MS) / PULSE_MS,
        },
      ];
    });
  }

  /** A country without a bubble, such as one at zero, is labeled at its middle. */
  function moveLabel({ highlightedIds: [highlightedId] }: WorldMapScene) {
    if (highlightedId === undefined) return;
    const cluster = shownClusters.find(
      ({ code, others }) =>
        code === highlightedId || others.includes(highlightedId)
    );
    if (cluster) {
      onLabelMove({ x: cluster.x, y: cluster.y - cluster.radius });
      return;
    }
    const center = centers.get(highlightedId);
    const spot = center && camera.createPlacer()(center);
    const isInView =
      spot &&
      spot.depth > 0 &&
      spot.x >= 0 &&
      spot.x <= size.width &&
      spot.y >= 0 &&
      spot.y <= size.height;
    onLabelMove(isInView ? { x: spot.x, y: spot.y } : null);
  }

  function render(time: number) {
    frame = null;
    if (!scene) return;
    // Coming back to the tab must not make the map jump.
    const elapsed = Math.min(time - lastTime, 50);
    lastTime = time;
    const isMoving = move(elapsed, scene);
    draw(time, scene);
    moveLabel(scene);
    if (isOnScreen && isMoving) frame ??= requestAnimationFrame(render);
  }

  function requestRender() {
    if (isImmediate) {
      if (!scene || !size.width || !size.height || gpu.isLost()) return;
      render(0);
      onDraw();
    } else if (frame === null && isOnScreen)
      frame = requestAnimationFrame(render);
  }

  function point(countries: readonly string[]) {
    pointed = countries;
    onHighlight(countries);
  }

  function getPosition(event: { clientX: number; clientY: number }): Point {
    const bounds = canvas.getBoundingClientRect();
    // The canvas can be shown at another scale than its layout size.
    return {
      x: ((event.clientX - bounds.left) / bounds.width) * size.width,
      y: ((event.clientY - bounds.top) / bounds.height) * size.height,
    };
  }

  const gestures = listenToZoomGestures(canvas, {
    onZoom: (factor, at) =>
      moveCamera(() =>
        camera.zoomTo(camera.getTargetZoom() * factor, getPosition(at))
      ),
    onPinch: (factor, from, to) =>
      moveCamera(() =>
        camera.pinch(factor, getPosition(from), getPosition(to))
      ),
  });
  const pointer = listenToMapPointer(canvas, {
    getPosition,
    isPinching: gestures.isPinching,
    onPress(at, isTouch) {
      // Pressing catches a world that still glides.
      camera.catch();
      // Fingers can't hover, so a press names the country and readies its menu.
      if (isTouch) point(findCountriesAt(at));
    },
    onHover(at) {
      const countries = findCountriesAt(at);
      canvas.style.cursor =
        // Pressing a cluster opens it.
        countries.length > 1 || countries.some(canSelect)
          ? 'var(--atbl-cursor-action)'
          : camera.canDrag()
            ? 'grab'
            : 'default';
      if (!isSameCountries(countries, pointed)) point(countries);
    },
    onDragStart: () => point(NO_COUNTRIES),
    onDrag(from, to, elapsed) {
      if (!camera.canDrag()) return;
      canvas.style.cursor = 'grabbing';
      camera.drag(from, to, elapsed);
      requestRender();
    },
    onDragEnd(hasPaused) {
      if (hasPaused) camera.stop();
      canvas.style.cursor = '';
      requestRender();
    },
    onClick(at, { clientX, clientY }) {
      const cluster = findClusterAt(at);
      if (cluster && cluster.others.length > 0) {
        // What is under the pointer changes as the cluster opens.
        point(NO_COUNTRIES);
        const members = getClusterCountries(cluster).flatMap(
          code => gathering.getBubble(code) ?? []
        );
        moveCamera(() =>
          camera.zoomInto(
            getOpeningGrowth(members, size),
            cluster,
            centers.get(cluster.code)
          )
        );
        return;
      }
      const [country] = findCountriesAt(at);
      if (country) onSelect(country, { x: clientX, y: clientY });
    },
    onLeave() {
      point(NO_COUNTRIES);
      requestRender();
    },
  });

  function resize() {
    const pixelRatio = Math.min(window.devicePixelRatio, 2);
    size = { width: canvas.clientWidth, height: canvas.clientHeight };
    camera.resize(size);
    canvas.width = Math.round(size.width * pixelRatio);
    canvas.height = Math.round(size.height * pixelRatio);
    gpu.resize(canvas.width, canvas.height);
    context?.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    requestRender();
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  let releaseTimer: ReturnType<typeof setTimeout> | undefined;
  // A full-page drawing includes maps outside the viewport.
  const intersectionObserver = isImmediate
    ? null
    : new IntersectionObserver(([entry]) => {
        isOnScreen = entry?.isIntersecting ?? false;
        clearTimeout(releaseTimer);
        if (isOnScreen) gpu.reclaim();
        else
          releaseTimer = setTimeout(() => gpu.release(), RELEASE_GPU_AFTER_MS);
        requestRender();
      });
  intersectionObserver?.observe(canvas);

  return {
    setAppearance(nextAppearance) {
      ({ colors, palette, fontFamily, isDark } = nextAppearance);
      requestRender();
    },
    update(nextScene) {
      const previousScene = scene;
      // Callers may pass a new scene on every render.
      if (previousScene && isSameScene(previousScene, nextScene)) return;
      scene = nextScene;
      const { items, focusedId } = nextScene;
      if (items !== previousScene?.items) {
        values = new Map(items.map(({ id, value }) => [id, value]));
        labels = new Map(items.map(({ id, label }) => [id, label]));
      }

      const isFirstTraffic =
        previousScene?.items.length === 0 && items.length > 0;
      if (!previousScene) {
        showShape(nextScene);
      } else if (isFirstTraffic && shape === 'globe' && camera.isUntouched()) {
        faceTopCountry(nextScene);
      } else if (focusedId !== previousScene.focusedId) {
        camera.stop();
        const center = focusedId !== null && centers.get(focusedId);
        if (center) camera.bringIntoView(center);
      }
      requestRender();
    },
    zoom: change => moveCamera(() => camera.zoomBy(change)),
    cancelPress: () => pointer.cancel(),
    isDrawn() {
      return (
        scene !== null &&
        !gpu.isLost() &&
        size.width > 0 &&
        size.height > 0 &&
        size.width === canvas.clientWidth &&
        size.height === canvas.clientHeight
      );
    },
    destroy() {
      gestures.stop();
      pointer.stop();
      if (frame !== null) cancelAnimationFrame(frame);
      clearTimeout(releaseTimer);
      gpu.destroy();
      resizeObserver.disconnect();
      intersectionObserver?.disconnect();
    },
  };
}
