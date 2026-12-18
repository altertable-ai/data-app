import { createContext } from 'react';

/** What a ChartFrame drawing's parts read from it: a text measure, in the
 * axis size, and the plot's width. Null outside a frame. */
export const ChartFrameContext = createContext<{
  measure: (text: string) => number;
  width: number;
} | null>(null);
