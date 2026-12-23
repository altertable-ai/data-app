import {
  createContext,
  use,
  useRef,
  type ReactNode,
  type ComponentRef,
} from 'react';

import { MenuRendererContext, type MenuRenderer } from './action-menu.tsx';
import { CaptureContext, useCapture } from './capture.ts';
import {
  WarningReporterContext,
  type WarningReporter,
} from './data-warnings.ts';

const ModeContext = createContext<'interactive' | 'static'>('interactive');

export type VisualizationProviderProps = {
  /** Static mode expands content, removes inner scrolling and disables motion. What is
   * left out is summed: a journey step's less followed events, and the smallest of
   * more than ten parts in a pie or breakdown.
   * @default 'interactive'
   */
  mode?: 'interactive' | 'static';
  /** Draws every menu that visualizations open. Defaults to `ActionMenu`. */
  renderMenu?: MenuRenderer;
  /** Receives data the visualizations could not draw and props that broke their contract. */
  reportWarning?: WarningReporter;
  /** Called after fonts settle, measured plots commit at their current size and
   * still canvases draw, including after updates. Mount with final data and
   * measurable containers. Use static mode for screenshots.
   * For one capture, pass a Promise<void> resolver. If you resize the host
   * in response, render the provider again and await the next signal. */
  onReady?: () => void;
  children: ReactNode;
};

/** Sets rendering mode, menus and warning reporting for nested visualizations. Settings left
 * out come from the nearest provider above. */
export function VisualizationProvider({
  mode,
  renderMenu,
  reportWarning,
  onReady,
  children,
}: VisualizationProviderProps) {
  const inheritedMode = use(ModeContext);
  const inheritedMenu = use(MenuRendererContext);
  const inheritedReporter = use(WarningReporterContext);
  const currentMode = mode ?? inheritedMode;
  const container = useRef<ComponentRef<'div'>>(null);
  const capture = useCapture(onReady, container);

  return (
    <ModeContext value={currentMode}>
      <MenuRendererContext value={renderMenu ?? inheritedMenu}>
        <WarningReporterContext value={reportWarning ?? inheritedReporter}>
          <CaptureContext value={capture}>
            <div ref={container} data-atbl-visualization-mode={currentMode}>
              {children}
            </div>
          </CaptureContext>
        </WarningReporterContext>
      </MenuRendererContext>
    </ModeContext>
  );
}

export function useStaticMode() {
  return use(ModeContext) === 'static';
}
