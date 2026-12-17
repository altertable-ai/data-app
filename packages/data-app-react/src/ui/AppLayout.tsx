import { classNames } from '@altertable/data-app-visualization/internal';
import { TooltipProvider } from '@altertable/data-app-visualization/internal';
import { type ReactNode, type ComponentProps } from 'react';

import { AppFooter } from './AppFooter.tsx';

export type AppLayoutProps = {
  children: ReactNode;
  footerActions?: ReactNode;
  footer?: ReactNode;
} & Omit<ComponentProps<'main'>, 'children'>;

/**
 * Native props target `<main>`. The shell owns its wrapper and tooltip defaults.
 */
export function AppLayout({
  children,
  footerActions,
  footer,
  className,
  ...props
}: AppLayoutProps) {
  return (
    <TooltipProvider>
      <div className="altertable-app-layout">
        <main
          {...props}
          className={classNames('altertable-app-main', className)}
        >
          {children}
        </main>
        {footer === undefined ? <AppFooter>{footerActions}</AppFooter> : footer}
      </div>
    </TooltipProvider>
  );
}
