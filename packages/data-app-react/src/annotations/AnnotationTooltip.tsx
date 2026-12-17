import { Tooltip } from '@altertable/data-app-visualization/internal';
import { type Theme } from '@altertable/data-app/appearance';
import { type ReactNode } from 'react';

type AnnotationTooltipProps = {
  content: ReactNode;
  children: ReactNode;
  theme?: Theme;
};

export function AnnotationTooltip({
  content,
  children,
  theme,
}: AnnotationTooltipProps) {
  return (
    <Tooltip
      content={
        <span
          className={
            theme
              ? 'altertable-annotation-bar-tooltip'
              : 'altertable-annotation-tooltip'
          }
          data-theme={theme}
        >
          {content}
        </span>
      }
    >
      {children}
    </Tooltip>
  );
}
