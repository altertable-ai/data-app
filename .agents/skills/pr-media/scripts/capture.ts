#!/usr/bin/env bun
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { type Browser, type Locator, type Page, chromium } from 'playwright';

import {
  type Note,
  type Recording,
  composeComparison,
} from '@/.agents/skills/pr-media/scripts/compare';

const USAGE = `Usage: bun .agents/skills/pr-media/scripts/capture.ts --url URL [options]

Captures PR screenshots (PNG) and an optional screencast (MP4) with Playwright.
Prints {"files": [...]} as JSON.

  --url URL             Page to open (required)
  --name NAME           Base file name; prefixes every shot (default: capture)
  --out DIR             Output folder (default: the Git dir's pr-media/, else ./pr-media)
  --steps FILE          Module: export default async ({ page, shot, click, type, pause, note }) => {};
                        shot() saves NAME.png, shot("open") saves NAME-open.png. click(locator),
                        type(locator, text), and pause(ms) act at a person's pace in a video.
                        note(text) shows text beside that side's label in a compare video,
                        from that moment until the next note.
  --video               Record the session as NAME.mp4 with a visible cursor, trimmed to start
                        after the page loads
  --before              Also capture before-NAME files: switch this checkout to the merge base
                        with --base, capture, then switch back, keeping uncommitted changes.
                        The server must serve this checkout and reload changed files.
                        With --video, writes one compare-NAME.mp4 instead: both sessions side
                        by side, from navigation, after a warm-up load of each side.
  --base REF            Branch the PR merges into (default: origin/main)
  --settle MS           Wait after each checkout switch, for servers that rebuild
                        before serving the switched files (default: 1500)
  --viewport WxH        Viewport in CSS pixels (default: 1440x900)
  --scale N             Screenshot device scale factor (default: 1)
  --theme light|dark    Emulated color scheme (default: light)
  --full-page           Capture the full scrollable page
  --storage-state FILE  Playwright storage state for signed-in pages`;

const FILE_NAME = /^[\w.-]+$/;
// Lets the dev server's file watcher see the switched files before the next load.
const DEFAULT_SETTLE_MS = 1500;
const SERVER_TIMEOUT_MS = 30_000;
const OPENING_HOLD_MS = 1000;
const CLOSING_HOLD_MS = 1500;
const DEFAULT_PAUSE_MS = 800;
const HOVER_MS = 250;
const AFTER_CLICK_MS = 700;
const KEYSTROKE_MS = 70;
const MOVE_FRAME_MS = 16;
const CURSOR_ID = 'pr-media-cursor';

const CURSOR_SCRIPT = `(function showCursor() {
  const cursor = document.createElement('div');
  cursor.id = '${CURSOR_ID}';
  cursor.innerHTML = '<svg width="20" height="24" viewBox="0 0 20 24"><path d="M1 1v19l5-5 4 8 3-1.5-4-8h7z" fill="black" stroke="white" stroke-width="1.5" stroke-linejoin="round"/></svg>';
  cursor.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;display:none;transition:scale 100ms;transform-origin:1px 1px';
  function attach() {
    document.documentElement.append(cursor);
  }
  if (document.documentElement) attach();
  else document.addEventListener('DOMContentLoaded', attach);
  addEventListener('mousemove', function follow(event) {
    cursor.style.display = 'block';
    cursor.style.translate = event.clientX + 'px ' + event.clientY + 'px';
  }, true);
  addEventListener('mousedown', () => (cursor.style.scale = '0.85'), true);
  addEventListener('mouseup', () => (cursor.style.scale = '1'), true);
})();`;

type Actions = {
  click: (target: Locator) => Promise<void>;
  type: (target: Locator, text: string) => Promise<void>;
  pause: (ms?: number) => Promise<void>;
};

type Steps = (
  context: {
    page: Page;
    shot: (suffix?: string) => Promise<void>;
    note: (text: string) => void;
  } & Actions
) => Promise<void>;

type Capture = {
  url: string;
  outDir: string;
  steps?: Steps;
  viewport: { width: number; height: number };
  scale: number;
  theme: 'light' | 'dark';
  fullPage: boolean;
  storageState?: string;
  warmUp: boolean;
};

type Captured = { files: string[]; recording?: Recording };

class UsageError extends Error {}

function easeInOut(progress: number) {
  return progress < 0.5
    ? 2 * progress * progress
    : 1 - (-2 * progress + 2) ** 2 / 2;
}

// Without a video, actions run at full speed. With one, they move the mouse
// along an eased path, hover before clicking, replace a field's text key by
// key, and wait for the result, so viewers can follow each step.
function createActions(
  page: Page,
  paced: boolean,
  viewport: Capture['viewport']
): Actions {
  let mouse = { x: viewport.width / 2, y: viewport.height / 2 };
  async function pause(ms = DEFAULT_PAUSE_MS) {
    if (paced) await page.waitForTimeout(ms);
  }
  async function moveTo(target: Locator) {
    await target.scrollIntoViewIfNeeded();
    const box = await target.boundingBox();
    if (!box) throw new Error(`${target.toString()} is not visible.`);
    const from = mouse;
    const to = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    const frames = Math.min(45, Math.max(15, Math.round(distance / 20)));
    for (let frame = 1; frame <= frames; frame++) {
      const progress = easeInOut(frame / frames);
      await page.mouse.move(
        from.x + (to.x - from.x) * progress,
        from.y + (to.y - from.y) * progress
      );
      await page.waitForTimeout(MOVE_FRAME_MS);
    }
    mouse = to;
  }
  async function click(target: Locator) {
    if (paced) {
      await moveTo(target);
      await pause(HOVER_MS);
    }
    await target.click();
    await pause(AFTER_CLICK_MS);
  }
  async function type(target: Locator, text: string) {
    await click(target);
    await target.selectText();
    await target.pressSequentially(text, { delay: paced ? KEYSTROKE_MS : 0 });
    await pause();
  }
  return { click, type, pause };
}

function git(...args: string[]) {
  const result = Bun.spawnSync(['git', ...args]);
  if (result.exitCode !== 0) {
    throw new Error(
      `git ${args.join(' ')} failed: ${result.stderr.toString().trim()}`
    );
  }
  return result.stdout.toString().trim();
}

function defaultOutDir(): string {
  const gitPath = Bun.spawnSync([
    'git',
    'rev-parse',
    '--path-format=absolute',
    '--git-path',
    'pr-media',
  ]);
  return gitPath.exitCode === 0
    ? gitPath.stdout.toString().trim()
    : resolve('pr-media');
}

function parseViewport(value: string) {
  const match = /^(\d+)x(\d+)$/.exec(value);
  if (!match) {
    throw new UsageError(`--viewport must look like 1440x900, got ${value}`);
  }
  return { width: Number(match[1]), height: Number(match[2]) };
}

function toMp4(recording: Recording, target: string): string {
  const ffmpeg = Bun.which('ffmpeg');
  if (!ffmpeg) {
    const webm = target.replace(/\.mp4$/, '.webm');
    renameSync(recording.path, webm);
    console.error(
      'ffmpeg not found: kept the WebM recording. Install it with: brew install ffmpeg'
    );
    return webm;
  }
  const result = Bun.spawnSync([
    ffmpeg,
    '-y',
    '-loglevel',
    'error',
    '-ss',
    recording.loaded.toFixed(2),
    '-i',
    recording.path,
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '26',
    '-pix_fmt',
    'yuv420p',
    '-vf',
    'scale=trunc(iw/2)*2:trunc(ih/2)*2',
    '-movflags',
    '+faststart',
    '-an',
    target,
  ]);
  if (result.exitCode !== 0) {
    throw new Error(`ffmpeg failed: ${result.stderr.toString().trim()}`);
  }
  return target;
}

async function warmServer(browser: Browser, options: Capture) {
  const context = await browser.newContext({
    viewport: options.viewport,
    colorScheme: options.theme,
    storageState: options.storageState,
  });
  try {
    const page = await context.newPage();
    await page.goto(options.url, { waitUntil: 'networkidle' });
  } finally {
    await context.close();
  }
}

// With a video, leaves the raw recording in videoDir for the caller to encode.
async function capture(
  browser: Browser,
  options: Capture,
  name: string,
  videoDir: string | undefined
): Promise<Captured> {
  if (options.warmUp) await warmServer(browser, options);
  const files: string[] = [];
  const context = await browser.newContext({
    viewport: options.viewport,
    deviceScaleFactor: options.scale,
    colorScheme: options.theme,
    storageState: options.storageState,
    recordVideo: videoDir
      ? { dir: videoDir, size: options.viewport }
      : undefined,
  });
  if (videoDir) await context.addInitScript(CURSOR_SCRIPT);
  // The recording starts with the page, so time is measured from there.
  const page = await context.newPage();
  const startedAt = performance.now();
  function elapsed() {
    return (performance.now() - startedAt) / 1000;
  }
  await page.goto(options.url, { waitUntil: 'networkidle' });
  const loaded = elapsed();

  async function shot(suffix?: string) {
    if (suffix !== undefined && !FILE_NAME.test(suffix)) {
      throw new UsageError(
        `shot() suffix may only use letters, digits, '.', '_' and '-', got ${suffix}`
      );
    }
    const path = join(
      options.outDir,
      `${suffix ? `${name}-${suffix}` : name}.png`
    );
    if (files.includes(path)) {
      throw new UsageError(
        `shot() already saved ${path}; pass a different suffix.`
      );
    }
    await page.screenshot({
      path,
      fullPage: options.fullPage,
      animations: 'disabled',
      style: `#${CURSOR_ID} { display: none !important; }`,
    });
    files.push(path);
  }
  const actions = createActions(page, Boolean(videoDir), options.viewport);
  await actions.pause(OPENING_HOLD_MS);
  const notes: Note[] = [];
  function note(text: string) {
    notes.push({ at: elapsed(), text });
  }
  if (options.steps) await options.steps({ page, shot, note, ...actions });
  else await shot();
  await actions.pause(CLOSING_HOLD_MS);

  const video = page.video();
  const ended = elapsed();
  await context.close();
  if (!video) return { files };
  return {
    files,
    recording: { path: await video.path(), loaded, ended, notes },
  };
}

const SNAPSHOT_REF = 'refs/pr-media/uncommitted';

function resolveBase(ref: string) {
  const mergeBase = Bun.spawnSync(['git', 'merge-base', ref, 'HEAD']);
  if (mergeBase.exitCode !== 0) {
    throw new UsageError(
      `No merge base with ${ref}. Fetch it or pass the PR's base with --base.`
    );
  }
  const base = mergeBase.stdout.toString().trim();
  const uncommitted = git('stash', 'create');
  if (base === git('rev-parse', 'HEAD') && !uncommitted) {
    throw new UsageError(`No changes beyond ${ref}: nothing to compare.`);
  }
  if (git('diff', '--name-only', base, '--', 'package.json', 'bun.lock')) {
    console.error(
      `Dependencies differ from ${ref}; before shots use the installed ones.`
    );
  }
  const branch = Bun.spawnSync(['git', 'symbolic-ref', '-q', '--short', 'HEAD'])
    .stdout.toString()
    .trim();
  return { base, original: branch || git('rev-parse', 'HEAD'), uncommitted };
}

async function settle(url: string, settleMs: number) {
  await Bun.sleep(settleMs);
  const deadline = Date.now() + SERVER_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const response = await fetch(url).catch(() => undefined);
    if (response?.ok) return;
    await Bun.sleep(250);
  }
  throw new Error(`${url} did not respond after switching the checkout.`);
}

// Switches the checkout to `base` and back. Uncommitted tracked changes are kept
// in a stash commit under SNAPSHOT_REF, outside the shared stash list, until restored.
function switchToBase({
  base,
  original,
  uncommitted,
}: ReturnType<typeof resolveBase>) {
  if (uncommitted) {
    git('update-ref', SNAPSHOT_REF, uncommitted);
    console.error(
      `Uncommitted changes are saved; if this run is killed, restore them with: git checkout ${original} && git stash apply --index ${uncommitted}`
    );
    git('reset', '-q', '--hard');
  }
  let restored = false;
  function restore() {
    if (restored) return;
    restored = true;
    git('checkout', '-q', original);
    if (uncommitted) {
      git('stash', 'apply', '-q', '--index', uncommitted);
      git('update-ref', '-d', SNAPSHOT_REF);
    }
  }
  try {
    git('checkout', '-q', '--detach', base);
  } catch (error) {
    restore();
    throw error;
  }
  return restore;
}

async function captureBefore(
  browser: Browser,
  options: Capture,
  name: string,
  ref: string,
  videoDir: string | undefined,
  settleMs: number
) {
  const restore = switchToBase(resolveBase(ref));
  function onSignal() {
    restore();
    process.exit(130);
  }
  process.once('SIGINT', onSignal);
  process.once('SIGTERM', onSignal);
  let captured: Captured;
  try {
    await settle(options.url, settleMs);
    captured = await capture(browser, options, `before-${name}`, videoDir);
  } finally {
    restore();
    process.off('SIGINT', onSignal);
    process.off('SIGTERM', onSignal);
  }
  await settle(options.url, settleMs);
  return captured;
}

function warnIfUnchanged(before: string[]) {
  const stills = before.filter(file => file.endsWith('.png'));
  const unchanged =
    stills.length > 0 &&
    stills.every(file => {
      const after = join(dirname(file), basename(file).replace(/^before-/, ''));
      return (
        existsSync(after) && readFileSync(file).equals(readFileSync(after))
      );
    });
  if (unchanged) {
    console.error(
      'Before and after shots are identical: check that the server serves this checkout and reloads changed files.'
    );
  }
}

async function encodeVideos(
  browser: Browser,
  options: Capture,
  name: string,
  workDir: string,
  after: Recording,
  before?: Recording
): Promise<string[]> {
  const ffmpeg = Bun.which('ffmpeg');
  if (!before || !ffmpeg) {
    return [
      ...(before
        ? [toMp4(before, join(options.outDir, `before-${name}.mp4`))]
        : []),
      toMp4(after, join(options.outDir, `${name}.mp4`)),
    ];
  }
  return [
    await composeComparison(browser, {
      ffmpeg,
      sides: [
        { label: 'Before', recording: before },
        { label: 'After', recording: after },
      ],
      viewport: options.viewport,
      theme: options.theme,
      workDir,
      target: join(options.outDir, `compare-${name}.mp4`),
    }),
  ];
}

async function main() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      url: { type: 'string' },
      name: { type: 'string', default: 'capture' },
      out: { type: 'string' },
      steps: { type: 'string' },
      video: { type: 'boolean', default: false },
      before: { type: 'boolean', default: false },
      base: { type: 'string', default: 'origin/main' },
      settle: { type: 'string', default: String(DEFAULT_SETTLE_MS) },
      viewport: { type: 'string', default: '1440x900' },
      scale: { type: 'string', default: '1' },
      theme: { type: 'string', default: 'light' },
      'full-page': { type: 'boolean', default: false },
      'storage-state': { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) return console.log(USAGE);
  if (!values.url) throw new UsageError(`--url is required.\n\n${USAGE}`);
  if (values.theme !== 'light' && values.theme !== 'dark') {
    throw new UsageError('--theme must be light or dark.');
  }
  if (!FILE_NAME.test(values.name)) {
    throw new UsageError(
      "--name may only use letters, digits, '.', '_' and '-'."
    );
  }

  const options: Capture = {
    url: values.url,
    outDir: resolve(values.out ?? defaultOutDir()),
    steps: values.steps
      ? (await import(resolve(values.steps))).default
      : undefined,
    viewport: parseViewport(values.viewport),
    scale: Number(values.scale),
    theme: values.theme,
    fullPage: values['full-page'],
    storageState: values['storage-state'],
    warmUp: values.before && values.video,
  };
  mkdirSync(options.outDir, { recursive: true });

  const browser = await chromium
    .launch()
    .catch(() => chromium.launch({ channel: 'chrome' }));
  const videoDir = values.video
    ? mkdtempSync(join(tmpdir(), 'pr-media-'))
    : undefined;
  try {
    const before = values.before
      ? await captureBefore(
          browser,
          options,
          values.name,
          values.base,
          videoDir,
          Number(values.settle)
        )
      : undefined;
    const after = await capture(browser, options, values.name, videoDir);
    warnIfUnchanged(before?.files ?? []);
    const videos =
      videoDir && after.recording
        ? await encodeVideos(
            browser,
            options,
            values.name,
            videoDir,
            after.recording,
            before?.recording
          )
        : [];
    console.log(
      JSON.stringify({
        files: [...(before?.files ?? []), ...after.files, ...videos],
      })
    );
  } finally {
    await browser.close();
    if (videoDir) rmSync(videoDir, { recursive: true, force: true });
  }
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String(error.code)
      : '';
  process.exitCode =
    error instanceof UsageError || code.startsWith('ERR_PARSE_ARGS') ? 2 : 1;
}
