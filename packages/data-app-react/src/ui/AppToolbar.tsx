import { classNames } from '@altertable/data-app-visualization/internal';
import { AppIcon } from '@altertable/data-app-visualization/internal';
import { type DataView } from '@altertable/data-app/internal';
import { type ComponentProps, type ReactNode } from 'react';

import { type CsvExportSource } from './csv-export.ts';
import { ExportControl } from './ExportControl.tsx';
import { IconButton } from './IconButton.tsx';
import { LiveControl, type LiveControlProps } from './LiveControl.tsx';
import { PresentStory } from './PresentStory.tsx';
import { RefreshControl } from './RefreshControl.tsx';
import { shortcuts, useShortcut } from './shortcuts.ts';
import { useDelayedLoading } from './useDelayedLoading.ts';

export type AppToolbarProps = {
  children?: ReactNode;
  end?: ReactNode;
  updatedAt?: ReactNode;
  requestState?: DataView<unknown, unknown>['kind'];
  refresh?: {
    refreshing: boolean;
    onRefresh: () => void;
    onCancel?: () => void;
    label?: string;
    tooltip?: ReactNode;
  };
  live?: LiveControlProps;
  aboutData?: ReactNode;
  /** Null reserves a disabled story action while its findings are unavailable. */
  story?: ComponentProps<typeof PresentStory> | null;
  /** Null reserves a disabled export action while its data is unavailable. */
  csvExport?: CsvExportSource | null;
} & Omit<ComponentProps<'div'>, 'children'>;

/** Header actions only. Put reader-controlled inputs in DataApp filters below the header.
 * Observation time, or an initial loading status, sits before Refresh. Children prepend app controls in the right
 * cluster; end follows the built-in actions. Live sits beside Refresh when supplied. Refresh also
 * answers Alt/Option+R and uses the button to cancel a running request when onCancel is provided;
 * refresh.tooltip overrides its static label. All built-in controls are optional. */
export function AppToolbar({
  children,
  updatedAt,
  requestState,
  refresh,
  live,
  aboutData,
  story,
  csvExport,
  end,
  className,
  role = 'group',
  'aria-label': ariaLabel = 'Page actions',
  ...props
}: AppToolbarProps) {
  const showLoading = useDelayedLoading(requestState === 'loading');
  const observation =
    requestState === 'loading' ? (
      <output style={{ visibility: showLoading ? 'visible' : 'hidden' }}>
        Loading data
      </output>
    ) : (
      updatedAt
    );
  const refreshLabel =
    refresh?.refreshing && refresh.onCancel ? 'Cancel refresh' : 'Refresh data';

  function runRefresh() {
    if (refresh && !refresh.refreshing) refresh.onRefresh();
  }

  function activateRefresh() {
    if (!refresh) return;
    if (refresh.refreshing) refresh.onCancel?.();
    else refresh.onRefresh();
  }
  useShortcut(shortcuts.refresh, runRefresh, !!refresh);

  return (
    <div
      {...props}
      className={classNames('altertable-app-toolbar', className)}
      role={role}
      aria-label={ariaLabel}
    >
      <div className="altertable-app-toolbar-actions">
        {children}
        {!refresh && observation && (
          <span className="altertable-app-toolbar-updated">{observation}</span>
        )}
        {refresh && (
          <RefreshControl
            refreshing={refresh.refreshing}
            status={requestState === 'loading' ? undefined : updatedAt}
            label={
              requestState === 'loading'
                ? 'Loading data'
                : requestState === 'updating'
                  ? 'Updating data'
                  : refresh.label
            }
          >
            <IconButton
              icon="refresh"
              variant="elevated"
              label={refreshLabel}
              shortcut={shortcuts.refresh}
              tooltip={
                refresh.refreshing && refresh.onCancel
                  ? 'Cancel refresh'
                  : refresh.tooltip
              }
              onClick={activateRefresh}
            >
              <AppIcon name="refresh" className="altertable-refresh-idle" />
              <AppIcon name="loading" className="altertable-refresh-loading" />
              {refresh.onCancel && (
                <AppIcon
                  name="stop"
                  className="altertable-refresh-cancel"
                  fill="currentColor"
                  strokeWidth={0}
                />
              )}
            </IconButton>
          </RefreshControl>
        )}
        {live && <LiveControl {...live} />}
        {aboutData}
        {csvExport !== undefined && (
          <ExportControl csv={csvExport ?? undefined} />
        )}
        {story !== undefined &&
          (story ? (
            <PresentStory {...story} />
          ) : (
            <IconButton
              icon="present"
              variant="elevated"
              label="Present story"
              disabled
            />
          ))}
        {end}
      </div>
    </div>
  );
}
