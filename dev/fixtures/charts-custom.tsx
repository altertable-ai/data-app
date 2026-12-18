import {
  Chart,
  ChartAxis,
  ChartFrame,
  ChartTooltipContent,
  Heatmap,
  PieChart,
  PlotLabel,
  scaleBand,
  scaleLinear,
  VisualizationProvider,
  type MenuEntry,
  type MenuRequest,
  type MenuSections,
} from '@altertable/data-app-react/ui';
import {
  Copy,
  EyeOff,
  ExternalLink,
  Filter,
  GitCompare,
  Mail,
  Star,
} from 'lucide-react';
import { useEffect, useRef, useState, type ComponentRef } from 'react';

import { Example } from '@/dev/fixtures/chart-gallery.tsx';
import { useLoading } from '@/dev/fixtures/chart-variants.tsx';

export function HeatmapExample() {
  const loading = useLoading();
  return (
    <Example
      title="Heatmap"
      component="Heatmap"
      description="Visits by weekday and hour. Arrow keys move between cells."
      span={2}
    >
      <Heatmap
        ariaLabel="Visits by weekday and hour"
        loading={loading}
        rows={visits}
        x="hour"
        y="day"
        value="visits"
        valueLabel="Visits"
        valueFormat={{ kind: 'count' }}
        xOrder={hours}
        yOrder={days}
        itemActions={row => [
          {
            id: 'filter',
            label: `Filter to ${row.day} at ${row.hour}`,
            icon: <Filter />,
            onSelect: () => console.info('filter', row),
          },
        ]}
      />
    </Example>
  );
}

export function DivergingHeatmapExample() {
  const loading = useLoading();
  return (
    <Example
      title="Diverging heatmap"
      component="Heatmap"
      description="Change by team and week, around zero. Hatched cells have no data."
      span={2}
    >
      <Heatmap
        ariaLabel="Weekly change in active users by team"
        loading={loading}
        rows={changes}
        x="week"
        y="team"
        value="change"
        valueLabel="Change"
        valueFormat={{ kind: 'ratio', maximumFractionDigits: 0 }}
        midpoint={0}
      />
    </Example>
  );
}

export function BulletExample() {
  const loading = useLoading();
  return (
    <Example
      title="Bullet chart, from ChartFrame"
      component="ChartFrame"
      description="Attainment against target. Drawn with scales, ChartAxis, and PlotLabel."
      span={2}
    >
      <QuotaBullets loading={loading} />
    </Example>
  );
}

export function CustomTooltipExample() {
  const loading = useLoading();
  return (
    <Example
      title="Tooltip with added items"
      component="Chart"
      description="The chart's own tooltip, plus an error rate it computes."
    >
      <Chart
        ariaLabel="Requests and errors by day"
        loading={loading}
        rows={requests}
        x="day"
        valueFormat={{ kind: 'count' }}
        series={[
          { id: 'ok', label: 'Succeeded', mark: 'bar', value: 'ok' },
          { id: 'failed', label: 'Failed', mark: 'bar', value: 'failed' },
        ]}
        tooltip={reading => (
          <>
            <ChartTooltipContent reading={reading} />
            <span>
              Error rate:{' '}
              {(
                (reading.row.failed / (reading.row.ok + reading.row.failed)) *
                100
              ).toFixed(1)}
              %
            </span>
          </>
        )}
      />
    </Example>
  );
}

export function CustomMenuExample() {
  const loading = useLoading();
  const [shown, setShown] = useState<ReadonlySet<string>>(
    new Set(['value', 'share'])
  );
  return (
    <Example
      title="Menu items"
      component="PieChart"
      description="Right-click a slice: icons, details, a link, a submenu, and checkboxes, before copying."
    >
      <PieChart
        ariaLabel="Revenue by plan"
        loading={loading}
        unit="USD"
        rows={plans}
        id="id"
        label="label"
        value="value"
        menu={plan => planMenu(plan, shown, setShown)}
      />
    </Example>
  );
}

type Quota = { id: string; rep: string; won: number; target: number };

const quotas: readonly Quota[] = [
  { id: 'ada', rep: 'Ada', won: 182_000, target: 150_000 },
  { id: 'grace', rep: 'Grace', won: 131_000, target: 150_000 },
  { id: 'linus', rep: 'Linus', won: 96_000, target: 120_000 },
  { id: 'margaret', rep: 'Margaret', won: 164_000, target: 160_000 },
  { id: 'alan', rep: 'Alan', won: 58_000, target: 110_000 },
];

function usd(value: number) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    notation: 'compact',
  }).format(value);
}

/** A chart the package does not ship, built only from its public pieces. */
type QuotaBulletsProps = { loading: boolean };

function QuotaBullets({ loading }: QuotaBulletsProps) {
  return (
    <ChartFrame
      ariaLabel="Quota attainment by rep"
      loading={loading}
      shape="rows"
      items={quotas}
      label={quota => quota.rep}
      reading={quota =>
        `Won: ${usd(quota.won)}\nTarget: ${usd(quota.target)}\nAttainment: ${Math.round((quota.won / quota.target) * 100)}%`
      }
      height={quotas.length * 40 + 28}
    >
      {({ width, height, measure, mark }) => {
        const gutter =
          Math.max(...quotas.map(quota => measure(quota.rep))) + 16;
        const x = scaleLinear({
          domain: [0, Math.max(...quotas.map(q => Math.max(q.won, q.target)))],
          range: [gutter, width - 48],
        });
        const y = scaleBand({
          keys: quotas.map(quota => quota.id),
          range: [0, height - 28],
          padding: 0.45,
        });
        return (
          <>
            <ChartAxis
              scale={x}
              side="bottom"
              at={height - 28}
              grid={height - 28}
              format={usd}
            />
            <ChartAxis
              scale={y}
              side="left"
              at={gutter}
              format={id => quotas.find(quota => quota.id === id)?.rep ?? ''}
            />
            {quotas.map(quota => {
              const top = y(quota.id);
              const met = quota.won >= quota.target;
              return (
                <g key={quota.id}>
                  <rect
                    {...mark(quota)}
                    x={x(0)}
                    y={top}
                    width={x(quota.won) - x(0)}
                    height={y.bandwidth}
                    rx={3}
                    style={{
                      fill: met ? 'var(--atbl-chart-1)' : 'var(--atbl-chart-2)',
                    }}
                  />
                  <line
                    x1={x(quota.target)}
                    x2={x(quota.target)}
                    y1={top - 5}
                    y2={top + y.bandwidth + 5}
                    style={{ stroke: 'var(--atbl-text)', strokeWidth: 2 }}
                  />
                  <PlotLabel
                    x={Math.max(x(quota.won), x(quota.target)) + 6}
                    y={top + y.bandwidth / 2}
                    anchor="start"
                  >
                    {Math.round((quota.won / quota.target) * 100)}%
                  </PlotLabel>
                </g>
              );
            })}
          </>
        );
      }}
    </ChartFrame>
  );
}

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const hours = Array.from({ length: 24 }, (_, hour) => `${hour}h`);

/** Busy working hours on weekdays, quieter evenings and weekends. */
const visits = days.flatMap((day, dayIndex) =>
  hours.map((hour, hourIndex) => {
    const working = hourIndex >= 9 && hourIndex <= 18;
    const weekend = dayIndex >= 5;
    const base = working ? 420 : hourIndex >= 7 && hourIndex <= 22 ? 160 : 30;
    const wave = Math.round(Math.sin((hourIndex + dayIndex * 3) / 2.3) * 40);
    return {
      day,
      hour,
      visits: Math.max(0, Math.round(base * (weekend ? 0.35 : 1)) + wave),
    };
  })
);

const teams = ['Growth', 'Platform', 'Data', 'Design', 'Support'];
const weeks = ['Nov 10', 'Nov 17', 'Nov 24', 'Dec 1', 'Dec 8', 'Dec 15'];

/** Week-over-week change, with a week Data did not report. */
const changes = teams.flatMap((team, teamIndex) =>
  weeks.flatMap((week, weekIndex) =>
    team === 'Data' && week === 'Nov 24'
      ? []
      : [
          {
            team,
            week,
            change:
              Math.round(Math.sin(teamIndex * 1.7 + weekIndex * 1.1) * 180) /
              1000,
          },
        ]
  )
);

const requests = [
  'Dec 9',
  'Dec 10',
  'Dec 11',
  'Dec 12',
  'Dec 13',
  'Dec 14',
].map((day, index) => ({
  day,
  ok: 1200 + index * 90 + (index % 2) * 140,
  failed: 20 + ((index * 37) % 60),
}));

const plans = [
  { id: 'enterprise', label: 'Enterprise', value: 48_000 },
  { id: 'team', label: 'Team', value: 26_000 },
  { id: 'starter', label: 'Starter', value: 9_000 },
];

type Plan = (typeof plans)[number];

/** Every kind of menu entry a chart's `menu` can return. */
function planMenu(
  plan: Plan,
  shown: ReadonlySet<string>,
  setShown: (next: ReadonlySet<string>) => void
): MenuSections {
  return [
    [
      {
        id: 'filter',
        label: `Filter by ${plan.label}`,
        icon: <Filter />,
        primary: true,
        onSelect: () => console.info('filter', plan.id),
      },
      {
        id: 'favorite',
        label: 'Add to favorites',
        icon: <Star />,
        detail: '⌘D',
        onSelect: () => console.info('favorite', plan.id),
      },
      {
        kind: 'submenu',
        id: 'compare',
        label: 'Compare with',
        icon: <GitCompare />,
        sections: [
          plans
            .filter(other => other.id !== plan.id)
            .map(other => ({
              id: other.id,
              label: other.label,
              detail: usd(other.value),
              onSelect: () => console.info('compare', plan.id, other.id),
            })),
        ],
      },
    ],
    {
      kind: 'checkboxes',
      items: [
        { id: 'value', label: 'Show values', checked: shown.has('value') },
        { id: 'share', label: 'Show shares', checked: shown.has('share') },
      ],
      onChange: (id, checked) => {
        const next = new Set(shown);
        if (checked) next.add(id);
        else next.delete(id);
        setShown(next);
      },
    },
    [
      {
        id: 'share-plan',
        label: 'Email this plan',
        icon: <Mail />,
        onSelect: () => console.info('share', plan.id),
      },
      {
        id: 'docs',
        label: 'Open pricing page',
        icon: <ExternalLink />,
        href: 'https://example.com/pricing',
        newTab: true,
      },
      {
        id: 'id',
        label: 'Copy plan ID',
        icon: <Copy />,
        onSelect: () => void navigator.clipboard.writeText(plan.id),
      },
      {
        id: 'hide',
        label: 'Hide plan',
        icon: <EyeOff />,
        destructive: true,
        onSelect: () => console.info('hide', plan.id),
      },
    ],
  ];
}

/** A tooltip drawn from scratch: the chart still places it, follows the
 * pointer and keyboard, and announces it. */
export function CustomTooltipComponentExample() {
  const loading = useLoading();
  return (
    <Example
      title="Custom tooltip component"
      component="Chart"
      description="The tooltip replaced by an app component: a status, a total, and a split bar."
    >
      <Chart
        ariaLabel="Requests by day, with health"
        loading={loading}
        rows={requests}
        x="day"
        valueFormat={{ kind: 'count' }}
        series={[
          {
            id: 'ok',
            label: 'Succeeded',
            mark: 'bar',
            stack: 'requests',
            value: 'ok',
          },
          {
            id: 'failed',
            label: 'Failed',
            mark: 'bar',
            stack: 'requests',
            value: 'failed',
            color: 'var(--atbl-negative, var(--atbl-danger))',
          },
        ]}
        tooltip={reading => <DayHealth day={reading.row} />}
      />
    </Example>
  );
}

type DayHealthProps = { day: (typeof requests)[number] };

function DayHealth({ day }: DayHealthProps) {
  const total = day.ok + day.failed;
  const failed = day.failed / total;
  const healthy = failed < 0.03;
  return (
    <div style={{ display: 'grid', gap: 6, minWidth: 180 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: 12,
          fontWeight: 600,
        }}
      >
        <span>{day.day}</span>
        <span
          style={{
            color: healthy
              ? 'var(--atbl-positive)'
              : 'var(--atbl-negative, var(--atbl-danger))',
          }}
        >
          {healthy ? '● Healthy' : '● Degraded'}
        </span>
      </div>
      <div style={{ fontSize: 20, fontVariantNumeric: 'tabular-nums' }}>
        {total.toLocaleString('en-US')}{' '}
        <span style={{ color: 'var(--atbl-muted)', fontSize: 12 }}>
          requests
        </span>
      </div>
      <div
        aria-hidden="true"
        style={{
          display: 'flex',
          height: 6,
          overflow: 'hidden',
          borderRadius: 3,
          background: 'var(--atbl-subtle)',
        }}
      >
        <span style={{ flex: day.ok, background: 'var(--atbl-chart-1)' }} />
        <span
          style={{
            flex: day.failed,
            background: 'var(--atbl-negative, var(--atbl-danger))',
          }}
        />
      </div>
      <span style={{ color: 'var(--atbl-muted)' }}>
        {(failed * 100).toFixed(1)}% failed
      </span>
    </div>
  );
}

/** A menu drawn by the host: every chart inside the provider opens this one
 * instead of the package's, with the same entries. */
export function CustomMenuComponentExample() {
  const loading = useLoading();
  return (
    <Example
      title="Custom menu component"
      component="VisualizationProvider"
      description="Right-click a bar: the host draws menus as a searchable command list, from the same entries."
    >
      <VisualizationProvider
        renderMenu={request => <CommandMenu request={request} />}
      >
        <Chart
          ariaLabel="Revenue by plan, with a host menu"
          loading={loading}
          rows={plans}
          x="label"
          valueFormat={{ kind: 'currency', currency: 'USD' }}
          series={[
            { id: 'value', label: 'Revenue', mark: 'bar', value: 'value' },
          ]}
          menu={plan => planMenu(plan, new Set(), () => undefined)}
        />
      </VisualizationProvider>
    </Example>
  );
}

type CommandMenuProps = { request: MenuRequest };

/** Flattens a menu's entries into one list to filter as you type. */
function CommandMenu({ request }: CommandMenuProps) {
  const { label, sections, anchor, onClose } = request;
  const [query, setQuery] = useState('');
  const panel = useRef<ComponentRef<'dialog'>>(null);
  const entries = sections.flatMap(section =>
    'kind' in section
      ? []
      : section.flatMap(entry =>
          entry.kind === 'submenu'
            ? entry.sections.flatMap(inner =>
                'kind' in inner
                  ? []
                  : inner.map(child => ({
                      ...child,
                      label: `${entry.label} › ${child.label}`,
                    }))
              )
            : [entry]
        )
  ) as Exclude<MenuEntry, { kind: 'submenu' }>[];
  const shown = entries.filter(entry =>
    entry.label.toLowerCase().includes(query.trim().toLowerCase())
  );
  const point =
    anchor instanceof Element
      ? (() => {
          const rect = anchor.getBoundingClientRect();
          return { x: rect.left, y: rect.bottom };
        })()
      : anchor;
  useEffect(() => {
    function away(event: PointerEvent) {
      if (!panel.current?.contains(event.target as Node)) onClose();
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', escape);
    };
  }, [onClose]);
  function run(entry: (typeof entries)[number]) {
    if ('href' in entry && entry.href)
      window.open(entry.href, entry.newTab ? '_blank' : '_self');
    entry.onSelect?.();
    onClose();
  }
  return (
    <dialog
      open
      ref={panel}
      aria-label={label}
      className="gallery-command-menu"
      style={{ left: point.x, top: point.y }}
    >
      <input
        // oxlint-disable-next-line jsx-a11y/no-autofocus -- a menu takes focus as it opens
        autoFocus
        type="search"
        placeholder={`Search ${label}`}
        aria-label="Search actions"
        value={query}
        onChange={event => setQuery(event.target.value)}
        onKeyDown={event => {
          const first = shown[0];
          if (event.key === 'Enter' && first) run(first);
        }}
      />
      <ul>
        {shown.map(entry => (
          <li key={entry.id}>
            <button
              type="button"
              disabled={entry.disabled}
              data-destructive={entry.destructive || undefined}
              onClick={() => run(entry)}
            >
              <span>{entry.label}</span>
              {entry.detail && <kbd>{entry.detail}</kbd>}
            </button>
          </li>
        ))}
      </ul>
    </dialog>
  );
}
