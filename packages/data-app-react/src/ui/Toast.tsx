import { Button } from '@altertable/data-app-visualization/internal';
import { AppIcon } from '@altertable/data-app-visualization/internal';
import { type ReactNode } from 'react';

type ToastProps = {
  children: ReactNode;
  onRetry?: () => void;
  position?: 'top' | 'bottom';
};

/** Page-level failure feedback for requests and toolbar actions. */
export function Toast({ children, onRetry, position = 'bottom' }: ToastProps) {
  return (
    <div className="altertable-data-view-toast-region" data-position={position}>
      <div className="altertable-data-view-toast" role="alert">
        <AppIcon name="error" size={16} />
        <span>{children}</span>
        {onRetry && <Button onClick={onRetry}>Try again</Button>}
      </div>
    </div>
  );
}
