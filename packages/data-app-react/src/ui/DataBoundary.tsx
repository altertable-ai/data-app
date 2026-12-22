import {
  classNames,
  AppIcon,
} from '@altertable/data-app-visualization/internal';
import { type DataView } from '@altertable/data-app/internal';
import { type ReactNode, type ComponentProps } from 'react';

import { DisplayedDataContext, WidgetStatusContext } from './RequestHint.tsx';
import { useDelayedLoading } from './useDelayedLoading.ts';

export type DataBoundaryProps<T, Input = unknown> = {
  view: DataView<T, Input>;
  refreshing?: boolean;
  loadingFallback: ReactNode;
  emptyFallback: ReactNode;
  error: (error: Error) => ReactNode;
  staleError?: (error: Error) => ReactNode;
  notice?: 'inline' | 'none';
  children: (data: T, displayedInput: Input) => ReactNode;
} & Omit<ComponentProps<'div'>, 'children'>;

/** Render one request state at a time. Prior content remains readable during an update.
 * Feedback ownership is supplied by the containing section. */
export function DataBoundary<T, Input>({
  view,
  refreshing = view.kind === 'updating',
  loadingFallback,
  emptyFallback,
  error,
  staleError,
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

  return (
    <div
      {...props}
      className={classNames('altertable-data-boundary', className)}
    >
      {notice === 'inline' && view.kind === 'stale-error' && !refreshing && (
        <div className="altertable-data-boundary-notice" role="alert">
          <AppIcon name="error" size={16} />
          <span className="altertable-data-boundary-message">
            {view.message}
          </span>
          {staleError && (
            <span className="altertable-data-boundary-action">
              {staleError(view.error)}
            </span>
          )}
        </div>
      )}
      <WidgetStatusContext value={{ updating, showUpdating }}>
        {/* Around every state, so widgets keep their place as loading ends. */}
        <DisplayedDataContext value={'data' in view ? view.data : undefined}>
          <div
            className="altertable-data-boundary-content"
            aria-busy={view.kind === 'loading'}
          >
            {view.kind === 'loading'
              ? loadingFallback
              : view.kind === 'empty'
                ? emptyFallback
                : view.kind === 'error'
                  ? error(view.error)
                  : children(
                      view.data,
                      view.kind === 'ready' ? view.input : view.displayedInput
                    )}
          </div>
        </DisplayedDataContext>
      </WidgetStatusContext>
    </div>
  );
}
