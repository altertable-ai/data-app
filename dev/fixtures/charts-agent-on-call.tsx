import { Stack } from '@altertable/data-app-react';
import { DataWidget, Heatmap, RankedList } from '@altertable/data-app-react/ui';
import { formatPercent } from '@altertable/data-app/format';

import { useLoading } from '@/dev/fixtures/chart-variants.tsx';

const PAGES = { one: 'page', other: 'pages' };

export function AgentOnCall() {
  const loading = useLoading();
  return (
    <Stack>
      <DataWidget
        title="When pages happen"
        headingLevel={3}
        description="Pages by weekday and hour of day (UTC), last 12 weeks. Daytime weekday hours carry the most volume; the 02:00–04:00 batch window is the overnight hot spot."
      >
        <Heatmap
          loading={loading}
          ariaLabel="Pages by weekday and hour of day"
          rows={pagesByHour}
          x="hour"
          y="weekday"
          value="pages"
          valueLabel="Pages"
          valueFormat={{ kind: 'count' }}
          xOrder={HOURS}
          xFormat={hour => `${hour}:00`}
          unit={PAGES}
          yOrder={WEEKDAYS}
          cellLabels={false}
        />
      </DataWidget>
      <DataWidget
        title="Pages by team"
        headingLevel={3}
        description="Pages per owning team, last 12 weeks. Overnight is the share paged between 22:00 and 06:00."
      >
        <RankedList
          loading={loading}
          ariaLabel="Pages by team"
          rows={pagesByTeam}
          id="team"
          label="team"
          value="pages"
          valueFormat={{ kind: 'count' }}
          detail={row =>
            formatPercent(row.overnightShare, { maximumFractionDigits: 0 })
          }
          headings={{ label: 'Team', detail: 'Overnight', value: 'Pages' }}
          unit={PAGES}
        />
      </DataWidget>
    </Stack>
  );
}

interface HourCell {
  weekday: string;
  hour: string;
  pages: number;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const HOURS = Array.from({ length: 24 }, (_, hour) =>
  String(hour).padStart(2, '0')
);

const pagesByHour: HourCell[] = WEEKDAYS.flatMap((weekday, day) =>
  HOURS.map((hour, h) => ({ weekday, hour, pages: pagesAt(day, h) }))
);

// Invented pattern: a quiet baseline, deploy-driven daytime load on weekdays,
// a Monday-morning backlog, and a nightly batch window at 02:00–04:00.
function pagesAt(day: number, hour: number) {
  const weekend = day >= 5;
  let pages = 3;
  if (hour >= 9 && hour <= 17) pages += weekend ? 2 : 9;
  if (!weekend && (hour === 14 || hour === 15)) pages += 4;
  if (day === 0 && hour >= 9 && hour <= 11) pages += 6;
  if (hour === 2 || hour === 3) pages += 14;
  if (hour === 4) pages += 6;
  return Math.max(0, pages + ((day * 7 + hour * 13) % 5) - 2);
}

interface TeamPages {
  team: string;
  pages: number;
  overnightShare: number;
}

const totalPages = pagesByHour.reduce((sum, cell) => sum + cell.pages, 0);

// Shares of all pages, in rank order, and each team's overnight share.
const teamShares: [team: string, share: number, overnightShare: number][] = [
  ['Data Platform', 0.27, 0.61],
  ['Payments API', 0.19, 0.24],
  ['Search', 0.15, 0.31],
  ['Identity', 0.12, 0.18],
  ['Notifications', 0.11, 0.42],
  ['Web Frontend', 0.09, 0.12],
  ['Mobile Backend', 0.07, 0.22],
];

const pagesByTeam: TeamPages[] = teamShares.map(
  ([team, share, overnightShare]) => ({
    team,
    pages: Math.round(totalPages * share),
    overnightShare,
  })
);
