import { classNames } from '@altertable/data-app-visualization/internal';
import { type ReactNode, type ComponentProps } from 'react';

export type AppScopeProps = {
  organization: string;
  environment: string;
  children?: ReactNode;
} & Omit<ComponentProps<'div'>, 'children'>;

export function AppScope({
  organization,
  environment,
  children,
  className,
  ...props
}: AppScopeProps) {
  return (
    <div {...props} className={classNames('altertable-app-scope', className)}>
      <span className="altertable-app-scope-organization">{organization}</span>
      <span className="altertable-app-scope-environment">{environment}</span>
      {children}
    </div>
  );
}
