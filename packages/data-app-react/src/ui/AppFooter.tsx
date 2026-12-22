import { classNames } from '@altertable/data-app-visualization/internal';
import { type ComponentProps } from 'react';

import { AltertableLogo } from './AltertableLogo.tsx';

export type AppFooterProps = ComponentProps<'footer'>;

/** `children` fills the action slot beside the attribution. */
export function AppFooter({ children, className, ...props }: AppFooterProps) {
  return (
    <footer
      {...props}
      className={classNames('altertable-app-footer', className)}
    >
      <div className="altertable-app-footer-inner">
        <div className="altertable-app-footer-actions">{children}</div>
        <a
          data-atbl-focus="ring"
          data-atbl-control="action"
          href="https://altertable.ai/?utm_source=data_app&utm_medium=referral&utm_campaign=powered_by"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Powered by Altertable"
        >
          <span>Powered by</span>
          <AltertableLogo className="altertable-app-footer-logo" />
        </a>
      </div>
    </footer>
  );
}
