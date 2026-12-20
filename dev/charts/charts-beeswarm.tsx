import { BeeswarmChart } from '@altertable/data-app-react/ui';

import { useLoading, useRows } from '@/dev/charts/chart-variants.tsx';
import { Example } from '@/dev/charts/examples.tsx';

const day = 86_400_000;
const latest = Date.UTC(2026, 11, 17);

/** An evenly spread fraction in [0, 1) for each index, so every load draws
 * the same swarm. */
function spread(index: number, step: number) {
  return (index * step) % 1;
}

const teams = ['Engineering', 'Product', 'Sales', 'Support'];
const names = ['Ada', 'Ben', 'Chloé', 'Dev', 'Elif', 'Farah', 'Hana', 'Ivo'];

/** People by the day they joined: hiring speeds up each year, with a surge in
 * the latest quarter. */
const hires = Array.from({ length: 320 }, (_, index) => {
  const progress =
    index % 5 === 0
      ? 0.92 + spread(index, 0.7548) * 0.08
      : Math.sqrt(spread(index, 0.618));
  return {
    name: `${names[index % names.length]} ${String.fromCharCode(65 + ((index * 7) % 26))}.`,
    team: teams[Math.floor(spread(index, 0.5698) * teams.length)] ?? 'Sales',
    joined: new Date(latest - Math.round((1 - progress) * 4 * 365) * day),
  };
});

// Too many queries to draw one dot each, so dots stand for several.
const queries = Array.from({ length: 4000 }, (_, index) => {
  const ms = Math.round(
    Math.exp(4.6 + spread(index, 0.618) * 1.6 + spread(index, 0.4142) * 0.8)
  );
  return {
    query: `Query ${index + 1}`,
    ms,
    status: ms > 900 ? 'Slow' : 'Fast',
  };
});

export function BeeswarmExample() {
  return (
    <Example
      title="BeeswarmChart"
      component="BeeswarmChart"
      description="Each person on the day they joined, by team."
      span={2}
    >
      <BeeswarmChart
        loading={useLoading()}
        ariaLabel="Join dates"
        rows={useRows(hires)}
        label="name"
        x="joined"
        xLabel="Joined"
        unit={{ one: 'person', other: 'people' }}
        group="team"
      />
    </Example>
  );
}

export function GroupedBeeswarmExample() {
  return (
    <Example
      title="Grouped to fit"
      component="BeeswarmChart"
      description="4,000 query durations: past what fits, each dot stands for several queries."
      span={2}
    >
      <BeeswarmChart
        loading={useLoading()}
        ariaLabel="Query durations"
        rows={useRows(queries)}
        label="query"
        x="ms"
        xLabel="Duration"
        xUnit="ms"
        unit={{ one: 'query', other: 'queries' }}
        group="status"
      />
    </Example>
  );
}
