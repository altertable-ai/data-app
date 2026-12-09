import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

import { chromium, type CDPSession, type Page } from 'playwright';

import {
  formatSummary,
  summarize,
  type PerfRun,
  type PerfSummary,
} from '@/scripts/perf.lib';

const { values: options } = parseArgs({
  options: {
    runs: { type: 'string', default: '5' },
    cpu: { type: 'string', default: '4' },
    samples: { type: 'string', default: '2160' },
    url: { type: 'string' },
    baseline: { type: 'string' },
    output: { type: 'string' },
  },
});
const runs = Number(options.runs);
const cpuSlowdown = Number(options.cpu);
const port = 27618;
const charts = [
  ...[1, 2, 3, 4].map(index => `Hourly requests ${index}`),
  ...[1, 2, 3, 4].map(index => `Hourly jobs ${index}`),
  'Queries and storage by account',
];
// Each sweep crosses these charts left to right, as a reader scanning values.
const sweptCharts = ['Hourly requests 1', 'Hourly jobs 1'];
const movesPerChart = 40;

async function startServer() {
  const server = Bun.spawn([process.execPath, 'dev/server.ts'], {
    env: { ...process.env, DATA_APP_GALLERY_PORT: String(port) },
    stdout: 'ignore',
    stderr: 'inherit',
  });
  const url = `http://127.0.0.1:${port}/heavy-charts`;
  for (let attempt = 0; attempt < 120; attempt++) {
    const ready = await fetch(url).then(
      response => response.ok,
      () => false
    );
    if (ready) return { server, url };
    await Bun.sleep(500);
  }
  server.kill();
  throw new Error(`${url} did not respond; run \`bun run setup\` first.`);
}

async function mainThreadTotals(session: CDPSession) {
  const { metrics } = await session.send('Performance.getMetrics');
  function seconds(name: string) {
    return metrics.find(metric => metric.name === name)?.value ?? 0;
  }
  return {
    task: seconds('TaskDuration') * 1000,
    script: seconds('ScriptDuration') * 1000,
  };
}

async function measure(page: Page, url: string): Promise<PerfRun> {
  const session = await page.context().newCDPSession(page);
  await session.send('Performance.enable');
  await session.send('Emulation.setCPUThrottlingRate', { rate: cpuSlowdown });
  await page.addInitScript(() => {
    const durations: number[] = [];
    Object.assign(window, { pointerEventDurations: durations });
    new PerformanceObserver(list => {
      for (const entry of list.getEntries())
        if (entry.name.startsWith('pointer') || entry.name.startsWith('mouse'))
          durations.push(entry.duration);
    }).observe({
      type: 'event',
      durationThreshold: 16,
    } as PerformanceObserverInit);
  });

  const started = performance.now();
  await page.goto(`${url}?samples=${options.samples}`);
  for (const chart of charts) await page.getByLabel(chart).first().waitFor();
  await page.evaluate(
    () => new Promise(resolve => requestAnimationFrame(resolve))
  );
  const loadWall = performance.now() - started;
  const loaded = await mainThreadTotals(session);
  const elements = await page.evaluate(
    () => document.querySelectorAll('*').length
  );

  for (const chart of sweptCharts) {
    const section = page.getByLabel(chart).first();
    await section.scrollIntoViewIfNeeded();
    const box = await section.boundingBox();
    if (!box) throw new Error(`${chart} has no layout box`);
    const y = box.y + box.height / 2;
    for (let move = 0; move <= movesPerChart; move++)
      await page.mouse.move(box.x + (box.width * move) / movesPerChart, y);
  }
  await page.evaluate(
    () => new Promise(resolve => requestAnimationFrame(resolve))
  );
  const swept = await mainThreadTotals(session);
  const durations = await page.evaluate(
    () =>
      (window as unknown as { pointerEventDurations: number[] })
        .pointerEventDurations
  );
  await session.detach();

  return {
    loadWall,
    loadTask: loaded.task,
    loadScript: loaded.script,
    elements,
    hoverTask: swept.task - loaded.task,
    hoverScript: swept.script - loaded.script,
    hoverLongestEvent: Math.max(0, ...durations),
  };
}

const started = options.url ? undefined : await startServer();
const url = options.url ?? started?.url ?? '';
const browser = await chromium.launch();
const results: PerfRun[] = [];
try {
  // One unmeasured run warms the server's bundle and the browser's caches.
  for (let run = 0; run <= runs; run++) {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
    });
    const result = await measure(page, url);
    await page.close();
    if (run > 0) {
      results.push(result);
      console.error(`run ${run}/${runs} done`);
    }
  }
} finally {
  await browser.close();
  started?.server.kill();
}

const summary = summarize(results);
if (options.output)
  writeFileSync(options.output, `${JSON.stringify(summary, null, 2)}\n`);
const baseline = options.baseline
  ? (JSON.parse(readFileSync(options.baseline, 'utf8')) as PerfSummary)
  : undefined;
console.info(
  `Heavy charts: ${options.samples} samples × 9 charts, CPU ${cpuSlowdown}× slower, median of ${runs} runs\n`
);
console.info(formatSummary(summary, baseline));
