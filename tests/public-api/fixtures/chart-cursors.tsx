import {
  BarChart,
  LineChart,
  AreaChart,
  ComposedChart,
  useChartCursorGroup,
  injectDataAppStyles,
  type ChartCursorGroup,
} from '@altertable/data-app-react/ui';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';

injectDataAppStyles();
const items = [0, 1, 2].map(index => ({
  id: String(index),
  label: `Minute ${index}`,
  time: Date.UTC(2026, 0, 1, 12, index),
  value: 10 + index,
}));
const data = items.map(item => ({
  when: new Date(item.time).toISOString(),
  value: item.value,
}));

function Example() {
  const group = useChartCursorGroup();
  const independent = useChartCursorGroup();
  const [showSource, setShowSource] = useState(true);
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState('none');
  return (
    <>
      <button onClick={() => setShowSource(false)}>Remove source</button>
      <button onClick={() => setRevision(value => value + 1)}>
        Refresh dashboard {revision}
      </button>

      <div
        style={{
          display: 'grid',
          // Two 360px charts side by side; one column when the page is narrower.
          gridTemplateColumns: 'repeat(auto-fill, min(360px, 100%))',
          maxWidth: 744,
          gap: 24,
        }}
      >
        <IndependentPeer cursorGroup={independent} />
        {showSource && (
          <BarChart
            cursorGroup={group}
            items={items}
            unit="requests"
            ariaLabel="Linked bar"
          />
        )}
        <LineChart
          cursorGroup={group}
          items={items}
          unit="requests"
          ariaLabel="Linked line"
        />
        <AreaChart
          cursorGroup={group}
          items={items}
          unit="requests"
          ariaLabel="Linked area"
        />
        <ComposedChart
          cursorGroup={group}
          data={data}
          ariaLabel="Linked composed"
          height={220}
        >
          <ComposedChart.XAxis dataKey="when" />
          <ComposedChart.YAxis />
          <ComposedChart.Line dataKey="value" />
          <ComposedChart.Tooltip />
        </ComposedChart>
        <LineChart items={items} unit="requests" ariaLabel="Opted out" />
        <ComposedChart
          cursorGroup={group}
          data={items}
          ariaLabel="Numeric composed"
          height={220}
        >
          <ComposedChart.XAxis
            xAxisId="date"
            dataKey="time"
            type="number"
            scale="time"
            domain={['dataMin', 'dataMax']}
            tickFormatter={value =>
              String(new Date(Number(value)).getUTCMinutes())
            }
          />
          <ComposedChart.YAxis yAxisId="measure" />
          <ComposedChart.Area
            xAxisId="date"
            yAxisId="measure"
            dataKey="value"
          />
          <ComposedChart.Tooltip axisId="date" />
        </ComposedChart>
        <AreaChart
          cursorGroup={group}
          items={items.filter(item => item.id !== '1')}
          unit="requests"
          ariaLabel="Missing timestamp"
        />

        <BarChart
          cursorGroup={independent}
          items={items}
          unit="requests"
          ariaLabel="Independent group"
        />
      </div>

      <BarChart items={items} unit="requests" ariaLabel="Outside group" />
      {new URLSearchParams(location.search).has('long') && (
        <div style={{ width: 'min(360px, 100%)' }}>
          <LineChart
            ariaLabel="Long line"
            items={Array.from({ length: 2000 }, (_, index) => ({
              id: String(index),
              label: `Minute ${index}`,
              value: index % 7,
            }))}
            unit="requests"
          />
          <BarChart
            ariaLabel="Long bars"
            items={Array.from({ length: 2000 }, (_, index) => ({
              id: String(index),
              label: `Minute ${index}`,
              time: Date.UTC(2026, 0, 1) + index * 60_000,
              value: 1 + (index % 7),
            }))}
            unit="requests"
          />
        </div>
      )}
      {new URLSearchParams(location.search).has('daily') && (
        <div style={{ width: 900 }}>
          <LineChart
            ariaLabel="Daily line"
            items={Array.from({ length: 30 }, (_, index) => ({
              id: String(index),
              label: `Day ${index}`,
              time: Date.UTC(2026, 0, 1 + index),
              value: index,
            }))}
            unit="requests"
            itemActions={() => [
              { id: 'inspect', label: 'Inspect', onSelect() {} },
            ]}
          />
        </div>
      )}
      {new URLSearchParams(location.search).has('actions') && (
        <>
          <output aria-label="Selected sample">{selected}</output>
          <LineChart
            ariaLabel="Action line"
            items={items.map((item, index) => ({
              ...item,
              value: index === 1 ? 100 : 0,
            }))}
            unit="requests"
            itemActions={item => [
              {
                id: 'inspect',
                label: 'Inspect',
                onSelect: () => setSelected(`line: ${item.label}`),
              },
            ]}
          />
          <AreaChart
            ariaLabel="Action area"
            items={items.map((item, index) => ({
              ...item,
              value: index === 1 ? 100 : 0,
            }))}
            unit="requests"
            itemActions={item => [
              {
                id: 'inspect',
                label: 'Inspect',
                onSelect: () => setSelected(`area: ${item.label}`),
              },
            ]}
          />
        </>
      )}
    </>
  );
}

type IndependentPeerProps = { cursorGroup: ChartCursorGroup };

function IndependentPeer({ cursorGroup }: IndependentPeerProps) {
  return (
    <LineChart
      cursorGroup={cursorGroup}
      items={items}
      unit="requests"
      ariaLabel="Independent peer"
    />
  );
}
createRoot(document.getElementById('root')!).render(<Example />);
