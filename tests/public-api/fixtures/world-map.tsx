import {
  Chart,
  injectDataAppStyles,
  RankedList,
  useChartLink,
  useChartLinkPosition,
  useWorldMapZoom,
  VisualizationProvider,
  WorldMap,
  WorldMapTooltipContent,
} from '@altertable/data-app-react/ui';
import { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';

injectDataAppStyles();

const visitors = [
  { code: 'BR', visitors: 300 },
  { code: 'US', visitors: 500 },
  // Too close to tell apart on a map this small.
  { code: 'FR', visitors: 120 },
  { code: 'BE', visitors: 50 },
  { code: 'nl', visitors: 30 },
  { code: null, visitors: 7 },
  { code: 'XX', visitors: 9 },
  { code: 'JP', visitors: -4 },
];

const orders = [
  { code: 'IN', name: 'Bharat', orders: 40 },
  { code: 'AU', name: 'Down under', orders: 10 },
];

function Fixture() {
  const [warnings, setWarnings] = useState<string[]>([]);
  const [opened, setOpened] = useState('');
  const reportWarning = useMemo(
    () => ({
      warn: (_kind: string, _name: string, message: string) =>
        setWarnings(current =>
          current.includes(message) ? current : [...current, message]
        ),
      clear: () => {},
    }),
    []
  );
  return (
    <VisualizationProvider reportWarning={reportWarning}>
      <main style={{ maxWidth: 640, padding: 24 }}>
        <WorldMap
          ariaLabel="Visitors by country"
          rows={visitors}
          country="code"
          value="visitors"
          unit={{ one: 'visitor', other: 'visitors' }}
          tooltip={reading => (
            <>
              <WorldMapTooltipContent reading={reading} />
              {reading.kind === 'rows' && <span>Press to zoom in</span>}
            </>
          )}
          itemActions={row => [
            {
              id: 'open',
              label: `Open ${row.code}`,
              onSelect: () => setOpened(row.code ?? ''),
            },
          ]}
        />
        <WorldMap
          ariaLabel="Orders by country"
          rows={orders}
          country="code"
          label="name"
          value="orders"
          unit="orders"
          projection="globe"
          selected={row => row.code === 'IN'}
          daylightAt={new Date('2026-03-20T12:00:00Z')}
          pulses={[{ id: 'a', country: 'IN' }]}
          itemActions={row => [
            {
              id: 'open',
              label: `Open ${row.name}`,
              onSelect: () => setOpened(row.name),
            },
            {
              id: 'hide',
              label: `Hide ${row.name}`,
              onSelect: () => setOpened(`not ${row.name}`),
            },
          ]}
        />
        <output aria-label="Opened">{opened}</output>
        <output aria-label="Warnings">{warnings.join('\n')}</output>
      </main>
    </VisualizationProvider>
  );
}

const hours = [
  { start: new Date('2026-12-20T22:00:00Z'), country: 'BR' },
  { start: new Date('2026-12-20T23:00:00Z'), country: 'JP' },
  { start: new Date('2026-12-21T00:00:00Z'), country: 'AU' },
];

/** A chart of hours over a map and a list of the countries of one of them. */
function Traffic() {
  const [replaying, setReplaying] = useState(false);
  const time = useChartLink({ resting: replaying ? hours[1]?.start : null });
  const [resting, setResting] = useState(false);
  const [dropped, setDropped] = useState(false);
  const place = useChartLink({ resting: resting ? 'JP' : null });
  const position = useChartLinkPosition(time);
  const hour = hours.find(({ start }) => start.getTime() === position);
  const rows = (hour ? [hour] : hours).map(({ country }) => ({
    country,
    visitors: 10,
  }));
  return (
    <section aria-label="Traffic" style={{ maxWidth: 640, padding: 24 }}>
      <button
        style={{ minHeight: 24 }}
        onClick={() => setReplaying(!replaying)}
      >
        Replay
      </button>
      <button style={{ minHeight: 24 }} onClick={() => setResting(!resting)}>
        Rest on Japan
      </button>
      <button style={{ minHeight: 24 }} onClick={() => setDropped(!dropped)}>
        Drop the first hour
      </button>
      <Chart
        ariaLabel="Traffic by hour"
        rows={hours
          .slice(dropped ? 1 : 0)
          .map(row => ({ ...row, visitors: 10 }))}
        x="start"
        timeZone="Europe/Paris"
        link={time}
        series={[
          { id: 'visitors', label: 'Visitors', mark: 'bar', value: 'visitors' },
        ]}
      />
      <div style={{ height: 300 }}>
        <WorldMap
          ariaLabel="Traffic by country"
          rows={rows}
          country="country"
          value="visitors"
          unit="visitors"
          projection="globe"
          height="fill"
          link={place}
          overlay={<Closer />}
        />
      </div>
      <RankedList
        ariaLabel="Traffic ranking"
        rows={rows}
        id="country"
        label="country"
        value="visitors"
        link={place}
      />
    </section>
  );
}

function Closer() {
  const { limit, change } = useWorldMapZoom();
  return (
    <button
      style={{ height: 24 }}
      disabled={limit === 'max'}
      onClick={() => change('in')}
    >
      Closer
    </button>
  );
}

/** A map that its app dresses: its own menu, tooltip and stand-in. */
function Dressed() {
  const [shown, setShown] = useState(true);
  return (
    <section aria-label="Dressed" style={{ maxWidth: 640, padding: 24 }}>
      <button style={{ height: 24 }} onClick={() => setShown(!shown)}>
        Toggle rows
      </button>
      <WorldMap
        ariaLabel="Signups by country"
        rows={shown ? orders : []}
        country="code"
        label="name"
        value="orders"
        unit="signups"
        selected={['IN']}
        tooltipClassName="dressed-tooltip"
        renderMenu={(row, { onClose }) => (
          <button
            style={{ position: 'fixed', inset: '0 auto auto 0' }}
            onClick={onClose}
          >
            Close the menu of {row.name}
          </button>
        )}
        empty={null}
        fallback={location.search === '?list' ? undefined : null}
        overlay={<span>Over the map</span>}
      />
    </section>
  );
}

createRoot(document.getElementById('root')!).render(
  <>
    <Fixture />
    <Traffic />
    <Dressed />
  </>
);
