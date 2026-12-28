import {
  classNames,
  AppIcon,
} from '@altertable/data-app-visualization/internal';
import { type DataView } from '@altertable/data-app/internal';
import {
  useCallback,
  useState,
  type ReactNode,
  type ComponentProps,
} from 'react';

import { DisplayedDataContext, WidgetStatusContext } from './RequestHint.tsx';
import {
  SectionFailureContext,
  type SectionFailure,
} from './SectionFailure.ts';
import { useDelayedLoading } from './useDelayedLoading.ts';

type FailedView<T, Input> = Extract<
  DataView<T, Input>,
  { kind: 'error' | 'stale-error' }
>;

export type DataBoundaryProps<T, Input = unknown> = {
  view: DataView<T, Input>;
  refreshing?: boolean;
  /** Also holds the layout in place when the first request fails. */
  loadingFallback: ReactNode;
  emptyFallback: ReactNode;
  failure: (view: FailedView<T, Input>) => ReactNode;
  /** Runs from the header of a lone widget that still shows the requested data. */
  onRetry?: () => void;
  /** Who reports a failed refresh. A failed first request always reports here. */
  notice?: 'inline' | 'none';
  children: (data: T, displayedInput: Input) => ReactNode;
} & Omit<ComponentProps<'div'>, 'children'>;

/** Render one request state at a time. Prior content remains readable during an update,
 * and a failure keeps the layout: a lone widget reports it, or one row above several. */
export function DataBoundary<T, Input>({
  view,
  refreshing = view.kind === 'updating',
  loadingFallback,
  emptyFallback,
  failure,
  onRetry,
  notice = 'none',
  children,
  className,
  ...props
}: DataBoundaryProps<T, Input>) {
  const updating =
    refreshing &&
    (view.kind === 'ready' ||
      view.kind === 'updating' ||
      view.kind === 'stale-error');
  const showUpdating = useDelayedLoading(updating);
  const [widgetCount, setWidgetCount] = useState(0);
  const register = useCallback(() => {
    setWidgetCount(count => count + 1);
    return () => setWidgetCount(count => count - 1);
  }, []);
  const failed =
    view.kind === 'error' ||
    (view.kind === 'stale-error' && notice === 'inline' && !refreshing)
      ? view
      : undefined;
  const reportsInWidget = widgetCount === 1;
  let report: SectionFailure['report'];
  if (failed && reportsInWidget)
    report =
      failed.kind === 'stale-error' && failed.currentInput
        ? {
            kind: 'status',
            status: { kind: 'error', message: failed.message, onRetry },
          }
        : { kind: 'notice', content: failure(failed) };

  return (
    <div
      {...props}
      className={classNames('altertable-data-boundary', className)}
      // Holds focus when a retry removes its own button.
      tabIndex={-1}
    >
      {failed && !reportsInWidget && (
        <div className="altertable-notice altertable-data-boundary-notice">
          <AppIcon name="info" size={16} className="altertable-notice-icon" />
          {failure(failed)}
        </div>
      )}
      <WidgetStatusContext value={{ updating, showUpdating }}>
        {/* Around every state, so widgets keep their place as loading ends. */}
        <DisplayedDataContext value={'data' in view ? view.data : undefined}>
          <SectionFailureContext value={failed && { register, report }}>
            <div
              className="altertable-data-boundary-content"
              aria-busy={view.kind === 'loading'}
              data-failed={view.kind === 'error' || undefined}
            >
              {view.kind === 'loading' || view.kind === 'error'
                ? loadingFallback
                : view.kind === 'empty'
                  ? emptyFallback
                  : children(
                      view.data,
                      view.kind === 'ready' ? view.input : view.displayedInput
                    )}
            </div>
          </SectionFailureContext>
        </DisplayedDataContext>
      </WidgetStatusContext>
    </div>
  );
}
