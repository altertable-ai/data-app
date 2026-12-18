import {
  JourneyCardContent,
  JourneyChart,
  PieCenter,
  PieChart,
} from '@altertable/data-app-react/ui';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';

const parts = [
  { id: 'organic', label: 'Organic', value: 60 },
  { id: 'paid', label: 'Paid', value: 40 },
];

test('a pie center slot replaces or extends the default and receives the formatted total', () => {
  const custom = renderToStaticMarkup(
    <PieChart
      ariaLabel="Visits"
      unit="visits"
      rows={parts}
      id="id"
      label="label"
      value="value"
      center={state =>
        state.active ? (
          <PieCenter {...state} />
        ) : (
          <p>
            <strong>{state.totalText}</strong>
            <span>visits this week</span>
          </p>
        )
      }
    />
  );
  expect(readText(custom)).toContain('100 visits this week');
  const empty = renderToStaticMarkup(
    <PieChart
      ariaLabel="Visits"
      unit="visits"
      rows={parts}
      id="id"
      label="label"
      value="value"
      center={() => null}
    />
  );
  expect(empty).not.toContain('<strong>100</strong>');
});

test('a journey card slot extends each event heading inside its menu button', () => {
  const html = renderToStaticMarkup(
    <JourneyChart
      ariaLabel="Trial"
      unit="users"
      paths={[
        {
          id: 'a',
          steps: [{ event: 'Trial started', property: null }],
          count: 30,
          converted: false,
          truncated: false,
        },
      ]}
      card={step => (
        <>
          <JourneyCardContent step={step} />
          {step.step === 1 && <span>Entry</span>}
        </>
      )}
    />
  );
  expect(readText(html)).toContain(
    'Step 1: Trial started 30 users · 100% Entry'
  );
});

/** The text a reader gets from markup, including screen-reader-only text. */
function readText(html: string) {
  return html
    .replace(/<!-- -->/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');
}
