import {
  Button,
  AppIcon,
  Tooltip,
} from '@altertable/data-app-visualization/internal';
import { createContext } from 'react';

import { focusSection } from './SectionFailure.ts';
import { ShimmerText } from './ShimmerText.tsx';

/** Idle keeps the same reserved space as refresh and failure. Initial loading belongs to skeletons. */
export type WidgetStatus =
  | { kind: 'idle' }
  | { kind: 'updating'; message?: string }
  | { kind: 'error'; message?: string; onRetry?: () => void };

/** All widgets in a section share the request's activity and elapsed delay. */
export const WidgetStatusContext = createContext<
  | {
      updating: boolean;
      showUpdating: boolean;
    }
  | undefined
>(undefined);

/** The data a section shows. A widget that failed to render tries again when it changes. */
export const DisplayedDataContext = createContext<unknown>(undefined);

type RequestHintProps = { message: string; onRetry?: () => void };

/** A fixed-height failure message with its retry beside it. */
export function RequestHint({ message, onRetry }: RequestHintProps) {
  return (
    <div className="altertable-request-hint" role="alert" aria-atomic="true">
      <span className="altertable-request-hint-copy">
        <AppIcon name="error" size={14} />
        <span className="altertable-request-hint-message" title={message}>
          {message}
        </span>
      </span>
      {onRetry && (
        <Button variant="ghost" size="compact" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

type WidgetStatusControlProps = { status?: WidgetStatus };

/** Supplied status reserves a fixed footprint across request states; omission leaves space for the title. */
export function WidgetStatusControl({ status }: WidgetStatusControlProps) {
  if (!status) return null;
  const failed = status.kind === 'error';
  // Without its period, so the advice after it reads as the next sentence.
  const message = ((failed && status.message) || 'Couldn’t refresh').replace(
    /\.$/,
    ''
  );

  return (
    <div
      className="altertable-widget-status"
      data-state={status.kind}
      role={failed ? 'alert' : 'status'}
      aria-atomic="true"
    >
      {status.kind === 'updating' && <ShimmerText>Refreshing</ShimmerText>}
      {failed && (
        <>
          <span className="altertable-sr-only">{message}</span>
          <Tooltip
            content={`${message}. ${status.onRetry ? 'Retry to refresh these results.' : 'Refresh this view to retry.'}`}
          >
            <Button
              variant="ghost"
              size="compact"
              onClick={event => {
                focusSection(event.currentTarget);
                status.onRetry?.();
              }}
              disabled={!status.onRetry}
            >
              <AppIcon name="error" size={14} />
              Retry
            </Button>
          </Tooltip>
        </>
      )}
    </div>
  );
}
