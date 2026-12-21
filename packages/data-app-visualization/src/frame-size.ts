import {
  useLayoutEffect,
  useState,
  useRef,
  type ComponentRef,
  type RefObject,
} from 'react';

import { observeAppearance } from './appearance-change.ts';
import { useCaptureCheck } from './capture.ts';

export type FrameSize = {
  width: number;
  measure: (text: string, variant?: 'value' | 'note') => number;
  /** The bar radius the theme sets, in pixels. */
  barRadius: number;
};

/** A plot's default height for its width: the same rule as
 * `--atbl-internal-plot-height`, so charts and placeholders in a row line up. */
export function plotHeight(width: number | undefined) {
  return width === undefined
    ? 220
    : Math.round(Math.min(420, Math.max(220, width * 0.28)));
}

/** The drawing's height: the one given, the one a function gives for `width`,
 * or the default plot height for it. */
export function frameHeight(
  height: number | ((width: number) => number) | undefined,
  width: number | undefined
) {
  return typeof height === 'function'
    ? height(width ?? 0)
    : (height ?? plotHeight(width));
}

/** The frame's width, a text measure in its axis font, and the theme lengths the
 * chart draws with, kept current on resize and on theme changes. */
export function useFrameSize(
  frame: RefObject<ComponentRef<'div'> | null>
): FrameSize | null {
  const [size, setSize] = useState<FrameSize | null>(null);
  const latestMeasure = useRef<FrameSize['measure'] | null>(null);
  useCaptureCheck(size, committed => {
    const element = frame.current;
    return (
      !!element &&
      !!committed &&
      committed.width > 0 &&
      committed.measure === latestMeasure.current &&
      committed.width === Math.floor(element.getBoundingClientRect().width)
    );
  });
  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return;
    const target = element;
    // Text widths in the axis font, or a plot label's, measured again when
    // fonts or the theme change.
    function createMeasure() {
      const style = getComputedStyle(target);
      function token(name: string, fallback: string) {
        return style.getPropertyValue(name).trim() || fallback;
      }
      const axisSize = token('--atbl-chart-axis-font-size', '12px');
      const labelWeight = token('--atbl-type-label-weight', '500');
      const fonts = {
        axis: `${axisSize} ${style.fontFamily}`,
        value: `${labelWeight} ${token('--atbl-type-label-size', '13px')} ${style.fontFamily}`,
        note: `${labelWeight} ${axisSize} ${style.fontFamily}`,
      };
      const context = document.createElement('canvas').getContext('2d');
      const widths = new Map<string, number>();
      return (text: string, variant?: 'value' | 'note') => {
        // `labels.map(measure)` passes an index here; it measures axis text.
        const font =
          variant === 'value' || variant === 'note'
            ? fonts[variant]
            : fonts.axis;
        const key = `${font}\n${text}`;
        let width = widths.get(key);
        if (width === undefined) {
          if (context) {
            context.font = font;
            width = context.measureText(text).width;
          } else width = text.length * 7;
          widths.set(key, width);
        }
        return width;
      };
    }
    let measure = createMeasure();
    function update() {
      latestMeasure.current = measure;
      const width = Math.floor(target.getBoundingClientRect().width);
      const barRadius =
        parseFloat(
          getComputedStyle(target).getPropertyValue(
            '--atbl-internal-chart-bar-radius'
          )
        ) || 0;
      setSize(current =>
        current?.width === width &&
        current.barRadius === barRadius &&
        current.measure === measure
          ? current
          : { width, measure, barRadius }
      );
    }
    update();
    const observer = new ResizeObserver(update);
    observer.observe(target);
    const stopObserving = observeAppearance(() => {
      measure = createMeasure();
      update();
    });
    return () => {
      observer.disconnect();
      stopObserving();
    };
  }, [frame]);
  return size;
}

/** Observe a layout measurement and verify it again at capture time.
 * Return null while the element is too small to draw. */
export function useChartMeasurement(
  ref: RefObject<HTMLElement | null>,
  measure: (element: HTMLElement) => number | null = measureWidth,
  layout?: string
) {
  const [value, setValue] = useState<number | null>(null);
  useCaptureCheck(
    value,
    committed =>
      committed !== null && !!ref.current && committed === measure(ref.current)
  );

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const target = element;
    function update() {
      setValue(measure(target));
    }
    const observer = new ResizeObserver(update);
    observer.observe(element);
    update();
    return () => observer.disconnect();
  }, [ref, measure, layout]);

  return value;
}

function measureWidth(element: HTMLElement) {
  return element.clientWidth || null;
}
