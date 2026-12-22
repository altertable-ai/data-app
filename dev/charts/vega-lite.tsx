import { Stack } from '@altertable/data-app-react';
import { DataWidget, injectDataAppStyles } from '@altertable/data-app-react/ui';
import { Visualization } from '@altertable/data-app-visualization';
import {
  parseVegaLite,
  parseVegaLiteSpec,
} from '@altertable/data-app-visualization/vega-lite';
import { applyAppearance } from '@altertable/data-app/appearance';
import { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';

import { vegaLiteExamples } from '@/dev/charts/vega-lite-specs';

injectDataAppStyles();
applyAppearance({
  theme: location.search === '?dark' ? 'dark' : 'light',
});

const styles = `
.example { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)) minmax(0, 1.5fr); gap: 24px; }
.example > section { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.example h4 { margin: 0; color: var(--atbl-muted); font-size: 12px; font-weight: 500; }
.example pre, .example textarea { box-sizing: border-box; width: 100%; margin: 0; padding: 12px; border: 1px solid var(--atbl-border); border-radius: 6px; background: transparent; color: inherit; font: 12px/1.5 ui-monospace, monospace; }
.example pre { overflow-x: auto; }
.example .ignored { margin: 0; color: var(--atbl-muted); font-size: 12px; }
.example .problem { white-space: pre-wrap; }
.example textarea { flex: 1; min-height: 320px; resize: vertical; white-space: pre; }
.example .rows { max-height: 220px; overflow: auto; }
.example table { width: 100%; border-collapse: collapse; font: 12px/1.5 ui-monospace, monospace; }
.example :is(th, td) { padding: 3px 12px 3px 0; text-align: left; white-space: nowrap; font-weight: 400; }
.example th { position: sticky; top: 0; background: var(--atbl-surface); color: var(--atbl-muted); }
.example [data-type='number'] { text-align: right; }
@media (max-width: 1000px) { .example { grid-template-columns: minmax(0, 1fr); } }
`;

type ExampleProps = (typeof vegaLiteExamples)[number];

/** One query's rows and the Vega-Lite spec to edit, with the chart they give
 * or the reasons they give none. */
function Example({ title, question, sql, rows, spec }: ExampleProps) {
  const [text, setText] = useState(() => JSON.stringify(spec, null, 2));
  const result = useMemo(() => {
    try {
      const checked = parseVegaLiteSpec(JSON.parse(text));
      return {
        ignored: checked.ignored,
        visualization: parseVegaLite({ spec: checked.spec, rows }),
      };
    } catch (error) {
      return { problem: error instanceof Error ? error.message : 'Failed' };
    }
  }, [text, rows]);
  const columns = Object.keys(rows[0] ?? {});
  return (
    <DataWidget title={title} description={question}>
      <div className="example">
        <section>
          <h4>SQL query</h4>
          <pre>{sql}</pre>
          <h4>{rows.length} rows returned</h4>
          {/* The rows scroll, so the keyboard can reach them. */}
          <section
            className="rows"
            aria-label={`${title} rows`}
            // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Scrollable regions need a tab stop.
            tabIndex={0}
          >
            <table>
              <thead>
                <tr>
                  {columns.map(column => (
                    <th key={column} data-type={typeof rows[0]?.[column]}>
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={index}>
                    {columns.map(column => (
                      <td key={column} data-type={typeof row[column]}>
                        {row[column] ?? 'null'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </section>
        <section>
          <h4>Vega-Lite spec (editable)</h4>
          <textarea
            aria-label={`${title} spec`}
            spellCheck={false}
            value={text}
            onChange={event => setText(event.target.value)}
          />
        </section>
        <section>
          <h4>{result.visualization ? 'Chart' : 'Error'}</h4>
          {result.visualization ? (
            <Visualization {...result.visualization} ariaLabel={title} />
          ) : (
            <pre className="problem">{result.problem}</pre>
          )}
          {result.ignored && result.ignored.length > 0 && (
            <p className="ignored">Ignored: {result.ignored.join(', ')}</p>
          )}
        </section>
      </div>
    </DataWidget>
  );
}

createRoot(document.getElementById('root')!).render(
  <>
    <style>{styles}</style>
    <Stack>
      {vegaLiteExamples.map(example => (
        <Example key={example.title} {...example} />
      ))}
    </Stack>
  </>
);
