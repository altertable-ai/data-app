import type { ComponentRef } from 'react';

import type { Capture } from './capture.ts';

export type FunnelFlowRenderer = {
  /** How many reached each step, in order. */
  update: (counts: readonly number[]) => void;
  /** Draws again, such as after the theme changes the colors. */
  redraw: () => void;
  destroy: () => void;
};

type FunnelFlowOptions = {
  canvas: ComponentRef<'canvas'>;
  /** The colors to draw with; call `redraw` when they change. */
  colors: () => { flow: string; drop: string };
  still: boolean;
  capture: Capture | null;
  staticMode: boolean;
};

/** Someone on their way through the funnel. */
type Dot = {
  /** In steps from the left. */
  position: number;
  /** From -1 at the top of the flow to 1 at its bottom. */
  lane: number;
  speed: number;
  /** Where it leaves, in steps, or `null` when it goes through. */
  leavesAt: number | null;
};

const DOTS_PER_SECOND = 34;
const STEPS_PER_SECOND = 0.22;
const MAX_HEIGHT_SHARE = 0.72;
/** The least height of a step anyone reaches, as a share of the tallest. */
const MIN_LEVEL = 0.035;
/** Below 1, small steps stay visible beside a first one a hundred times larger.
 * Unlike a logarithm, nobody still means no height. */
const HEIGHT_EXPONENT = 0.4;
/** The flow keeps its height this long, then narrows to the next step. */
const LEVEL_SHARE = 0.45;
/** How long a leaving dot stays in sight, in steps. */
const FALL_STEPS = 0.22;
const EASE_MS = 220;

/** People flowing from step to step on a 2D canvas. The flow narrows as people
 * leave, and the ones who leave fall out of it. */
export function createFunnelFlowRenderer({
  canvas,
  colors,
  still,
  capture,
  staticMode,
}: FunnelFlowOptions): FunnelFlowRenderer {
  const context = canvas.getContext('2d');
  let counts: readonly number[] = [];
  /** Height of the flow at each step, from 0 to 1, as it is drawn. */
  let levels: number[] = [];
  let dots: Dot[] = [];
  let size = { width: 0, height: 0 };
  let frame: number | null = null;
  let lastTime = 0;
  let dueDots = 0;
  let onScreen = false;

  function targetLevels() {
    const [first = 0] = counts;
    return counts.map(count =>
      count > 0 ? Math.max((count / first) ** HEIGHT_EXPONENT, MIN_LEVEL) : 0
    );
  }

  function halfHeight(position: number) {
    const step = Math.min(Math.floor(position), levels.length - 1);
    const from = levels[step] ?? 0;
    const to = levels[step + 1] ?? from;
    const progress = Math.max(
      0,
      (position - step - LEVEL_SHARE) / (1 - LEVEL_SHARE)
    );
    const level = from + (to - from) * easeInOut(Math.min(progress, 1));
    return (level * size.height * MAX_HEIGHT_SHARE) / 2;
  }

  function move(elapsed: number) {
    const targets = targetLevels();
    const share = still ? 1 : 1 - Math.exp(-elapsed / EASE_MS);
    levels = targets.map((target, step) => {
      const level = levels[step] ?? 0;
      return level + (target - level) * share;
    });
    if (still) return;
    if ((counts[0] ?? 0) > 0) dueDots += (elapsed / 1000) * DOTS_PER_SECOND;
    for (; dueDots >= 1; dueDots--) {
      dots.push({
        position: 0,
        lane: Math.random() * 1.8 - 0.9,
        speed: 0.75 + Math.random() * 0.5,
        leavesAt: findExit(counts),
      });
    }
    for (const dot of dots)
      dot.position += (elapsed / 1000) * STEPS_PER_SECOND * dot.speed;
    dots = dots.filter(
      ({ position, leavesAt }) =>
        position < (leavesAt === null ? counts.length : leavesAt + FALL_STEPS)
    );
  }

  function draw() {
    if (!context || levels.length === 0) return;
    const { flow, drop } = colors();
    const stepWidth = size.width / levels.length;
    const middle = size.height * 0.42;
    context.clearRect(0, 0, size.width, size.height);
    const edge = Array.from(
      { length: Math.ceil(size.width / 4) + 1 },
      (_, index) => {
        const x = Math.min(index * 4, size.width);
        return { x, half: halfHeight(x / stepWidth) };
      }
    );
    const fill = context.createLinearGradient(0, 0, size.width, 0);
    fill.addColorStop(0, withAlpha(flow, 0.01));
    fill.addColorStop(0.06, withAlpha(flow, 0.24));
    fill.addColorStop(0.85, withAlpha(flow, 0.62));
    fill.addColorStop(1, withAlpha(flow, 0.01));
    context.globalAlpha = 1;
    context.fillStyle = fill;
    context.beginPath();
    for (const { x, half } of edge) context.lineTo(x, middle - half);
    for (const { x, half } of edge.toReversed())
      context.lineTo(x, middle + half);
    context.closePath();
    context.fill();
    for (const { position, lane, leavesAt } of dots) {
      const fallen =
        leavesAt === null ? 0 : Math.max(0, position - leavesAt) / FALL_STEPS;
      const start = leavesAt === null ? position : Math.min(position, leavesAt);
      const y =
        middle + lane * halfHeight(start) + fallen * fallen * size.height * 0.5;
      const fadeIn = Math.min(position * 8, 1);
      const fadeOut = Math.min((levels.length - position) * 5, 1);
      context.globalAlpha = fadeIn * fadeOut * (1 - fallen) * 0.9;
      context.fillStyle = fallen > 0 ? drop : flow;
      context.beginPath();
      context.arc(position * stepWidth, y, 1.9, 0, Math.PI * 2);
      context.fill();
    }
  }

  function render(time: number) {
    // Coming back to the tab must not release a burst of dots.
    const elapsed = Math.min(time - lastTime, 50);
    lastTime = time;
    move(elapsed);
    draw();
    frame = onScreen && !still ? requestAnimationFrame(render) : null;
  }

  function requestRender() {
    if (frame === null && onScreen) frame = requestAnimationFrame(render);
  }

  function resize() {
    const pixelRatio = Math.min(window.devicePixelRatio, 2);
    size = { width: canvas.clientWidth, height: canvas.clientHeight };
    canvas.width = Math.round(size.width * pixelRatio);
    canvas.height = Math.round(size.height * pixelRatio);
    context?.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    requestRender();
  }

  if (staticMode || capture) {
    // A full-page capture includes canvases outside the viewport.
    function drawStill() {
      if (getComputedStyle(canvas).display === 'none') return true;
      if (!context || !canvas.clientWidth || !canvas.clientHeight) return false;
      resize();
      render(0);
      return true;
    }
    const unregister = capture?.register(drawStill);
    const redraw = capture?.schedule ?? drawStill;
    const observer = new ResizeObserver(() => {
      if (
        size.width !== canvas.clientWidth ||
        size.height !== canvas.clientHeight
      )
        redraw();
    });
    observer.observe(canvas);
    return {
      update(next) {
        counts = next;
        redraw();
      },
      redraw,
      destroy() {
        unregister?.();
        observer.disconnect();
      },
    };
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  const intersectionObserver = new IntersectionObserver(([entry]) => {
    onScreen = entry?.isIntersecting ?? false;
    requestRender();
  });
  intersectionObserver.observe(canvas);

  return {
    update(next) {
      counts = next;
      // Each dot on its way decides again, so the flow matches at once.
      for (const dot of dots) {
        if (dot.leavesAt !== null && dot.position >= dot.leavesAt) continue;
        const exit = findExit(counts);
        dot.leavesAt = exit !== null && exit > dot.position ? exit : null;
      }
      requestRender();
    },
    redraw: requestRender,
    destroy() {
      if (frame !== null) cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
    },
  };
}

function easeInOut(progress: number) {
  return progress * progress * (3 - 2 * progress);
}

/** Where someone gives up, drawn at random to match how many continue. */
function findExit(counts: readonly number[]): number | null {
  for (let step = 0; step < counts.length - 1; step++) {
    const current = counts[step] ?? 0;
    const continued = current > 0 ? (counts[step + 1] ?? 0) / current : 0;
    if (Math.random() >= continued)
      return step + LEVEL_SHARE + Math.random() * (1 - LEVEL_SHARE) * 0.7;
  }
  return null;
}

function withAlpha(color: string, alpha: number) {
  return `color-mix(in oklab, ${color} ${alpha * 100}%, transparent)`;
}
