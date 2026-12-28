import { type ReactNode } from 'react';

import { sentence } from './presentation.ts';

export type StatusPanelProps = {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
};

/** Why data is missing, in a sentence, and how to recover. */
export function StatusPanel({ title, description, action }: StatusPanelProps) {
  return (
    <div className="altertable-status-panel" role="alert">
      {typeof title === 'string' ? sentence(title) : title} {description}{' '}
      {action}
    </div>
  );
}
