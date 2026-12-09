/** One run's measurements, in milliseconds except `elements`. */
export type PerfRun = Record<string, number>;

export type PerfSummary = Record<
  string,
  { median: number; min: number; max: number }
>;

const METRIC_LABELS: Record<string, string> = {
  loadWall: 'Load: until every chart shows',
  loadTask: 'Load: main-thread tasks',
  loadScript: 'Load: script',
  elements: 'Elements on the page',
  hoverTask: 'Hover sweep: main-thread tasks',
  hoverScript: 'Hover sweep: script',
  hoverLongestEvent: 'Hover sweep: longest pointer event',
};

export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? (sorted[middle] ?? 0)
    : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

export function summarize(runs: readonly PerfRun[]): PerfSummary {
  const metrics = Object.keys(runs[0] ?? {});
  return Object.fromEntries(
    metrics.map(metric => {
      const values = runs.map(run => run[metric] ?? 0);
      return [
        metric,
        {
          median: median(values),
          min: Math.min(...values),
          max: Math.max(...values),
        },
      ];
    })
  );
}

function amount(metric: string, value: number) {
  return metric === 'elements'
    ? Math.round(value).toLocaleString('en-US')
    : `${Math.round(value).toLocaleString('en-US')} ms`;
}

/** A Markdown table, ready for a PR description. */
export function formatSummary(
  summary: PerfSummary,
  baseline?: PerfSummary
): string {
  const rows = Object.entries(summary).map(([metric, { median, min, max }]) => {
    const label = METRIC_LABELS[metric] ?? metric;
    const current = `${amount(metric, median)} (${amount(metric, min)}–${amount(metric, max)})`;
    const before = baseline?.[metric];
    if (!baseline) return `| ${label} | ${current} |`;
    if (!before) return `| ${label} | – | ${current} | – |`;
    const change =
      before.median === 0
        ? '–'
        : `${Math.round(((median - before.median) / before.median) * 100)}%`;
    return `| ${label} | ${amount(metric, before.median)} | ${current} | ${change} |`;
  });
  const header = baseline
    ? '| Metric | Before (median) | After: median (range) | Change |\n| --- | ---: | ---: | ---: |'
    : '| Metric | Median (range) |\n| --- | ---: |';
  return [header, ...rows].join('\n');
}
