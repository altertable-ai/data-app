import { useChartLink, type ChartLink } from './chart-link.ts';

/** @deprecated Use `ChartLink`. Cursor groups are chart links, so old and new charts link together. */
export type ChartCursorGroup = ChartLink;

/** @deprecated Use `useChartLink()`, which also links series highlight and zoom. */
export function useChartCursorGroup(): ChartCursorGroup {
  return useChartLink();
}
