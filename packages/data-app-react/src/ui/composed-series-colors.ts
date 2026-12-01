import {
  Children,
  Fragment,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from 'react';

import {
  ChartArea,
  ChartBar,
  ChartLine,
  ChartScatter,
} from './chart-primitives.tsx';
import { createChartColorAllocator } from './chartColor.ts';

type SeriesProps = {
  dataKey?: unknown;
  id?: string;
  fill?: string;
  stroke?: string;
};
type ColorProp = 'fill' | 'stroke';

/** Plan from all declared series, including fragments and hidden series, so a later
 * explicit color is available to reserve before assigning any defaults. */
export function composedSeriesColors(children: ReactNode) {
  const series: { element: ReactElement<SeriesProps>; prop: ColorProp }[] = [];
  const reserved = new Set<string>();
  function collect(nodes: ReactNode) {
    Children.forEach(nodes, child => {
      if (!isValidElement<SeriesProps & { children?: ReactNode }>(child))
        return;
      if (child.type === Fragment) return collect(child.props.children);
      let prop: ColorProp;
      if (child.type === ChartBar || child.type === ChartScatter) prop = 'fill';
      else if (child.type === ChartLine || child.type === ChartArea)
        prop = 'stroke';
      else return;
      series.push({ element: child, prop });
      if (child.props.fill) reserved.add(child.props.fill);
      if (child.props.stroke) reserved.add(child.props.stroke);
    });
  }
  collect(children);
  const nextColor = createChartColorAllocator(reserved);
  const colors = new Map<ReactElement, Partial<Record<ColorProp, string>>>();
  for (const { element, prop } of series) {
    if (element.props[prop] !== undefined) continue;
    const key = element.props.dataKey === 'other' ? 'other' : element.props.id;
    // Keep the existing single-series marks (including the configurable bar fill).
    if (series.length === 1 && key !== 'other') continue;
    colors.set(element, { [prop]: nextColor(key) });
  }
  return colors;
}
