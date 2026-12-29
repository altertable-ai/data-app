import {
  isAnnotationPresentation,
  type DataAppAnnotationPresentation,
} from './annotations.ts';
import { type Theme } from './appearance.ts';
import { isRecord } from './record.ts';

/** Presentation owned by the parent shell, delivered only over a trusted bridge. */
export type DataAppPresentation = {
  surface: 'embedded' | 'standalone';
  theme: Theme;
  annotations?: DataAppAnnotationPresentation;
  /** `frame` (default): the parent sizes the iframe and the app scrolls inside it.
   * `content`: the iframe follows the app's content height and the parent page scrolls. */
  sizing?: 'frame' | 'content';
  /** The host handles `query:open`, so widget menus offer “Open in Query”. */
  openQuery?: boolean;
};

export function isDataAppPresentation(
  value: unknown
): value is DataAppPresentation {
  return (
    isRecord(value) &&
    (value.surface === 'embedded' || value.surface === 'standalone') &&
    (value.theme === 'light' || value.theme === 'dark') &&
    (value.annotations === undefined ||
      isAnnotationPresentation(value.annotations)) &&
    (value.sizing === undefined ||
      value.sizing === 'frame' ||
      value.sizing === 'content') &&
    (value.openQuery === undefined || typeof value.openQuery === 'boolean')
  );
}
