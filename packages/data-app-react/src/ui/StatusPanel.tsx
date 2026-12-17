import { classNames } from '@altertable/data-app-visualization/internal';
import { AppIcon } from '@altertable/data-app-visualization/internal';
import { type ReactNode, type ComponentProps } from 'react';

export type StatusPanelProps = {
  status: 'loading' | 'empty' | 'error';
  title: ReactNode;
  description?: ReactNode;
  details?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
} & Omit<ComponentProps<'div'>, 'children' | 'title'>;

export function StatusPanel({
  status,
  title,
  description,
  details,
  action,
  children,
  className,
  role,
  ...props
}: StatusPanelProps) {
  return (
    <div
      {...props}
      className={classNames('altertable-status-panel', className)}
      data-status={status}
      role={role ?? (status === 'error' ? 'alert' : 'status')}
    >
      {status === 'error' && <AppIcon name="error" size={18} />}
      <div className="altertable-status-copy">
        <strong>{title}</strong>
        {description && <p>{description}</p>}
        {details && <small>{details}</small>}
        {children}
      </div>
      {action && <div className="altertable-status-action">{action}</div>}
    </div>
  );
}
