import { DataAppError } from '@altertable/data-app/client';
import { type DataView, assertAuthoring } from '@altertable/data-app/internal';
import { type ReactNode, type ComponentProps } from 'react';

import { DataBoundary } from './DataBoundary.tsx';
import { EmptyState } from './EmptyState.tsx';
import { type EmptyContent } from './presentation.ts';
import { RecoveryButton } from './RecoveryButton.tsx';
import { StatusPanel } from './StatusPanel.tsx';

/** What a reader can understand and do about a failed request. */
export function errorPresentation(cause: Error) {
  const code = cause instanceof DataAppError ? cause.code : 'request_failed';
  switch (code) {
    case 'source_unauthorized':
      return {
        title: 'The lakehouse is disconnected.',
        description: 'Ask the app owner to reconnect it.',
        retryable: false,
      };
    case 'source_forbidden':
      return {
        title: 'This profile can’t read the data.',
        description: 'Ask the app owner for access.',
        retryable: false,
      };
    case 'source_query_rejected':
      return {
        title: 'The lakehouse rejected this query.',
        description: 'Ask the app owner to fix it.',
        retryable: false,
      };
    case 'source_rate_limited':
      return { title: 'The lakehouse is busy.', retryable: true };
    case 'timeout':
      return {
        title: 'The lakehouse took too long to respond.',
        retryable: true,
      };
    case 'source_unavailable':
      return { title: 'The lakehouse isn’t responding.', retryable: true };
    default:
      return {
        title: navigator.onLine
          ? 'The data couldn’t be loaded.'
          : 'You’re offline.',
        retryable: true,
      };
  }
}

export type SectionResult<Data, Input> = {
  view: DataView<Data, Input>;
  /** Actual request activity, including retries with retained data. */
  refreshing?: boolean;
  refetch: () => unknown;
};

export type DataSectionProps<Data, Input = unknown> = {
  children: (data: Data, displayedInput: Input) => ReactNode;
  /** Placeholder layout for an initial request; use the ready view's grid without copied values. */
  loadingFallback: ReactNode;
  error?: { title: ReactNode; description?: ReactNode; onRetry?: () => void };
  label?: string;
  /** `none` when the page reports this result's request state; `inline` otherwise. */
  notice: 'none' | 'inline';
} & (
  | {
      result: SectionResult<Data, Input> & { emptyFallback: EmptyContent };
      emptyFallback?: EmptyContent;
    }
  | { result: SectionResult<Data, Input>; emptyFallback: EmptyContent }
) &
  Omit<ComponentProps<'div'>, 'children'>;

/** One request boundary for any number of cards. `DataBoundary` exposes the lower-level
 * view-state slots internally. The primary DataApp request uses page-level feedback. */
export function DataSectionBoundary<Data, Input>({
  result,
  children,
  emptyFallback,
  loadingFallback,
  error,
  label,
  notice,
  ...props
}: DataSectionProps<Data, Input>) {
  const fallback =
    emptyFallback ??
    ('emptyFallback' in result ? result.emptyFallback : undefined);
  assertAuthoring(
    fallback,
    'A section needs an empty fallback from its result or props.'
  );
  const retry = error?.onRetry ?? (() => void result.refetch());

  return (
    <DataBoundary
      {...props}
      view={result.view}
      refreshing={result.refreshing}
      role={label ? 'region' : undefined}
      aria-label={label}
      notice={notice}
      loadingFallback={loadingFallback}
      emptyFallback={<EmptyState {...fallback} />}
      onRetry={retry}
      failure={failed => {
        const presentation = errorPresentation(failed.error);
        const stale = failed.kind === 'stale-error';
        const { title, description } = stale
          ? { title: failed.message }
          : (error ?? presentation);
        const recoverable =
          stale || error?.onRetry !== undefined || presentation.retryable;

        return (
          <StatusPanel
            title={title}
            description={description}
            action={
              recoverable && (
                <RecoveryButton onClick={retry}>Retry</RecoveryButton>
              )
            }
          />
        );
      }}
    >
      {children}
    </DataBoundary>
  );
}
