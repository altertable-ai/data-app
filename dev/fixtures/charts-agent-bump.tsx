import {
  ChartAxis,
  ChartFrame,
  ChartLegend,
  DataWidget,
  PlotLabel,
  linePath,
  scaleBand,
} from '@altertable/data-app-react/ui';
import { formatMetric } from '@altertable/data-app/format';

import { useLoading } from '@/dev/fixtures/chart-variants.tsx';

interface ProductLine {
  name: string;
  color: string;
  /** Weekly sales in thousands of dollars, weeks 1 to 10. */
  thousands: readonly number[];
}

/** One product's standing in one week: the chart's inspectable mark. */
interface WeekRank {
  product: ProductLine;
  /** Zero-based, in the products' week-1 order, so Up and Down move between lines. */
  productIndex: number;
  week: number;
  rank: number;
  sales: number;
}

const WEEKS = 10;

/** Listed in week-1 rank order. */
const weeklySales: [name: string, thousands: number[]][] = [
  ['Footwear', [142, 138, 131, 126, 120, 118, 112, 109, 104, 101]],
  ['Apparel', [128, 133, 139, 141, 146, 150, 149, 155, 158, 162]],
  ['Outdoor', [115, 112, 125, 132, 128, 135, 142, 138, 147, 152]],
  ['Kitchen', [104, 108, 101, 98, 106, 97, 95, 99, 93, 90]],
  ['Audio', [96, 101, 110, 118, 124, 121, 130, 136, 129, 140]],
  ['Garden', [88, 92, 97, 105, 112, 124, 119, 128, 134, 126]],
];

const products: ProductLine[] = weeklySales.map(([name, thousands], index) => ({
  name,
  color: `var(--atbl-chart-${index + 1})`,
  thousands,
}));

const unranked = products.flatMap((product, productIndex) =>
  product.thousands.map((value, weekIndex) => ({
    product,
    productIndex,
    week: weekIndex + 1,
    sales: value * 1000,
  }))
);

const ranks: WeekRank[] = unranked.map(row => ({
  ...row,
  rank:
    1 +
    unranked.filter(other => other.week === row.week && other.sales > row.sales)
      .length,
}));

const rankKeys = products.map((_, index) => String(index + 1));
const weekKeys = Array.from({ length: WEEKS }, (_, index) => String(index + 1));

const AXIS_HEIGHT = 28;
const RANK_HEIGHT = 40;
const LABEL_GAP = 10;
const DOT_RADIUS = 4.5;

function usd(value: number) {
  return formatMetric(value, {
    kind: 'currency',
    currency: 'USD',
    compact: true,
  });
}

const productLegend = (
  <ChartLegend>
    {products.map(product => (
      <ChartLegend.Item key={product.name} group={product.name}>
        <ChartLegend.Marker kind="line" color={product.color} />
        <ChartLegend.Label>{product.name}</ChartLegend.Label>
      </ChartLegend.Item>
    ))}
  </ChartLegend>
);

export function AgentBump() {
  return (
    <DataWidget
      title="Bump chart, by an authoring agent"
      headingLevel={3}
      description="Sales rank of six product lines, week by week, over ten weeks. Rank 1 sold the most."
    >
      <ChartFrame
        loading={useLoading()}
        shape="lines"
        legend={productLegend}
        group={row => row.product.name}
        ariaLabel="Weekly sales rank of six product lines over ten weeks"
        rows={ranks}
        label={row => row.product.name}
        reading={row =>
          `Week: ${row.week}\nRank: ${row.rank}\nSales: ${usd(row.sales)}`
        }
        cell={row => ({ row: row.productIndex, column: row.week - 1 })}
        height={rankKeys.length * RANK_HEIGHT + AXIS_HEIGHT}
      >
        {({ width, height, mark, inGroup, measure }) => {
          const plotBottom = height - AXIS_HEIGHT;
          const plotLeft = measure('6') + LABEL_GAP;
          const nameWidth = Math.max(
            ...products.map(product => measure(product.name, 'note'))
          );
          const plotRight = width - nameWidth - LABEL_GAP;
          const x = scaleBand({
            keys: weekKeys,
            range: [plotLeft, plotRight],
          });
          const y = scaleBand({ keys: rankKeys, range: [0, plotBottom] });
          function cx(week: number) {
            return x(String(week)) + x.bandwidth / 2;
          }
          function cy(rank: number) {
            return y(String(rank)) + y.bandwidth / 2;
          }
          return (
            <>
              <ChartAxis scale={x} side="bottom" at={plotBottom} />
              <ChartAxis scale={y} side="left" at={plotLeft} />
              {products.map(product => (
                <path
                  key={product.name}
                  {...inGroup(product.name)}
                  d={linePath(
                    ranks
                      .filter(row => row.product === product)
                      .map(row => [cx(row.week), cy(row.rank)])
                  )}
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  style={{ fill: 'none', stroke: product.color }}
                />
              ))}
              {ranks.map(row => (
                <g
                  key={`${row.product.name}-${row.week}`}
                  {...mark(row)}
                  style={{ color: row.product.color }}
                >
                  <rect
                    x={cx(row.week) - x.step / 2}
                    y={cy(row.rank) - y.step / 2}
                    width={x.step}
                    height={y.step}
                    style={{ fill: 'transparent' }}
                  />
                  <circle
                    cx={cx(row.week)}
                    cy={cy(row.rank)}
                    r={DOT_RADIUS}
                    strokeWidth={1.5}
                    style={{
                      fill: row.product.color,
                      stroke: 'var(--atbl-surface, white)',
                    }}
                  />
                  {row.week === WEEKS && (
                    <PlotLabel
                      x={cx(row.week) + DOT_RADIUS + LABEL_GAP / 2}
                      y={cy(row.rank)}
                      anchor="start"
                      variant="note"
                      color={row.product.color}
                    >
                      {row.product.name}
                    </PlotLabel>
                  )}
                </g>
              ))}
            </>
          );
        }}
      </ChartFrame>
    </DataWidget>
  );
}
