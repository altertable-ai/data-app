import { RUNTIME_GLOBAL, RUNTIME_MODULES } from './modules.ts';

// The package build embeds its version.
declare const DATA_APP_RUNTIME_VERSION: string;

/** The runtime version bundles need. Save it with each bundle. */
export const dataAppRuntimeVersion: string = DATA_APP_RUNTIME_VERSION;

/**
 * Bundler options that use the shared runtime instead of bundling React and the SDK. Apply them
 * together. Add other banners after `banner` and other footers before `footer`.
 */
export const dataAppBundleOptions: {
  readonly format: 'cjs';
  /** Modules the runtime provides. */
  readonly external: string[];
  /** Opens the bundle's wrapper. */
  readonly banner: string;
  /** Closes the wrapper. */
  readonly footer: string;
} = {
  format: 'cjs',
  external: [...RUNTIME_MODULES],
  banner: `${RUNTIME_GLOBAL}(function (require, module, exports) {\n`,
  footer: '\n});',
};
