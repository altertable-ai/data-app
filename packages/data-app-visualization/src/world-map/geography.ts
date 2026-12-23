import { invariant } from '../invariant.ts';
import countryShapes from './countries.json';

export type Point = { x: number; y: number };

/** `depth` goes from 1 when it faces the viewer to -1 behind the globe. */
export type Place = Point & { depth: number };

/** A country's value on the map. */
export type Bubble = Place & { code: string; radius: number };

/** A bubble this large holds its own value. */
export const INNER_VALUE_RADIUS_PX = 17;

/** In radians. */
export type Coordinates = { longitude: number; latitude: number };

/** A point on a globe of radius 1. North is up, and 0° N 0° E faces you. */
export type Vector = { x: number; y: number; z: number };

/**
 * Country outlines from Natural Earth's 1:110m map (public domain), with the
 * middle of each country's largest part. Countries too small to outline only
 * have a center. Rings hold steps of a tenth of a degree, in the format of
 * https://developers.google.com/maps/documentation/utilities/polylinealgorithm
 */
type CountryShape = { center: number[]; rings?: string[] };

const RADIANS = Math.PI / 180;
const RING_UNITS_PER_DEGREE = 10;

function getCoordinates([longitude = 0, latitude = 0]: number[]): Coordinates {
  return { longitude: longitude * RADIANS, latitude: latitude * RADIANS };
}

type Countries = {
  centers: ReadonlyMap<string, Coordinates>;
  /** Countries with an outline. The map counts them from 1. */
  outlined: readonly string[];
  /** The encoded outlines, in the order of `outlined`. */
  encodedRings: readonly (readonly string[])[];
};

let countries: Countries | undefined;

/** Read on first use, so apps without a map do no work for it. */
export function getCountries(): Countries {
  if (countries) return countries;
  const centers = new Map<string, Coordinates>();
  const outlined: string[] = [];
  const encodedRings: (readonly string[])[] = [];
  const shapes: [code: string, shape: CountryShape][] =
    Object.entries(countryShapes);
  for (const [code, { center, rings }] of shapes) {
    centers.set(code, getCoordinates(center));
    if (!rings) continue;
    outlined.push(code);
    encodedRings.push(rings);
  }
  countries = { centers, outlined, encodedRings };
  return countries;
}

/** Codes that other standards use, such as Eurostat's, and people often type. */
const codeAliases: ReadonlyMap<string, string> = new Map([
  ['UK', 'GB'],
  ['EL', 'GR'],
]);

/** A country's ISO 3166-1 alpha-2 code, however it was written. */
export function toCountryCode(text: string): string {
  const code = text.trim().toUpperCase();
  return codeAliases.get(code) ?? code;
}

const TOP_LATITUDE = 84 * RADIANS;
/** Only Antarctica is further south. */
export const BOTTOM_LATITUDE = -56 * RADIANS;

/** Natural Earth's projection: https://www.shadedrelief.com/NE_proj/ */
function projectLatitude(latitude: number): number {
  const p2 = latitude ** 2;
  const p4 = p2 ** 2;
  return (
    latitude *
    (1.007226 +
      p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4)))
  );
}

/** How wide the map is at a latitude, for each radian of longitude. */
function getLongitudeScale(latitude: number): number {
  const p2 = latitude ** 2;
  const p4 = p2 ** 2;
  return (
    0.8707 -
    0.131979 * p2 +
    p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4))
  );
}

const MAP_TOP = projectLatitude(TOP_LATITUDE);

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export const WORLD_MAP_SIZE = {
  /** The projected latitude of its top edge. */
  top: MAP_TOP,
  width: 2 * Math.PI * getLongitudeScale(0),
  height: MAP_TOP - projectLatitude(BOTTOM_LATITUDE),
};

/** The place on the flat map, from its top left corner. Antarctica, which the
 * map leaves out, is at its bottom edge. */
export function projectToMap({ longitude, latitude }: Coordinates): {
  x: number;
  y: number;
} {
  return {
    x: WORLD_MAP_SIZE.width / 2 + longitude * getLongitudeScale(latitude),
    y: MAP_TOP - projectLatitude(Math.max(latitude, BOTTOM_LATITUDE)),
  };
}

export function unprojectFromMap({
  x,
  y,
}: {
  x: number;
  y: number;
}): Coordinates | null {
  if (y < 0 || y > WORLD_MAP_SIZE.height) return null;
  // The projection has no exact inverse, but it always grows with latitude.
  let low = BOTTOM_LATITUDE;
  let high = TOP_LATITUDE;
  for (let step = 0; step < 24; step++) {
    const middle = (low + high) / 2;
    if (projectLatitude(middle) < MAP_TOP - y) low = middle;
    else high = middle;
  }
  const latitude = (low + high) / 2;
  const longitude =
    (x - WORLD_MAP_SIZE.width / 2) / getLongitudeScale(latitude);
  return Math.abs(longitude) > Math.PI ? null : { longitude, latitude };
}

export function projectToGlobe({ longitude, latitude }: Coordinates): Vector {
  return {
    x: Math.cos(latitude) * Math.sin(longitude),
    y: Math.sin(latitude),
    z: Math.cos(latitude) * Math.cos(longitude),
  };
}

export function unprojectFromGlobe({ x, y, z }: Vector): Coordinates {
  return { longitude: Math.atan2(x, z), latitude: Math.asin(y) };
}

const DAY_MS = 86_400_000;
const JUNE_SOLSTICE_MS = Date.UTC(2000, 5, 21);
const YEAR_MS = 365.2425 * DAY_MS;

/** Where the sun is overhead, to about a degree north or south and four east or west. */
export function getSunDirection(date: Date): Vector {
  const yearAngle =
    ((date.getTime() - JUNE_SOLSTICE_MS) / YEAR_MS) * 2 * Math.PI;
  const dayShare = (date.getTime() % DAY_MS) / DAY_MS;
  return projectToGlobe({
    latitude: 23.44 * RADIANS * Math.cos(yearAngle),
    longitude: (0.5 - dayShare) * 2 * Math.PI,
  });
}

/** Ends in steps of a tenth of a degree. */
function decodeRing(encoded: string): Point[] {
  const steps: number[] = [];
  let value = 0;
  let shift = 0;
  for (const character of encoded) {
    const chunk = character.charCodeAt(0) - 63;
    value |= (chunk & 31) << shift;
    shift += 5;
    if (chunk >= 32) continue;
    steps.push(value & 1 ? ~(value >> 1) : value >> 1);
    value = 0;
    shift = 0;
  }

  const ring: Point[] = [];
  let x = 0;
  let y = 0;
  for (let index = 0; index + 1 < steps.length; index += 2) {
    x += steps[index] ?? 0;
    y += steps[index + 1] ?? 0;
    const previous = ring.at(-1);
    if (previous?.x !== x || previous.y !== y) ring.push({ x, y });
  }
  const [first, last] = [ring[0], ring.at(-1)];
  // Some rings repeat their start, which the others leave out.
  if (first?.x === last?.x && first?.y === last?.y) ring.pop();
  return ring;
}

/** A point of a closed ring, where counting past either end goes around. */
export function getRingPoint(ring: readonly Point[], index: number): Point {
  const point = ring.at(index % ring.length);
  invariant(point, 'A ring of the world map has no points.');
  return point;
}

function getPointKey({ x, y }: Point): string {
  return `${x},${y}`;
}

/**
 * Cuts the corners off outlines. Neighbors share their border's points, so both
 * sides change alike, except where more than two borders meet: those points
 * stay, or a gap would open between the countries.
 */
function smoothRings(countries: Point[][][]): Point[][][] {
  const neighborsByPoint = new Map<string, Set<string>>();
  for (const ring of countries.flat()) {
    ring.forEach((point, index) => {
      const key = getPointKey(point);
      const neighbors = neighborsByPoint.get(key) ?? new Set();
      neighbors.add(getPointKey(getRingPoint(ring, index - 1)));
      neighbors.add(getPointKey(getRingPoint(ring, index + 1)));
      neighborsByPoint.set(key, neighbors);
    });
  }
  function isFixed(point: Point) {
    const neighbors = neighborsByPoint.get(getPointKey(point));
    return (neighbors?.size ?? 0) > 2 || Math.abs(point.x) === 180;
  }

  return countries.map(rings =>
    rings.map(ring =>
      ring.flatMap((point, index) => {
        if (isFixed(point)) return [point];
        return [
          getRingPoint(ring, index - 1),
          getRingPoint(ring, index + 1),
        ].map(({ x, y }) => ({
          x: (point.x * 3 + x) / 4,
          y: (point.y * 3 + y) / 4,
        }));
      })
    )
  );
}

let countryRings: Point[][][] | undefined;

/**
 * The outlines of each outlined country, by longitude and latitude in
 * degrees. A ring within another is a hole.
 */
export function getCountryRings(): Point[][][] {
  if (countryRings) return countryRings;
  // The outlines are coarse; cutting their corners once turns them into curves.
  countryRings = smoothRings(
    getCountries().encodedRings.map(rings =>
      rings.map(ring =>
        decodeRing(ring).map(({ x, y }) => ({
          x: x / RING_UNITS_PER_DEGREE,
          y: y / RING_UNITS_PER_DEGREE,
        }))
      )
    )
  );
  return countryRings;
}

/** Whether a point is within a ring, by how often a line from it leaves. */
export function isInsideRing(point: Point, ring: readonly Point[]): boolean {
  let isInside = false;
  let a = getRingPoint(ring, -1);
  for (const b of ring) {
    if (
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x
    ) {
      isInside = !isInside;
    }
    a = b;
  }
  return isInside;
}

type BoundedRing = {
  ring: Point[];
  left: number;
  right: number;
  bottom: number;
  top: number;
};

let boundedRings: BoundedRing[][] | undefined;

function getBoundedRings(): BoundedRing[][] {
  boundedRings ??= getCountryRings().map(rings =>
    rings.map(ring => {
      const [xs, ys] = [ring.map(({ x }) => x), ring.map(({ y }) => y)];
      return {
        ring,
        left: Math.min(...xs),
        right: Math.max(...xs),
        bottom: Math.min(...ys),
        top: Math.max(...ys),
      };
    })
  );
  return boundedRings;
}

/** A part of the flat map, in the units of its projection. */
export type MapArea = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

/** The part of the flat map that holds the largest part of each country. */
export function getMapArea(codes: readonly string[]): MapArea | null {
  const { centers, outlined } = getCountries();
  const points = codes.flatMap(code => {
    const center = centers.get(code);
    if (!center) return [];
    const middle = {
      x: center.longitude / RADIANS,
      y: center.latitude / RADIANS,
    };
    const mainland = getBoundedRings()[outlined.indexOf(code)]?.find(
      ({ ring }) => isInsideRing(middle, ring)
    );
    if (!mainland) return [projectToMap(center)];
    const { left, right, bottom, top } = mainland;
    return [left, right].flatMap(x =>
      [bottom, top].map(y => projectToMap(getCoordinates([x, y])))
    );
  });
  if (points.length === 0) return null;
  const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)];
  return {
    left: Math.min(...xs),
    right: Math.max(...xs),
    top: Math.min(...ys),
    bottom: Math.max(...ys),
  };
}

export function getCountryAt({
  longitude,
  latitude,
}: Coordinates): string | null {
  const point = { x: longitude / RADIANS, y: latitude / RADIANS };
  const position = getBoundedRings().findIndex(
    rings =>
      // A hole counts twice, which takes its inside out again.
      rings.filter(
        ({ ring, left, right, bottom, top }) =>
          point.x >= left &&
          point.x <= right &&
          point.y >= bottom &&
          point.y <= top &&
          isInsideRing(point, ring)
      ).length %
        2 ===
      1
  );
  return getCountries().outlined[position] ?? null;
}
