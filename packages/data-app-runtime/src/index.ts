import { formatRuntimeReference } from '@altertable/data-app/internal';

import { RUNTIME_GLOBAL, RUNTIME_MODULES } from './modules.ts';

// The package build embeds the compiled script and its hashes.
declare const DATA_APP_RUNTIME_SCRIPT: string;
declare const DATA_APP_RUNTIME_FILE: string;
declare const DATA_APP_RUNTIME_INTEGRITY: string;

/** The classic script that provides React and the SDK to app bundles. */
export const dataAppRuntime: {
  /** Versioned, content-hashed file name. */
  readonly file: string;
  /** Subresource Integrity hash of `script`. */
  readonly integrity: string;
  readonly script: string;
} = {
  file: DATA_APP_RUNTIME_FILE,
  integrity: DATA_APP_RUNTIME_INTEGRITY,
  script: DATA_APP_RUNTIME_SCRIPT,
};

/**
 * Bundler options that use {@link dataAppRuntime} instead of bundling React and the SDK. Apply them
 * together. Add other banners after `banner` and other footers before `footer`.
 */
export const dataAppBundleOptions: {
  readonly format: 'cjs';
  /** Modules the runtime provides. */
  readonly external: string[];
  /** Records the runtime in the bundle's first line and opens its wrapper. */
  readonly banner: string;
  /** Closes the wrapper. */
  readonly footer: string;
} = {
  format: 'cjs',
  external: [...RUNTIME_MODULES],
  banner: `${formatRuntimeReference(dataAppRuntime)}${RUNTIME_GLOBAL}(function (require, module, exports) {\n`,
  footer: '\n});',
};
