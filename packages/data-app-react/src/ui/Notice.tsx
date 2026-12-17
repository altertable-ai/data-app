import { classNames } from '@altertable/data-app-visualization/internal';
import { AppIcon } from '@altertable/data-app-visualization/internal';
import { type ReactNode, type ComponentProps } from 'react';

export type NoticeProps = {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
} & Omit<ComponentProps<'aside'>, 'title' | 'children'>;

/** Quiet contextual feedback with an optional action. Content wraps before its action on narrow containers. */
export function Notice({
  title,
  description,
  action,
  className,
  ...props
}: NoticeProps) {
  return (
    <aside {...props} className={classNames('altertable-notice', className)}>
      <AppIcon name="info" size={16} className="altertable-notice-icon" />
      <div
        className="altertable-notice-content"
        aria-live="polite"
        aria-atomic="true"
      >
        <strong>{title}</strong>
        {description && <p>{description}</p>}
      </div>
      {action && <div className="altertable-notice-action">{action}</div>}
    </aside>
  );
}
