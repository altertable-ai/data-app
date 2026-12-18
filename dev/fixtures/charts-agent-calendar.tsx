import {
  ChartAxis,
  ChartFrame,
  ColorLegend,
  DataWidget,
  PlotLabel,
  colorScale,
  scaleBand,
} from '@altertable/data-app-react/ui';
import { formatCount, formatDate } from '@altertable/data-app/format';

import { useLoading } from '@/dev/fixtures/chart-variants.tsx';

const WEEKS = 26;
const LAST_DAY = Date.UTC(2026, 11, 18);
const DAY_MS = 86_400_000;
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
const PLOT_TOP = 22;
const PLOT_LEFT = 40;
const WEEK_KEYS = Array.from({ length: WEEKS }, (_, week) => String(week));

interface Day {
  date: string;
  week: number;
  weekday: number;
  weekdayName: string;
  dayOfMonth: number;
  month: number;
  deploys: number | null;
}

const days = buildDays();
const monthStarts = days.filter(day => day.dayOfMonth === 1);
const color = colorScale({
  domain: [0, Math.max(...days.map(day => day.deploys ?? 0))],
});

export function AgentCalendar() {
  return (
    <DataWidget
      title="Calendar, by an authoring agent"
      headingLevel={3}
      description="Deploys per day over the last 26 weeks. Hatched days have no data, which is not the same as zero deploys."
    >
      <ChartFrame
        loading={useLoading()}
        shape="cells"
        ariaLabel="Deploys per day, 26 weeks ending December 18, 2026"
        rows={days}
        legend={
          <ColorLegend
            scale={color}
            label="Deploys per day"
            valueFormat={{ kind: 'count' }}
            missing="No data"
          />
        }
        label={day => formatDate(day.date)}
        reading={day =>
          day.deploys === null
            ? 'No data'
            : `Deploys: ${formatCount(day.deploys)}`
        }
        cell={day => ({ row: day.weekday, column: day.week })}
        height={width => PLOT_TOP + (7 * (width - PLOT_LEFT)) / WEEKS}
      >
        {({ width, mark, missingFill }) => {
          const columns = scaleBand({
            keys: WEEK_KEYS,
            range: [PLOT_LEFT, width],
            padding: 0.15,
          });
          const rows = scaleBand({
            keys: WEEKDAYS,
            range: [PLOT_TOP, PLOT_TOP + 7 * columns.step],
            padding: 0.15,
          });

          return (
            <>
              <ChartAxis scale={rows} side="left" at={PLOT_LEFT} />
              {monthStarts.map(day => (
                <PlotLabel
                  key={day.date}
                  variant="note"
                  anchor="start"
                  placement="above"
                  x={columns(String(day.week))}
                  y={PLOT_TOP - 4}
                >
                  {MONTHS[day.month]}
                </PlotLabel>
              ))}
              {days.map(day => (
                <rect
                  key={day.date}
                  {...mark(day)}
                  x={columns(String(day.week))}
                  y={rows(day.weekdayName)}
                  width={columns.bandwidth}
                  height={rows.bandwidth}
                  rx={2}
                  style={{
                    fill:
                      day.deploys === null ? missingFill : color(day.deploys),
                  }}
                />
              ))}
            </>
          );
        }}
      </ChartFrame>
    </DataWidget>
  );
}

function buildDays(): Day[] {
  const lastWeekday = (new Date(LAST_DAY).getUTCDay() + 6) % 7;
  const start = LAST_DAY - (lastWeekday + (WEEKS - 1) * 7) * DAY_MS;

  return Array.from(
    { length: (WEEKS - 1) * 7 + lastWeekday + 1 },
    (_, index) => {
      const time = start + index * DAY_MS;
      const date = new Date(time);
      const weekday = index % 7;
      return {
        date: date.toISOString().slice(0, 10),
        week: Math.floor(index / 7),
        weekday,
        weekdayName: WEEKDAYS[weekday] ?? '',
        dayOfMonth: date.getUTCDate(),
        month: date.getUTCMonth(),
        deploys: deploysOn(index, weekday),
      };
    }
  );
}

function deploysOn(index: number, weekday: number) {
  const noise = (Math.imul(index + 1, 2654435761) >>> 0) % 100;
  if (noise < 9) return null;
  if (weekday >= 5) return noise % 3 === 0 ? 1 : 0;
  return Math.floor(noise / 12) + (index % 41 > 30 ? 4 : 0);
}
