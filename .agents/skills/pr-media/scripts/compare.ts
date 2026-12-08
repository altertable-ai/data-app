import { join } from 'node:path';

import type { Browser } from 'playwright';

// Times are seconds from the start of the raw recording.
export type Note = { at: number; text: string };

export type Recording = {
  path: string;
  loaded: number;
  ended: number;
  notes: Note[];
};

export type Side = { label: string; recording: Recording };

// Layout is in CSS pixels. The frame renders at DENSITY device pixels per CSS
// pixel, so its text stays sharp in the video.
type Layout = {
  width: number;
  height: number;
  pane: { width: number; height: number; top: number; lefts: [number, number] };
};

// A note shown over one side from `from` until `until`, or to the end.
type NoteLayer = { side: number; text: string; from: number; until?: number };

const DENSITY = 2;
const MAX_WIDTH = 1280;
const PADDING = 12;
const GAP = 16;
const HEADER = 30;
const RADIUS = 8;
const FPS = 30;

function layoutFor(viewport: { width: number; height: number }): Layout {
  const width = Math.min(
    Math.floor(viewport.width / DENSITY),
    Math.floor((MAX_WIDTH - 2 * PADDING - GAP) / 2)
  );
  const pane = {
    width,
    height: Math.round((viewport.height * width) / viewport.width),
    top: HEADER,
  };
  return {
    width: 2 * PADDING + GAP + 2 * pane.width,
    height: pane.top + pane.height + PADDING,
    pane: { ...pane, lefts: [PADDING, PADDING + pane.width + GAP] },
  };
}

function escape(text: string) {
  return text.replace(
    /[&<>"]/g,
    char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]!
  );
}

function noteLayers(sides: [Side, Side]): NoteLayer[] {
  return sides.flatMap(({ recording }, side) =>
    recording.notes.map((note, index, notes) => ({
      side,
      text: note.text,
      from: note.at,
      until: notes[index + 1]?.at,
    }))
  );
}

// One page draws the frame, with transparent holes where the videos show
// through. Each note renders alone on a transparent layer.
function frameHtml(layout: Layout, sides: [Side, Side], theme: string) {
  const { pane } = layout;
  function left(index: number) {
    return `--left: ${pane.lefts[index]}px`;
  }
  const holes = sides
    .map((_, index) => `<rect class="hole" style="${left(index)}"/>`)
    .join('');
  const borders = sides
    .map((_, index) => `<rect class="border" style="${left(index)}"/>`)
    .join('');
  const headers = sides
    .map(
      (side, index) => `
      <div class="header" style="${left(index)}">
        <span class="label">${escape(side.label)}</span>
        <span class="note" data-side="${index}"></span>
      </div>`
    )
    .join('');
  return `<!doctype html>
<html class="${theme}">
<style>
  :root {
    --width: ${layout.width}px; --height: ${layout.height}px;
    --pane-width: ${pane.width}px; --pane-height: ${pane.height}px; --pane-top: ${pane.top}px;
    --radius: ${RADIUS}px;
    --canvas: #ececee; --border: rgb(0 0 0 / 0.14); --muted: #85858d;
  }
  .dark { --canvas: #121214; --border: rgb(255 255 255 / 0.12); --muted: #7c7c84; }
  html, body { margin: 0; background: transparent; }
  body { width: var(--width); height: var(--height); position: relative; overflow: hidden;
    font: 500 11px/1 -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif;
    color: var(--muted); }
  svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .hole { x: var(--left); y: var(--pane-top); width: var(--pane-width); height: var(--pane-height);
    rx: var(--radius); fill: black; }
  /* A one-device-pixel hairline just inside each hole. */
  .border { x: calc(var(--left) + 0.25px); y: calc(var(--pane-top) + 0.25px);
    width: calc(var(--pane-width) - 0.5px); height: calc(var(--pane-height) - 0.5px);
    rx: calc(var(--radius) - 0.25px); fill: none; stroke: var(--border); stroke-width: 0.5px; }
  .header { position: absolute; top: 0; left: var(--left); width: var(--pane-width); height: var(--pane-top);
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    padding: 0 calc(var(--radius) / 2) 1px; box-sizing: border-box; letter-spacing: 0.01em; }
  .note { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-variant-numeric: tabular-nums; }
  [data-layer="note"] svg, [data-layer="note"] .label { visibility: hidden; }
</style>
<body data-layer="frame">
  <svg>
    <defs><mask id="holes"><rect width="100%" height="100%" fill="white"/>${holes}</mask></defs>
    <rect width="100%" height="100%" fill="var(--canvas)" mask="url(#holes)"/>
    ${borders}
  </svg>
  ${headers}
</body>
</html>`;
}

async function renderLayers(
  browser: Browser,
  html: string,
  layout: Layout,
  notes: NoteLayer[],
  dir: string
) {
  const page = await browser.newPage({
    viewport: { width: layout.width, height: layout.height },
    deviceScaleFactor: DENSITY,
  });
  try {
    await page.setContent(html);
    const frame = join(dir, 'frame.png');
    await page.screenshot({ path: frame, omitBackground: true });
    const notePaths: string[] = [];
    for (const [index, note] of notes.entries()) {
      await page.evaluate(({ side, text }) => {
        document.body.dataset.layer = 'note';
        for (const element of document.querySelectorAll<HTMLElement>('.note')) {
          element.textContent =
            element.dataset.side === String(side) ? text : '';
        }
      }, note);
      const path = join(dir, `note-${index}.png`);
      await page.screenshot({ path, omitBackground: true });
      notePaths.push(path);
    }
    return { frame, notes: notePaths };
  } finally {
    await page.close();
  }
}

// Plays both recordings side by side from the start, so differences in load
// and interaction speed show. The side that finishes first holds its last
// frame. Notes from the steps appear beside each side's label.
export async function composeComparison(
  browser: Browser,
  options: {
    ffmpeg: string;
    sides: [Side, Side];
    viewport: { width: number; height: number };
    theme: 'light' | 'dark';
    workDir: string;
    target: string;
  }
) {
  const { sides } = options;
  const layout = layoutFor(options.viewport);
  const notes = noteLayers(sides);
  const layers = await renderLayers(
    browser,
    frameHtml(layout, sides, options.theme),
    layout,
    notes,
    options.workDir
  );
  const duration = Math.max(...sides.map(({ recording }) => recording.ended));
  const pane = {
    width: layout.pane.width * DENSITY,
    height: layout.pane.height * DENSITY,
    top: layout.pane.top * DENSITY,
    lefts: layout.pane.lefts.map(left => left * DENSITY),
  };
  // Inputs: 0–1 recordings, 2 frame, 3… notes.
  const filter = [
    `color=c=black:s=${layout.width * DENSITY}x${layout.height * DENSITY}:r=${FPS}:d=${duration.toFixed(2)}[base]`,
    ...sides.map(
      (_, index) =>
        `[${index}:v]fps=${FPS},scale=${pane.width}:${pane.height},tpad=stop_mode=clone:stop_duration=${duration.toFixed(2)},setpts=PTS-STARTPTS[v${index}]`
    ),
    `[base][v0]overlay=${pane.lefts[0]}:${pane.top}[s0]`,
    `[s0][v1]overlay=${pane.lefts[1]}:${pane.top}[s1]`,
    `[s1][2:v]overlay=0:0[l0]`,
    ...notes.map(({ from, until }, index) => {
      const enable =
        until === undefined
          ? `gte(t,${from.toFixed(2)})`
          : `between(t,${from.toFixed(2)},${until.toFixed(2)})`;
      return `[l${index}][${index + 3}:v]overlay=0:0:enable='${enable}'[l${index + 1}]`;
    }),
  ].join(';');
  const result = Bun.spawnSync([
    options.ffmpeg,
    '-y',
    '-loglevel',
    'error',
    ...sides.flatMap(({ recording }) => ['-i', recording.path]),
    ...[layers.frame, ...layers.notes].flatMap(path => [
      '-loop',
      '1',
      '-i',
      path,
    ]),
    '-filter_complex',
    filter,
    '-map',
    `[l${notes.length}]`,
    '-t',
    duration.toFixed(2),
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '24',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    '-an',
    options.target,
  ]);
  if (result.exitCode !== 0) {
    throw new Error(`ffmpeg failed: ${result.stderr.toString().trim()}`);
  }
  return options.target;
}
