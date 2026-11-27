/**
 * Framework-neutral iframe hosting and sandboxed bundle initialization.
 * @module @altertable/data-app-embed
 * @see https://github.com/altertable-ai/data-app/blob/main/docs/embed.md
 */
export { attachDataAppBridge, type DataAppBridgeOptions } from './bridge.ts';
export {
  type DataAppHost,
  type DataAppConnection,
  type DataAppStatus,
  type DataAppDiagnostic,
} from './host.ts';
export { type DataAppSource } from './source.ts';
export { linkDataAppBundle } from './link-bundle.ts';
export { startDataAppBootstrap } from './bootstrap.ts';
export { createNavigationHandler } from './navigation.ts';
export {
  type DataAppPresentation,
  type DataAppWidgetCaptureState,
} from '@altertable/data-app/internal';
export {
  type DataAppAction,
  type DataAppActions,
  type DataAppLogger,
} from '@altertable/data-app/client';
export {
  createDataAppRepairSession,
  type DataAppRepairSession,
  type DataAppRepairState,
  type DataAppRepairOptions,
  type DataAppRepairStatus,
} from './repair.ts';

export { createExternalLinkHandler } from './external-link.ts';
