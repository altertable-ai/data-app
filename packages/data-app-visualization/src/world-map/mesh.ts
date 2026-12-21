import { invariant } from '../invariant.ts';
import {
  type Point,
  getCountryRings,
  getRingPoint,
  isInsideRing,
} from './geography.ts';

/** Longer sides would cut corners once the sheet bends around the globe. */
const MAX_SIDE_DEGREES = 3;
/** The GPU reads a country's position from one byte, where 0 is the sea. */
const MAX_COUNTRIES = 255;

type Triangle = [Point, Point, Point];

/** Every country as triangles, by longitude and latitude in degrees. */
type CountryMesh = {
  points: Float32Array<ArrayBuffer>;
  /** For each point, its country's position among the outlined ones, from 1. */
  countries: Uint8Array<ArrayBuffer>;
  indices: Uint32Array<ArrayBuffer>;
};

/** Twice the area of a triangle, above 0 when it turns counterclockwise. */
function getTurn(a: Point, b: Point, c: Point): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function getSignedArea(ring: Point[]): number {
  return ring.reduce((area, point, index) => {
    const next = getRingPoint(ring, index + 1);
    return area + point.x * next.y - next.x * point.y;
  }, 0);
}

/** Cuts to a hole and back, which leaves a single outline around both. */
function joinHole(outline: Point[], hole: Point[]): Point[] {
  const from = hole.reduce((best, point) => (point.x > best.x ? point : best));
  const start = hole.indexOf(from);
  function isClear(to: Point) {
    return outline.every((a, index) => {
      const b = getRingPoint(outline, index + 1);
      return (
        a === to ||
        b === to ||
        getTurn(from, to, a) > 0 === getTurn(from, to, b) > 0 ||
        getTurn(a, b, from) > 0 === getTurn(a, b, to) > 0
      );
    });
  }
  function getDistance({ x, y }: Point) {
    return Math.hypot(x - from.x, y - from.y);
  }
  const bridge = outline
    .filter(isClear)
    .reduce((best, point) =>
      getDistance(point) < getDistance(best) ? point : best
    );
  const at = outline.indexOf(bridge);
  return [
    ...outline.slice(0, at + 1),
    ...hole.slice(start),
    ...hole.slice(0, start + 1),
    ...outline.slice(at),
  ];
}

/** Clips ears off a counterclockwise outline until nothing is left. */
function triangulate(outline: Point[]): Triangle[] {
  const triangles: Triangle[] = [];
  const left = [...outline];
  let index = 0;
  let attempts = 0;

  while (left.length > 2) {
    const size = left.length;
    const a = getRingPoint(left, index - 1);
    const b = getRingPoint(left, index);
    const c = getRingPoint(left, index + 1);
    const isEar =
      getTurn(a, b, c) > 0 &&
      !left.some(
        point =>
          getTurn(a, b, point) >= 0 &&
          getTurn(b, c, point) >= 0 &&
          getTurn(c, a, point) >= 0 &&
          !isSame(point, a) &&
          !isSame(point, b) &&
          !isSame(point, c)
      );
    const isFlat = getTurn(a, b, c) === 0;
    // An outline that touches itself can run out of clean ears.
    const isStuck = attempts > size;
    if (isEar || isFlat || isStuck) {
      if (!isFlat) triangles.push([a, b, c]);
      left.splice(index % size, 1);
      attempts = 0;
      // Moving on avoids fans of slivers around one point.
      index = (index + 1) % Math.max(left.length, 1);
    } else {
      attempts++;
      index = (index + 1) % size;
    }
  }
  return triangles;
}

function isSame(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y;
}

/**
 * Halves the longest side until all are short. Triangles on both sides of it
 * split it at the same place, so no gap opens between them.
 */
function addSplit(triangles: Triangle[], [a, b, c]: Triangle) {
  function getLength(from: Point, to: Point) {
    return Math.hypot(to.x - from.x, to.y - from.y);
  }
  const [ab, bc, ca] = [getLength(a, b), getLength(b, c), getLength(c, a)];
  const longest = Math.max(ab, bc, ca);
  if (longest <= MAX_SIDE_DEGREES) {
    triangles.push([a, b, c]);
    return;
  }
  const [from, to, tip] =
    longest === ab ? [a, b, c] : longest === bc ? [b, c, a] : [c, a, b];
  const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  addSplit(triangles, [from, middle, tip]);
  addSplit(triangles, [middle, to, tip]);
}

function getCountryTriangles(rings: Point[][]): Triangle[] {
  // Parts that touch share a few points, so most of them have to be inside.
  function isHoleOf(hole: Point[], ring: Point[]) {
    return (
      hole !== ring &&
      hole.filter(point => isInsideRing(point, ring)).length > hole.length / 2
    );
  }
  const holes = rings.filter(hole => rings.some(ring => isHoleOf(hole, ring)));
  const triangles: Triangle[] = [];

  for (const ring of rings) {
    if (holes.includes(ring)) continue;
    const outline = getSignedArea(ring) > 0 ? ring : ring.toReversed();
    const joined = holes
      .filter(hole => isHoleOf(hole, ring))
      .map(hole => (getSignedArea(hole) < 0 ? hole : hole.toReversed()))
      .reduce(joinHole, outline);
    for (const triangle of triangulate(joined)) addSplit(triangles, triangle);
  }
  return triangles;
}

export function createCountryMesh(): CountryMesh {
  const countryRings = getCountryRings();
  invariant(
    countryRings.length <= MAX_COUNTRIES,
    `The world map draws at most ${MAX_COUNTRIES} outlined countries.`
  );
  const points: number[] = [];
  const countries: number[] = [];
  const indices: number[] = [];

  countryRings.forEach((rings, position) => {
    const indexByPoint = new Map<string, number>();
    for (const { x, y } of getCountryTriangles(rings).flat()) {
      const key = `${x},${y}`;
      let index = indexByPoint.get(key);
      if (index === undefined) {
        index = countries.length;
        indexByPoint.set(key, index);
        points.push(x, y);
        countries.push(position + 1);
      }
      indices.push(index);
    }
  });

  return {
    points: new Float32Array(points),
    countries: new Uint8Array(countries),
    indices: new Uint32Array(indices),
  };
}
