import { Button } from '@altertable/data-app-visualization/internal';
import { type ReactNode } from 'react';

export type StatusPanelProps = {
  title: ReactNode;
  description?: ReactNode;
  action?: {
    label: string;
    disabled?: boolean;
    onClick: (button: Element) => void;
  };
};

/** Why data is missing, in a sentence, and how to recover. */
export function StatusPanel({ title, description, action }: StatusPanelProps) {
  return (
    <div className="altertable-status-panel" role="alert">
      {typeof title === 'string' ? sentence(title) : title}
      {description && <> {description}</>}
      {action && (
        <>
          {' '}
          <Button
            variant="inline"
            disabled={action.disabled}
            onClick={event => action.onClick(event.currentTarget)}
          >
            {action.label}
          </Button>
        </>
      )}
    </div>
  );
}

/** Authors write titles without a period, but here more words can follow one. */
function sentence(text: string) {
  return /[.!?…]$/.test(text) ? text : `${text}.`;
}
