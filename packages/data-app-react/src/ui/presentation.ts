import { type DataReading } from '@altertable/data-app/internal';
import { type ReactNode } from 'react';

import { type WidgetEvidence } from './WidgetEvidence.ts';

export type EmptyContent = {
  title: ReactNode;
  description?: ReactNode;
  /** A relevant recovery action; omit when there is nothing the user can change. */
  action?: ReactNode;
};
export type SkeletonContent = {
  variant: 'metric' | 'panel' | 'ranking';
  /**
   * Placeholder rows, clamped to 0–100.
   * @default 4
   */
  rows?: number;
};

/** A bound widget must explain empty results and link the reading to its evidence. */
export type BoundWidgetReading<Data> = {
  reading: DataReading<Data>;
  isEmpty: (data: Data) => boolean;
  emptyFallback: EmptyContent;
  evidence: WidgetEvidence;
  skeleton?: SkeletonContent;
};

/** Authors write short messages without a period, but more words can follow one. */
export function sentence(text: string) {
  return /[.!?…]$/.test(text) ? text : `${text}.`;
}
