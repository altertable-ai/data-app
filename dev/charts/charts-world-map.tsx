import { Button } from '@altertable/data-app-react';
import { WorldMap } from '@altertable/data-app-react/ui';
import { useState } from 'react';

import { useLoading, useRows } from '@/dev/charts/chart-variants.tsx';
import { Example } from '@/dev/charts/examples.tsx';

/** Visitors by country, with Europe crowded enough to share bubbles. */
const visitors = Object.entries({
  US: 48_200,
  GB: 21_400,
  DE: 18_900,
  FR: 17_600,
  IN: 15_300,
  CA: 9800,
  BR: 8700,
  NL: 7900,
  AU: 6400,
  JP: 6100,
  ES: 5800,
  IT: 5200,
  SE: 4100,
  PL: 3900,
  SG: 3400,
  CH: 3100,
  BE: 2700,
  MX: 2600,
  KR: 2400,
  ID: 2200,
  ZA: 1900,
  PT: 1700,
  NG: 1500,
  TR: 1400,
  AR: 1300,
  AE: 1100,
  NO: 980,
  IE: 940,
  KE: 610,
  EG: 540,
  CL: 480,
  NZ: 420,
  IS: 35,
}).map(([country, count]) => ({ country, visitors: count }));

const arrivals = [
  { id: 'a', country: 'US' },
  { id: 'b', country: 'JP' },
  { id: 'c', country: 'BR' },
  { id: 'd', country: 'US' },
];

export function WorldMapExample() {
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <Example
      title="WorldMap"
      component="WorldMap"
      description="Press a country to select it. Crowded countries share a bubble until you zoom in."
      span={2}
    >
      <WorldMap
        loading={useLoading()}
        ariaLabel="Visitors by country"
        rows={useRows(visitors)}
        country="country"
        value="visitors"
        unit={{ one: 'visitor', other: 'visitors' }}
        selected={row => row.country === selected}
        itemActions={row => [
          {
            id: 'filter',
            label: row.country === selected ? 'Clear the filter' : 'Filter',
            onSelect: () =>
              setSelected(row.country === selected ? null : row.country),
          },
        ]}
      />
    </Example>
  );
}

const morning = new Date('2026-12-17T09:00:00Z');

export function GlobeExample() {
  const [projection, setProjection] = useState<'flat' | 'globe'>('globe');
  return (
    <Example
      title="A live globe"
      component="WorldMap"
      description="Drag to turn it. Night shades the world at 09:00 UTC, and visitors pulse as they arrive."
      span={2}
    >
      <Button
        onClick={() => setProjection(projection === 'globe' ? 'flat' : 'globe')}
      >
        {projection === 'globe' ? 'Lay it flat' : 'Show the globe'}
      </Button>
      <WorldMap
        loading={useLoading()}
        ariaLabel="Live visitors by country"
        rows={useRows(visitors)}
        country="country"
        value="visitors"
        unit={{ one: 'visitor', other: 'visitors' }}
        projection={projection}
        daylightAt={morning}
        pulses={arrivals}
        color="var(--atbl-chart-3)"
        height={440}
      />
    </Example>
  );
}
