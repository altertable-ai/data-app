import { classNames } from '@altertable/data-app-visualization/internal';
import { type ReactNode, type ComponentProps } from 'react';

export type AppHeaderProps = {
  scope?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  toolbar?: ReactNode;
  children?: ReactNode;
} & Omit<ComponentProps<'header'>, 'children' | 'title'>;

/** Page identity and actions; on narrow screens the scope shares a row with actions. */
export function AppHeader({
  scope,
  title,
  description,
  toolbar,
  children,
  className,
  ...props
}: AppHeaderProps) {
  return (
    <header
      {...props}
      className={classNames('altertable-app-header', className)}
    >
      <div className="altertable-app-header-heading">
        <div className="altertable-app-header-primary">
          <h1>{title}</h1>
          {scope && (
            <div className="altertable-app-header-context">
              <span
                className="altertable-app-header-connector"
                aria-hidden="true"
              >
                /
              </span>
              {scope}
            </div>
          )}
          {toolbar && (
            <div className="altertable-app-header-toolbar">{toolbar}</div>
          )}
        </div>
        {description && <p>{description}</p>}
        {children}
      </div>
    </header>
  );
}
