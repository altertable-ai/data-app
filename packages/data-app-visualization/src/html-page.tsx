import { createRoot } from 'react-dom/client';

import type { parseVisualization } from './spec.ts';
import { Visualization } from './Visualization.tsx';
import { VisualizationProvider } from './VisualizationProvider.tsx';

export type HtmlRequest = ReturnType<typeof parseVisualization> & {
  title?: string;
  width: number;
  padding: number;
  theme: 'light' | 'dark';
};

/** Declared in html-page.html, with the request from `html.ts`. */
declare const VISUALIZATION_REQUEST: HtmlRequest;

// A crash also ends the wait, so a capture fails at once with the error instead of
// timing out. Browser notices, such as resize loops, carry no error.
window.addEventListener('error', ({ error }) => {
  if (error) {
    finish();
  }
});

const { spec, rows, title, width, padding, theme } = VISUALIZATION_REQUEST;
document.documentElement.dataset.atblTheme = theme;
document.body.style.padding = `${padding}px`;
const main = document.createElement('main');
document.body.append(main);
const root = createRoot(main);

draw(width - 2 * padding, () => {
  // The padding holds small overhangs, such as the last point's marker.
  if (main.scrollWidth > main.clientWidth + padding) {
    draw(main.scrollWidth, finish);
  } else {
    finish();
  }
});

function draw(contentWidth: number, onReady: () => void) {
  main.style.width = `${contentWidth}px`;
  root.render(
    <VisualizationProvider mode="static" onReady={onReady}>
      {title && <h1>{title}</h1>}
      <Visualization
        spec={spec}
        rows={rows}
        ariaLabel={title || 'Visualization'}
      />
    </VisualizationProvider>
  );
}

function finish() {
  Object.assign(window, { __altertableScreenshotReady: true });
}
