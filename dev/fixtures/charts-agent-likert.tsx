import {
  ChartAxis,
  ChartFrame,
  ChartLegend,
  DataWidget,
  PlotLabel,
  chartColor,
  divergingColors,
  scaleBand,
  scaleLinear,
} from '@altertable/data-app-react/ui';
import { formatPercent } from '@altertable/data-app/format';

import { useLoading } from '@/dev/fixtures/chart-variants.tsx';

const answers = [
  { id: 'strongly-disagree', label: 'Strongly disagree', level: -2 },
  { id: 'disagree', label: 'Disagree', level: -1 },
  { id: 'neutral', label: 'Neutral', level: 0 },
  { id: 'agree', label: 'Agree', level: 1 },
  { id: 'strongly-agree', label: 'Strongly agree', level: 2 },
] as const;

type Answer = (typeof answers)[number];
type Shares = readonly [number, number, number, number, number];

interface Statement {
  id: string;
  text: string;
  shares: Shares;
  agree: number;
  disagree: number;
}

interface Segment {
  statement: Statement;
  statementIndex: number;
  answer: Answer;
  answerIndex: number;
  share: number;
  start: number;
  end: number;
}

const statements: Statement[] = (
  [
    [
      'setup',
      'The product is easy to set up for a new team',
      [0.04, 0.09, 0.15, 0.44, 0.28],
    ],
    [
      'support',
      'Support resolves my issue on the first contact',
      [0.08, 0.14, 0.22, 0.36, 0.2],
    ],
    [
      'speed',
      'Reports load quickly enough for daily use',
      [0.1, 0.18, 0.2, 0.34, 0.18],
    ],
    [
      'pricing',
      'Pricing is clear and predictable from month to month',
      [0.16, 0.24, 0.24, 0.24, 0.12],
    ],
    [
      'recommend',
      'I would recommend the product to a colleague in another department',
      [0.03, 0.06, 0.13, 0.42, 0.36],
    ],
    [
      'docs',
      'The documentation answers my questions without my having to contact anyone',
      [0.07, 0.17, 0.26, 0.33, 0.17],
    ],
  ] as const satisfies readonly (readonly [string, string, Shares])[]
)
  .map(([id, text, shares]) => ({
    id,
    text,
    shares,
    agree: shares[3] + shares[4],
    disagree: shares[0] + shares[1],
  }))
  .sort((a, b) => b.agree - a.agree);

// Disagreement and half of Neutral sit left of zero; the rest sits right.
const segments: Segment[] = statements.flatMap((statement, statementIndex) => {
  let start = -(statement.disagree + statement.shares[2] / 2);
  return answers.map((answer, answerIndex) => {
    const share = statement.shares[answerIndex] ?? 0;
    const segment = {
      statement,
      statementIndex,
      answer,
      answerIndex,
      share,
      start,
      end: start + share,
    };
    start += share;
    return segment;
  });
});

const extent = Math.max(
  ...statements.map(s => Math.max(s.disagree, s.agree) + s.shares[2] / 2)
);

// One color per answer, from "Strongly disagree" to "Strongly agree".
const answerColors = divergingColors(5);

function fill(answer: Answer) {
  return answerColors[answer.level + 2] ?? chartColor('other');
}

function percent(value: number) {
  return formatPercent(value, { maximumFractionDigits: 0 });
}

const AXIS_HEIGHT = 28;
const WIDE = 600;
const WIDE_ROW = 36;
const NARROW_ROW = 56;
const NAME_LINE = 18;
const GAP = 8;

function chartHeight(width: number) {
  return (
    statements.length * (width >= WIDE ? WIDE_ROW : NARROW_ROW) + AXIS_HEIGHT
  );
}

function truncate(
  text: string,
  maxWidth: number,
  measure: (text: string) => number
) {
  if (measure(text) <= maxWidth) return text;
  for (let end = text.length - 1; end > 0; end--) {
    const candidate = `${text.slice(0, end).trimEnd()}…`;
    if (measure(candidate) <= maxWidth) return candidate;
  }
  return '';
}

const answerLegend = (
  <ChartLegend>
    {answers.map(answer => (
      <ChartLegend.Item key={answer.id} group={answer.id}>
        <ChartLegend.Marker kind="square" color={fill(answer)} />
        <ChartLegend.Label>{answer.label}</ChartLegend.Label>
      </ChartLegend.Item>
    ))}
  </ChartLegend>
);

export function AgentLikert() {
  return (
    <DataWidget
      title="Diverging stacked bars, by an authoring agent"
      headingLevel={3}
      description="Share of survey answers per statement, centered on neutral and sorted by total agreement."
    >
      <ChartFrame
        loading={useLoading()}
        shape="rows"
        legend={answerLegend}
        group={segment => segment.answer.id}
        ariaLabel="Survey answers by statement, from strongly disagree to strongly agree"
        rows={segments}
        label={segment => segment.statement.text}
        reading={segment =>
          `${segment.answer.label}: ${percent(segment.share)}\nAgree in total: ${percent(segment.statement.agree)}\nDisagree in total: ${percent(segment.statement.disagree)}`
        }
        cell={segment => ({
          row: segment.statementIndex,
          column: segment.answerIndex,
        })}
        height={chartHeight}
      >
        {({ width, height, mark, measure }) => {
          const wide = width >= WIDE;
          const plotBottom = height - AXIS_HEIGHT;
          const labelWidth = wide
            ? Math.min(
                Math.max(...statements.map(s => measure(s.text))),
                Math.round(width * 0.38)
              )
            : 0;
          // Narrow: leave half the first bottom tick label inside the frame.
          const plotLeft = wide
            ? labelWidth + GAP
            : measure(percent(extent)) / 2 + 2;
          const totalWidth = Math.max(
            ...statements.map(s => measure(percent(s.agree), 'value'))
          );
          const x = scaleLinear({
            domain: [-extent, extent],
            range: [plotLeft, width - totalWidth - GAP],
            tickCount: wide ? 5 : 4,
          });
          const y = scaleBand({
            keys: statements.map(s => s.id),
            range: [0, plotBottom],
            padding: wide ? 0.25 : 0.15,
          });
          function barTop(statement: Statement) {
            return y(statement.id) + (wide ? 0 : NAME_LINE);
          }
          const barHeight = wide ? y.bandwidth : y.bandwidth - NAME_LINE;
          const names = new Map(
            statements.map(s => [
              s.id,
              wide
                ? truncate(s.text, labelWidth, text => measure(text))
                : truncate(s.text, width, text => measure(text, 'note')),
            ])
          );
          return (
            <>
              <ChartAxis
                scale={x}
                side="bottom"
                at={plotBottom}
                grid={plotBottom}
                format={value => percent(Math.abs(value))}
              />
              {wide ? (
                <ChartAxis
                  scale={y}
                  side="left"
                  at={labelWidth}
                  format={id => names.get(id) ?? id}
                />
              ) : (
                statements.map(s => (
                  <PlotLabel
                    key={s.id}
                    x={0}
                    y={y(s.id) + NAME_LINE / 2 - 2}
                    anchor="start"
                    variant="note"
                    color="var(--atbl-text)"
                  >
                    {names.get(s.id)}
                  </PlotLabel>
                ))
              )}
              {segments.map(segment => {
                const left = x(segment.start);
                const segmentWidth = x(segment.end) - left;
                const text = percent(segment.share);
                const color = fill(segment.answer);
                return (
                  <g
                    key={`${segment.statement.id}-${segment.answer.id}`}
                    {...mark(segment)}
                  >
                    <rect
                      x={left}
                      y={barTop(segment.statement)}
                      width={Math.max(segmentWidth, 0)}
                      height={barHeight}
                      style={{ fill: color }}
                    />
                    {measure(text, 'value') + 6 <= segmentWidth ? (
                      <PlotLabel
                        x={left + segmentWidth / 2}
                        y={barTop(segment.statement) + barHeight / 2}
                        inside={color}
                      >
                        {text}
                      </PlotLabel>
                    ) : null}
                  </g>
                );
              })}
              <line
                x1={x(0)}
                x2={x(0)}
                y1={0}
                y2={plotBottom}
                strokeWidth={1}
                style={{ stroke: 'var(--atbl-text)', pointerEvents: 'none' }}
              />
              {statements.map(s => (
                <PlotLabel
                  key={s.id}
                  x={x(s.agree + s.shares[2] / 2) + 4}
                  y={barTop(s) + barHeight / 2}
                  anchor="start"
                >
                  {percent(s.agree)}
                </PlotLabel>
              ))}
            </>
          );
        }}
      </ChartFrame>
    </DataWidget>
  );
}
