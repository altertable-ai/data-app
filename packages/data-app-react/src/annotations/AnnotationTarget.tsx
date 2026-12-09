import { type ComponentProps } from 'react';

import { type WidgetEvidence } from '../ui/WidgetEvidence.ts';
import { getAnnotationProps } from './getAnnotationProps.ts';

export type AnnotationTargetProps = ComponentProps<'div'> & {
  annotationId: string;
  label: string;
  evidence?: WidgetEvidence;
};

/** A stable feedback target for app-owned content outside the built-in widgets. */
export function AnnotationTarget({
  annotationId,
  label,
  evidence,
  ...props
}: AnnotationTargetProps) {
  return (
    <div
      {...props}
      {...getAnnotationProps({
        id: annotationId,
        label,
        evidence,
        kind: 'element',
      })}
    />
  );
}
