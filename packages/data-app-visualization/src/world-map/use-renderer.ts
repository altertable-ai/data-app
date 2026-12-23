import {
  use,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  type ComponentRef,
} from 'react';

import { observeAppearance } from '../appearance-change.ts';
import { useCanvasPlayback } from '../canvas-playback.ts';
import { CaptureContext } from '../capture.ts';
import { textColorOn } from '../chartColor.ts';
import type { MapColor } from './gpu.ts';
import {
  createWorldMapRenderer,
  type WorldMapAppearance,
  type WorldMapOptions,
  type WorldMapRenderer,
  type WorldMapScene,
} from './renderer.ts';

type UseWorldMapRendererOptions = Omit<
  WorldMapOptions,
  'appearance' | 'canvas' | 'mapCanvas' | 'playback' | 'onDraw'
> & {
  scene: WorldMapScene;
  /** The color of the values, as a CSS color. */
  color: string;
  /** The browser has no WebGL 2 to draw the map with. */
  onUnsupported: () => void;
};

/** Draws a scene on two canvases, the labels over the map, in the theme's colors. */
export function useWorldMapRenderer({
  scene,
  color,
  onUnsupported,
  ...options
}: UseWorldMapRendererOptions) {
  const canvasRef = useRef<ComponentRef<'canvas'>>(null);
  const mapCanvasRef = useRef<ComponentRef<'canvas'>>(null);
  const rendererRef = useRef<WorldMapRenderer>(null);
  const playback = useCanvasPlayback();
  const capture = use(CaptureContext);
  const getOptions = useEffectEvent(() => options);
  const readAppearance = useEffectEvent((canvas: ComponentRef<'canvas'>) =>
    getAppearance(canvas, color)
  );
  const reportUnsupported = useEffectEvent(onUnsupported);

  useEffect(() => {
    const canvas = canvasRef.current;
    const mapCanvas = mapCanvasRef.current;
    if (!canvas || !mapCanvas) return;
    const renderer = createWorldMapRenderer({
      mapCanvas,
      canvas,
      appearance: readAppearance(canvas),
      playback,
      formatValue: value => getOptions().formatValue(value),
      canSelect: country => getOptions().canSelect(country),
      onHighlight: countries => getOptions().onHighlight(countries),
      onSelect: (country, at) => getOptions().onSelect(country, at),
      onLabelMove: position => getOptions().onLabelMove(position),
      onZoomLimitChange: limit => getOptions().onZoomLimitChange(limit),
      onDraw: () => capture?.schedule(),
    });
    if (!renderer) {
      reportUnsupported();
      return;
    }
    rendererRef.current = renderer;
    const stopObserving = observeAppearance(() =>
      renderer.setAppearance(readAppearance(canvas))
    );
    return () => {
      stopObserving();
      renderer.destroy();
      rendererRef.current = null;
    };
  }, [playback, capture]);

  // A capture waits for the map, which is made after the page first shows.
  useLayoutEffect(
    () =>
      playback === 'immediate'
        ? capture?.register(() => rendererRef.current?.isDrawn() ?? false)
        : undefined,
    [playback, capture]
  );

  // New colors repaint the map, which keeps its place and its motion.
  useEffect(() => {
    if (canvasRef.current)
      rendererRef.current?.setAppearance(readAppearance(canvasRef.current));
  }, [color]);

  // The renderer skips a scene that changes nothing.
  useEffect(() => {
    rendererRef.current?.update(scene);
  }, [scene]);

  return { canvasRef, mapCanvasRef, rendererRef };
}

/** Canvases can't read CSS by themselves. */
function getAppearance(
  canvas: ComponentRef<'canvas'>,
  color: string
): WorldMapAppearance {
  const line = readColor(canvas, 'var(--atbl-border)');
  const background = readColor(canvas, 'var(--atbl-surface)');
  const [red, green, blue] = background;
  // The surface tells, so custom palettes shade right in either theme.
  const isDark = 0.2126 * red + 0.7152 * green + 0.0722 * blue < 0.5;

  return {
    palette: {
      sea: readColor(canvas, 'var(--atbl-subtle)'),
      seaEdge: line,
      line,
      shade: readColor(canvas, 'var(--atbl-muted)'),
      background,
      tone: readColor(canvas, color),
    },
    colors: {
      // Bubbles are darker than the color on light surfaces, and lighter on dark ones.
      onValue: resolveColor(
        canvas,
        textColorOn(
          `color-mix(in srgb, ${color} 80%, ${isDark ? 'white' : 'black'})`
        )
      ),
      text: resolveColor(canvas, 'var(--atbl-text)'),
      background: resolveColor(canvas, 'var(--atbl-surface)'),
    },
    fontFamily: getComputedStyle(canvas).fontFamily,
    isDark,
  };
}

/** A CSS color after variables and themes resolve; the text color if invalid. */
function resolveColor(element: ComponentRef<'canvas'>, color: string): string {
  element.style.color = '';
  element.style.color = color;
  const resolved = getComputedStyle(element).color;
  element.style.color = '';
  return resolved;
}

let colorContext: CanvasRenderingContext2D | null = null;

/** Resolves a color, in any CSS color space, to what the shader takes. */
function readColor(element: ComponentRef<'canvas'>, color: string): MapColor {
  colorContext ??= document
    .createElement('canvas')
    .getContext('2d', { willReadFrequently: true });
  if (!colorContext) return [0, 0, 0];
  colorContext.clearRect(0, 0, 1, 1);
  colorContext.fillStyle = resolveColor(element, color);
  colorContext.fillRect(0, 0, 1, 1);
  const [red = 0, green = 0, blue = 0] = colorContext.getImageData(
    0,
    0,
    1,
    1
  ).data;
  return [red / 255, green / 255, blue / 255];
}
