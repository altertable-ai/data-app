import { Button } from '@altertable/data-app-react';
import {
  Chart,
  RankedList,
  SegmentedControl,
  useChartLink,
  useChartLinkPosition,
  WorldMap,
  WorldMapZoomControls,
  type WorldMapProjection,
} from '@altertable/data-app-react/ui';
import {
  useDeferredValue,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from 'react';

import { useLoading, useRows } from '@/dev/charts/chart-variants.tsx';
import { Example } from '@/dev/charts/examples.tsx';

const hourMs = 3_600_000;
const firstHour = Date.parse('2026-12-20T15:00:00Z');

/** Each country's share of the visitors, and how far its clocks are from UTC. */
const audiences: Record<string, [weight: number, offset: number]> = {
  US: [22, -6],
  FR: [6, 1],
  DE: [5, 1],
  GB: [4, 0],
  IN: [4, 5],
  CN: [3, 8],
  BR: [3, -3],
  NL: [2, 1],
  ES: [2, 1],
  JP: [2, 9],
  AU: [2, 10],
  FI: [1, 2],
  SG: [1, 8],
  CH: [1, 1],
  ID: [1, 7],
  ZA: [1, 2],
  AE: [1, 4],
};

type CountryVisitors = { country: string; visitors: number; before: number };

/** People browse by day, so traffic follows the sun around the world. */
const hours = Array.from({ length: 24 }, (_, index) => {
  const start = new Date(firstHour + index * hourMs);
  const countries = Object.entries(audiences).map(
    ([country, [weight, offset]], place): CountryVisitors => {
      const clock = (start.getUTCHours() + offset + 24) % 24;
      const awake = Math.max(0, Math.sin(((clock - 6) / 17) * Math.PI));
      const wobble = 0.7 + (((index * 7 + place * 13) % 10) / 10) * 0.6;
      return {
        country,
        visitors: Math.round(weight * awake * wobble),
        before: Math.round(weight * awake * 0.85),
      };
    }
  );
  return {
    start,
    countries: countries.filter(({ visitors }) => visitors > 0),
    visitors: countries.reduce((sum, { visitors }) => sum + visitors, 0),
    before: countries.reduce((sum, { before }) => sum + before, 0),
  };
});

const day = Object.keys(audiences)
  .map((country): CountryVisitors => {
    const rows = hours.flatMap(({ countries }) =>
      countries.filter(row => row.country === country)
    );
    return {
      country,
      visitors: rows.reduce((sum, { visitors }) => sum + visitors, 0),
      before: rows.reduce((sum, { before }) => sum + before, 0),
    };
  })
  .toSorted((a, b) => b.visitors - a.visitors);

/** One scale for every hour, so bubbles grow and shrink with traffic. */
const busiest = Math.max(
  ...hours.flatMap(({ countries }) => countries.map(row => row.visitors))
);

const visitorUnit = { one: 'visitor', other: 'visitors' };
const countryNames = new Intl.DisplayNames('en-US', { type: 'region' });

/** The traffic page of a product: a chart of hours over a map of countries
 * beside their ranking. Pointing at an hour, or replaying the day, shows it on
 * the map with its night; pointing at a country in the list lights it there. */
export function TrafficExample() {
  const loading = useLoading();
  const time = useChartLink();
  const country = useChartLink();
  const [timeZone, setTimeZone] = useState('Europe/Paris');
  const [projection, setProjection] = useState<WorldMapProjection>('globe');
  const [selected, setSelected] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const replay = useReplay(hours.length);

  // The chart follows the pointer, and the map catches up.
  const position = useDeferredValue(
    useChartLinkPosition(
      time,
      replay.frame === null ? null : (hours[replay.frame]?.start ?? null)
    )
  );
  const hour = hours.find(({ start }) => start.getTime() === position);
  const countries = useRows(
    (hour?.countries ?? day).toSorted((a, b) => b.visitors - a.visitors)
  );
  const total = countries.reduce((sum, { visitors }) => sum + visitors, 0);
  function filter(row: CountryVisitors) {
    const active = row.country === selected;
    return [
      {
        id: 'filter',
        label: active ? 'Clear the filter' : 'Filter by country',
        onSelect: () => setSelected(active ? null : row.country),
      },
    ];
  }

  const panel = (
    <div className="traffic-panel">
      <div className="traffic-map">
        <WorldMap
          loading={loading}
          ariaLabel="Visitors by country"
          rows={countries}
          country="country"
          value="visitors"
          unit={visitorUnit}
          projection={projection}
          maxValue={hour && busiest}
          daylightAt={hour && new Date(hour.start.getTime() + hourMs / 2)}
          selected={row => row.country === selected}
          itemActions={filter}
          link={country}
          color="var(--atbl-chart-3)"
          height="fill"
          overlay={
            <>
              <div className="traffic-readout">
                <span>
                  {hour ? formatHour(hour.start, timeZone) : 'Whole day'}
                </span>
                <strong>{total}</strong>
                <span>visitors from {countries.length} countries</span>
                <ReplayPlayer
                  replay={replay}
                  moments={hours.map(({ start }) =>
                    formatHour(start, timeZone)
                  )}
                />
              </div>
              <WorldMapZoomControls>
                <Button
                  variant="ghost"
                  size="compact"
                  onClick={() => setExpanded(!expanded)}
                >
                  {expanded ? 'Back to the page' : 'Fill the view'}
                </Button>
              </WorldMapZoomControls>
            </>
          }
        />
      </div>
      <div className="traffic-list">
        <RankedList
          loading={loading}
          ariaLabel="Countries"
          rows={countries}
          id="country"
          label={row => (
            <>
              <span aria-hidden>{flagOf(row.country)} </span>
              {countryNames.of(row.country)}
            </>
          )}
          value="visitors"
          previous="before"
          favorableDirection="up"
          headings={{ label: 'Country', value: 'Visitors' }}
          unit={visitorUnit}
          selected={row => row.country === selected}
          itemActions={filter}
          link={country}
          color="var(--atbl-chart-3)"
        />
      </div>
    </div>
  );

  return (
    <Example
      title="A day of traffic"
      component="WorldMap"
      description="Point at an hour or replay the day to move the map and its night. Point at a country in the list to light it."
      span={2}
    >
      <style>{trafficStyles}</style>
      <div className="traffic-controls">
        <SegmentedControl
          label="Time zone"
          value={timeZone}
          onChange={setTimeZone}
          options={[
            { id: 'UTC', label: 'UTC' },
            { id: 'Europe/Paris', label: 'Paris' },
            { id: 'America/New_York', label: 'New York' },
            { id: 'Asia/Kolkata', label: 'Kolkata' },
          ]}
        />
        <SegmentedControl
          label="Projection"
          value={projection}
          onChange={value => setProjection(value === 'flat' ? 'flat' : 'globe')}
          options={[
            { id: 'flat', label: 'Map' },
            { id: 'globe', label: 'Globe' },
          ]}
        />
      </div>
      <Chart
        loading={loading}
        ariaLabel="Visitors by hour"
        rows={useRows(hours)}
        x="start"
        timeZone={timeZone}
        height={150}
        link={time}
        comparisonLabel="Prior day"
        series={[
          {
            id: 'visitors',
            label: 'Visitors',
            mark: 'bar',
            value: 'visitors',
            previous: 'before',
            color: 'var(--atbl-chart-3)',
          },
        ]}
      />
      {expanded ? (
        <ExpandedPanel onClose={() => setExpanded(false)}>
          {panel}
        </ExpandedPanel>
      ) : (
        panel
      )}
    </Example>
  );
}

function formatHour(time: Date, timeZone: string) {
  return time.toLocaleString('en-US', {
    timeZone,
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
}

/** A country's flag, from the letters of its code. */
function flagOf(code: string) {
  return String.fromCodePoint(
    ...Array.from(code, letter => 0x1f1a5 + letter.charCodeAt(0))
  );
}

type ExpandedPanelProps = { onClose: () => void; children: ReactNode };

function ExpandedPanel({ onClose, children }: ExpandedPanelProps) {
  const dialog = useRef<ComponentRef<'dialog'>>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog
      ref={dialog}
      aria-label="Visitors by country"
      className="traffic-dialog"
      onClose={onClose}
    >
      {children}
    </dialog>
  );
}

type Replay = {
  /** The frame on show, or `null` when there is no replay. */
  frame: number | null;
  playing: boolean;
};

const stopped: Replay = { frame: null, playing: false };

/** Steps through frames once, then goes back to showing none. */
function useReplay(frames: number) {
  const [{ frame, playing }, setReplay] = useState(stopped);
  useEffect(() => {
    if (frame === null || !playing) return;
    const next = frame + 1;
    const timeout = setTimeout(
      () => setReplay(next < frames ? { frame: next, playing } : stopped),
      500
    );
    return () => clearTimeout(timeout);
  }, [frame, playing, frames]);
  return {
    frame,
    playing,
    toggle: () => setReplay({ frame: frame ?? 0, playing: !playing }),
    seek: (next: number) => setReplay({ frame: next, playing: false }),
    stop: () => setReplay(stopped),
  };
}

type ReplayPlayerProps = {
  replay: ReturnType<typeof useReplay>;
  /** When each frame was, in order. */
  moments: string[];
};

function ReplayPlayer({ replay, moments }: ReplayPlayerProps) {
  const { frame, playing, toggle, seek, stop } = replay;
  return (
    <div className="traffic-replay">
      <Button size="compact" onClick={toggle}>
        {playing ? 'Pause' : frame === null ? 'Replay' : 'Play'}
      </Button>
      {frame !== null && (
        <>
          <input
            type="range"
            aria-label="Moment on the map"
            aria-valuetext={moments[frame]}
            min={0}
            max={moments.length - 1}
            value={frame}
            onChange={event => seek(event.currentTarget.valueAsNumber)}
          />
          <Button size="compact" variant="ghost" onClick={stop}>
            Stop
          </Button>
        </>
      )}
    </div>
  );
}

const trafficStyles = `
  .traffic-controls { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; }
  .traffic-panel { container-type: inline-size; display: flex; flex-wrap: wrap; height: 520px; gap: 16px; }
  .traffic-map { flex: 1 1 420px; min-width: 0; height: 100%; }
  .traffic-list { flex: 0 1 300px; height: 100%; overflow: auto; }
  .traffic-readout { position: absolute; left: 8px; bottom: 8px; display: grid; gap: 4px; font-variant-numeric: tabular-nums; }
  .traffic-readout strong { font-size: 32px; line-height: 1; }
  .traffic-replay { display: flex; align-items: center; gap: 8px; }
  .traffic-dialog { box-sizing: border-box; width: 100vw; height: 100dvh; max-width: none; max-height: none; border: 0; background: var(--atbl-surface); color: var(--atbl-text); }
  .traffic-dialog .traffic-panel { height: 100%; }
  @media (max-width: 800px) {
    .traffic-panel, .traffic-dialog .traffic-panel { height: auto; }
    .traffic-map { flex-basis: 100%; height: 420px; }
    .traffic-list { flex-basis: 100%; height: 320px; }
    .traffic-readout { top: 0; bottom: auto; }
  }
`;
