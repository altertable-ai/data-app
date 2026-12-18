import {
  ChartAxis,
  ChartFrame,
  DataWidget,
  PlotLabel,
  scaleBand,
  scaleLinear,
} from '@altertable/data-app-react/ui';

import { useLoading } from '@/dev/fixtures/chart-variants.tsx';

type Step = {
  id: string;
  name: string;
  kind: 'total' | 'change';
  /** Running total before the step. */
  from: number;
  /** Running total after the step. */
  to: number;
};

const changes = [
  { name: 'New business', delta: 45_000 },
  { name: 'Expansion', delta: 18_000 },
  { name: 'Contraction', delta: -9_000 },
  { name: 'Churn', delta: -22_000 },
];
const startBalance = 120_000;

const steps = buildSteps();

function buildSteps(): Step[] {
  const result: Step[] = [
    { id: 'start', name: 'Start', kind: 'total', from: 0, to: startBalance },
  ];
  let running = startBalance;
  for (const change of changes) {
    result.push({
      id: change.name,
      name: change.name,
      kind: 'change',
      from: running,
      to: running + change.delta,
    });
    running += change.delta;
  }
  result.push({ id: 'end', name: 'End', kind: 'total', from: 0, to: running });
  return result;
}

const margin = { left: 52, top: 8, bottom: 28 };

export function AgentWaterfall() {
  return (
    <DataWidget
      title="Waterfall, by an authoring agent"
      headingLevel={3}
      description="Monthly revenue bridge from the starting to the ending balance."
    >
      <ChartFrame
        loading={useLoading()}
        ariaLabel="Monthly revenue bridge"
        items={steps}
        label={step => step.name}
        reading={reading}
        height={320}
      >
        {({ width, height, mark }) => {
          const plotBottom = height - margin.bottom;
          const y = scaleLinear({
            domain: [
              0,
              Math.max(...steps.map(step => Math.max(step.from, step.to))),
            ],
            range: [plotBottom, margin.top],
          });
          const x = scaleBand({
            keys: steps.map(step => step.id),
            range: [margin.left, width],
            padding: 0.3,
          });
          return (
            <>
              <ChartAxis
                scale={y}
                side="left"
                at={margin.left}
                format={formatK}
                grid={width - margin.left}
              />
              <ChartAxis
                scale={x}
                side="bottom"
                at={plotBottom}
                format={key => steps.find(step => step.id === key)?.name ?? key}
              />
              {steps.map(step => {
                const top = y(Math.max(step.from, step.to));
                const bottom = y(Math.min(step.from, step.to));
                return (
                  <g key={step.id}>
                    <rect
                      {...mark(step)}
                      x={x(step.id)}
                      y={top}
                      width={x.bandwidth}
                      height={Math.max(bottom - top, 1)}
                      style={{ fill: fill(step) }}
                    />
                    <PlotLabel
                      x={x(step.id) + x.bandwidth / 2}
                      y={top}
                      placement="above"
                    >
                      {step.kind === 'total'
                        ? formatK(step.to)
                        : formatK(step.to - step.from, true)}
                    </PlotLabel>
                  </g>
                );
              })}
            </>
          );
        }}
      </ChartFrame>
    </DataWidget>
  );
}

function fill(step: Step): string {
  if (step.kind === 'total') return 'var(--atbl-chart-1)';
  return step.to >= step.from
    ? 'var(--atbl-positive)'
    : 'var(--atbl-negative, var(--atbl-danger))';
}

function reading(step: Step): string {
  if (step.kind === 'total') return `Total: ${formatK(step.to)}`;
  return `Change: ${formatK(step.to - step.from, true)}\nRunning total: ${formatK(step.to)}`;
}

function formatK(value: number, signed = false): string {
  const sign = value < 0 ? '−' : signed ? '+' : '';
  return `${sign}${Math.abs(value) / 1000}k`;
}
