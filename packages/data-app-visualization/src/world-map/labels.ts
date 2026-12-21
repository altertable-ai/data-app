import type { MapCluster } from './clusters.ts';
import { type Bubble, INNER_VALUE_RADIUS_PX } from './geography.ts';

type Box = { left: number; right: number; top: number; bottom: number };

const LABEL_FONT_PX = 12;
const INNER_VALUE_FONT_PX = 14;
const LABEL_GAP_PX = 5;
/** Between a value and the rim of the bubble that holds it. */
const VALUE_PADDING_PX = 4;

type MapLabels = {
  /** Every cluster on the map, which labels stay clear of. */
  clusters: readonly MapCluster[];
  values: ReadonlyMap<string, number>;
  /**
   * Labeled while they fit, the first ones in priority. A cluster is labeled
   * when any of its countries is.
   */
  namedCountries: readonly string[];
  /** Whether a country steps back behind the selected one. */
  isDimmed: (country: string) => boolean;
  mapWidth: number;
  colors: { text: string; onValue: string; background: string };
  fontFamily: string;
  /** Names by country. */
  labels: ReadonlyMap<string, string>;
  formatValue: (value: number) => string;
};

/** Labels that only just clear each other read as one, so they keep a gap. */
function isOverlapping(a: Box, b: Box): boolean {
  return (
    a.left < b.right + LABEL_GAP_PX &&
    a.right > b.left - LABEL_GAP_PX &&
    a.top < b.bottom &&
    a.bottom > b.top
  );
}

function isTouchingBubble(box: Box, { x, y, radius }: Bubble): boolean {
  const nearestX = Math.min(Math.max(x, box.left), box.right);
  const nearestY = Math.min(Math.max(y, box.top), box.bottom);
  return Math.hypot(x - nearestX, y - nearestY) < radius;
}

/**
 * Names countries next to their bubble, wherever there is room. A country
 * without room for its name shows no number either, so crowded places stay
 * calm. A cluster shows its total, named after its largest country and how
 * many more it holds.
 */
export function drawWorldMapLabels(
  context: CanvasRenderingContext2D,
  {
    clusters,
    values,
    namedCountries,
    isDimmed,
    mapWidth,
    colors,
    fontFamily,
    labels,
    formatValue,
  }: MapLabels
) {
  const drawn: Box[] = [];
  const clusterByCode = new Map(
    clusters.flatMap(cluster =>
      [cluster.code, ...cluster.others].map(code => [code, cluster] as const)
    )
  );
  const namedClusters = [
    ...new Set(namedCountries.flatMap(code => clusterByCode.get(code) ?? [])),
  ];
  context.textBaseline = 'middle';
  context.lineJoin = 'round';
  context.lineWidth = 4;
  context.strokeStyle = colors.background;

  for (const cluster of namedClusters) {
    const { code, others, x, y, depth, radius } = cluster;
    if (depth < 0.3) continue;
    const countries = [code, ...others];
    // The others step back, but their numbers stay easy to read.
    const isFaded = countries.every(isDimmed);
    const opacity = Math.min((depth - 0.3) * 4, 1) * (isFaded ? 0.75 : 1);
    const value = formatValue(
      countries.reduce(
        (total, country) => total + (values.get(country) ?? 0),
        0
      )
    );
    context.font = `700 ${INNER_VALUE_FONT_PX}px ${fontFamily}`;
    const innerHalfWidth = context.measureText(value).width / 2;
    const innerBox = {
      left: x - innerHalfWidth,
      right: x + innerHalfWidth,
      top: y - INNER_VALUE_FONT_PX * 0.7,
      bottom: y + INNER_VALUE_FONT_PX * 0.7,
    };
    // A number over a neighbor's bubble reads as part of it.
    const isValueInside =
      radius >= INNER_VALUE_RADIUS_PX &&
      radius >= innerHalfWidth + VALUE_PADDING_PX &&
      !drawn.some(other => isOverlapping(innerBox, other)) &&
      !clusters.some(
        other => other.code !== code && isTouchingBubble(innerBox, other)
      );

    const countryName = labels.get(code) ?? code;
    const name =
      others.length > 0 ? `${countryName} +${others.length}` : countryName;
    context.font = `600 ${LABEL_FONT_PX}px ${fontFamily}`;
    const nameWidth = context.measureText(name).width;
    const valueWidth = isValueInside
      ? 0
      : LABEL_GAP_PX + context.measureText(value).width;
    const width = nameWidth + valueWidth;
    const sides = [
      { left: x + radius + LABEL_GAP_PX, y },
      { left: x - radius - LABEL_GAP_PX - width, y },
      { left: x - width / 2, y: y - radius - LABEL_FONT_PX },
      { left: x - width / 2, y: y + radius + LABEL_FONT_PX },
    ];
    const box = sides
      .map(side => ({
        left: side.left,
        right: side.left + width,
        top: side.y - LABEL_FONT_PX * 0.7,
        bottom: side.y + LABEL_FONT_PX * 0.7,
      }))
      .find(
        side =>
          side.left > 0 &&
          side.right < mapWidth &&
          !drawn.some(other => isOverlapping(side, other)) &&
          !namedClusters.some(
            other =>
              other.code !== code &&
              isOverlapping(side, {
                left: other.x - other.radius,
                right: other.x + other.radius,
                top: other.y - other.radius,
                bottom: other.y + other.radius,
              })
          )
      );
    if (!box) continue;
    drawn.push(box);
    context.globalAlpha = opacity;
    if (isValueInside) {
      drawn.push(innerBox);
      context.font = `700 ${INNER_VALUE_FONT_PX}px ${fontFamily}`;
      context.textAlign = 'center';
      // A faded bubble is too close to the map to set its number apart.
      context.fillStyle = isFaded ? colors.text : colors.onValue;
      if (isFaded) context.strokeText(value, x, y);
      context.fillText(value, x, y);
      context.textAlign = 'left';
      context.font = `600 ${LABEL_FONT_PX}px ${fontFamily}`;
    }
    const textY = (box.top + box.bottom) / 2;
    context.strokeText(name, box.left, textY);
    context.fillStyle = colors.text;
    context.fillText(name, box.left, textY);
    if (!isValueInside) {
      const valueLeft = box.left + nameWidth + LABEL_GAP_PX;
      context.strokeText(value, valueLeft, textY);
      context.fillText(value, valueLeft, textY);
    }
  }
  context.globalAlpha = 1;
}
