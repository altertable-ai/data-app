import { createContext } from 'react';

/** How much of a widget to draw: all of it, its body and footer for an Explore panel,
 * which has its own title, or its content alone, as a focused widget link does. */
export const WidgetFrameContext = createContext<'full' | 'body' | 'content'>(
  'full'
);
