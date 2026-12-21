import { use } from 'react';

import { CaptureContext } from './capture.ts';
import { usePrefersReducedMotion } from './motion.ts';
import { useStaticMode } from './VisualizationProvider.tsx';

/** How a canvas draws: in motion, still but only while on screen, or at once and
 * wherever it is, for a capture of the whole page. */
export type CanvasPlayback = 'animated' | 'still' | 'immediate';

export function useCanvasPlayback(alwaysStill = false): CanvasPlayback {
  const isStill = usePrefersReducedMotion() || alwaysStill;
  const capture = use(CaptureContext);
  if (useStaticMode() || (isStill && capture)) return 'immediate';
  return isStill ? 'still' : 'animated';
}
