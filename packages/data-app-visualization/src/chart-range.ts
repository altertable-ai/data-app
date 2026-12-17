import { createContext } from 'react';

import type { ChartRange } from './Chart.tsx';

/** Applies a range dragged across a time chart to the period its data covers,
 * such as a widget's date filter. Returns false when the range cannot apply,
 * and the chart zooms instead. */
export const ChartRangeContext = createContext<
  ((range: ChartRange) => boolean) | null
>(null);
