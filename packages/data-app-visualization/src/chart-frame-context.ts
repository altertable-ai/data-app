import { createContext } from 'react';

/** What a ChartFrame drawing's parts read from it: a text measure and the
 * plot's width. Null outside a frame. */
export const ChartFrameContext = createContext<{
  measure: (text: string, variant?: 'value' | 'note') => number;
  width: number;
} | null>(null);
