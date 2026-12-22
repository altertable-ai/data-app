import { AppIcon } from '@altertable/data-app-visualization/internal';
import { type ReactNode } from 'react';

export type StatusPanelProps = {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
};

/** What failed where data should be, and how to recover. */
export function StatusPanel({ title, description, action }: StatusPanelProps) {
  return (
    <div className="altertable-status-panel" role="alert">
      <AppIcon name="error" size={18} />
      <div className="altertable-status-copy">
        <strong>{title}</strong>
        {description && <p>{description}</p>}
      </div>
      {action && <div className="altertable-status-action">{action}</div>}
    </div>
  );
}
