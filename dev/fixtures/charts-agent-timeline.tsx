import {
  ChartAxis,
  ChartFrame,
  ChartLegend,
  ChartReferenceLine,
  DataWidget,
  PlotLabel,
  scaleBand,
  scaleTime,
} from '@altertable/data-app-react/ui';
import { formatDateTime } from '@altertable/data-app/format';

import { useLoading } from '@/dev/fixtures/chart-variants.tsx';

type Severity = 'SEV1' | 'SEV2' | 'SEV3';

interface Incident {
  id: string;
  service: string;
  severity: Severity;
  start: number;
  /** `null` while the incident is still open. */
  end: number | null;
}

const HOUR = 3_600_000;
const WEEK_START = Date.UTC(2026, 11, 7);
/** The moment the chart was drawn; open incidents run up to it. */
const NOW = WEEK_START + 5 * 24 * HOUR + 14 * HOUR;

function at(day: number, hour: number) {
  return WEEK_START + (day * 24 + hour) * HOUR;
}

const incidents: Incident[] = [
  {
    id: 'INC-101',
    service: 'API',
    severity: 'SEV2',
    start: at(0, 9),
    end: at(0, 13),
  },
  {
    id: 'INC-102',
    service: 'API',
    severity: 'SEV1',
    start: at(2, 3),
    end: at(2, 11),
  },
  {
    id: 'INC-103',
    service: 'Billing',
    severity: 'SEV3',
    start: at(1, 14),
    end: at(1, 20),
  },
  {
    id: 'INC-104',
    service: 'Search',
    severity: 'SEV2',
    start: at(3, 8),
    end: at(3, 22),
  },
  {
    id: 'INC-105',
    service: 'Search',
    severity: 'SEV3',
    start: at(5, 1),
    end: at(5, 3),
  },
  {
    id: 'INC-106',
    service: 'Auth',
    severity: 'SEV1',
    start: at(4, 16),
    end: at(5, 2),
  },
  {
    id: 'INC-107',
    service: 'Billing',
    severity: 'SEV2',
    start: at(5, 6),
    end: null,
  },
];

const services = ['API', 'Auth', 'Billing', 'Search'];
const severities: Severity[] = ['SEV1', 'SEV2', 'SEV3'];
const severityColor: Record<Severity, string> = {
  SEV1: 'var(--atbl-negative, var(--atbl-danger))',
  SEV2: 'var(--atbl-chart-3)',
  SEV3: 'var(--atbl-chart-1)',
};

const ROW_HEIGHT = 44;
const TOP = 8;
const BOTTOM = 28;
const BAR_HEIGHT = 26;

const severityLegend = (
  <ChartLegend layout="horizontal" align="start">
    {severities.map(severity => (
      <ChartLegend.Item key={severity}>
        <ChartLegend.Marker kind="square" color={severityColor[severity]} />
        <ChartLegend.Label>{severity}</ChartLegend.Label>
      </ChartLegend.Item>
    ))}
  </ChartLegend>
);

export function AgentTimeline() {
  return (
    <DataWidget
      title="Timeline, by an authoring agent"
      headingLevel={3}
      description="Seven incidents over one week, by service. The open incident runs to now."
    >
      <IncidentTimeline />
    </DataWidget>
  );
}

function IncidentTimeline() {
  return (
    <ChartFrame
      loading={useLoading()}
      shape="rows"
      legend={severityLegend}
      ariaLabel="Incidents by service, December 7 to 13, 2026"
      rows={incidents}
      label={incident => `${incident.id}, ${incident.service}`}
      reading={incidentReading}
      menu={incident => [
        [
          {
            id: 'postmortem',
            label: 'Open postmortem',
            href: `https://example.com/postmortems/${incident.id}`,
            newTab: true,
          },
        ],
      ]}
      height={services.length * ROW_HEIGHT + TOP + BOTTOM}
    >
      {({ width, height, measure, mark, ongoingFill }) => {
        const left =
          Math.max(...services.map(service => measure(service))) + 16;
        const plotBottom = height - BOTTOM;
        const x = scaleTime({
          domain: [WEEK_START, WEEK_START + 7 * 24 * HOUR],
          range: [left, width],
        });
        const y = scaleBand({ keys: services, range: [TOP, plotBottom] });

        return (
          <>
            <ChartAxis scale={y} side="left" at={left} />
            <ChartAxis
              scale={x}
              side="bottom"
              at={plotBottom}
              grid={plotBottom - TOP}
            />
            {incidents.map(incident => {
              const open = incident.end === null;
              const color = severityColor[incident.severity];
              const x1 = x(incident.start);
              const x2 = x(incident.end ?? NOW);
              const barY = y(incident.service) + (y.bandwidth - BAR_HEIGHT) / 2;
              const barWidth = Math.max(x2 - x1, 3);
              return (
                <g key={incident.id}>
                  <rect
                    {...mark(incident)}
                    x={x1}
                    y={barY}
                    width={barWidth}
                    height={BAR_HEIGHT}
                    rx={3}
                    style={{ fill: open ? ongoingFill(color) : color }}
                  />
                  {measure(incident.id, 'value') + 12 <= barWidth && (
                    <PlotLabel
                      x={x1 + 6}
                      y={barY + BAR_HEIGHT / 2}
                      anchor="start"
                      inside={color}
                    >
                      {incident.id}
                    </PlotLabel>
                  )}
                  {open && (
                    <PlotLabel
                      x={x2 + 6}
                      y={barY + BAR_HEIGHT / 2}
                      anchor="start"
                      variant="note"
                    >
                      ongoing →
                    </PlotLabel>
                  )}
                </g>
              );
            })}
            <ChartReferenceLine
              scale={x}
              side="bottom"
              value={new Date(NOW)}
              span={[TOP, plotBottom]}
              label="Now"
            />
          </>
        );
      }}
    </ChartFrame>
  );
}

function incidentReading(incident: Incident) {
  const end = incident.end ?? NOW;
  return [
    `Service: ${incident.service}`,
    `Severity: ${incident.severity}`,
    `Start: ${formatDateTime(incident.start)} UTC`,
    incident.end === null
      ? `Duration: ${formatDuration(end - incident.start)} and ongoing`
      : `Duration: ${formatDuration(end - incident.start)}`,
  ].join('\n');
}

function formatDuration(ms: number) {
  const minutes = Math.round(ms / 60_000);
  const hours = Math.floor(minutes / 60);
  return hours === 0 ? `${minutes}m` : `${hours}h ${minutes % 60}m`;
}
