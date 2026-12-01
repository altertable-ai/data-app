import { RUNTIME_GLOBAL, RUNTIME_MODULES } from './modules.ts';

/** The subset of esbuild's plugin API this plugin uses. */
type EsbuildPluginBuild = {
  initialOptions: {
    format?: 'iife' | 'cjs' | 'esm';
    banner?: { [type: string]: string };
    footer?: { [type: string]: string };
    supported?: Record<string, boolean>;
  };
  onResolve(
    options: { filter: RegExp },
    callback: (args: { path: string }) => { path: string; external: true }
  ): void;
};

/**
 * esbuild plugin that uses the shared runtime instead of bundling React and the SDK. Register
 * before plugins that handle every import.
 */
export function dataAppRuntimePlugin(): {
  name: string;
  setup(build: EsbuildPluginBuild): void;
} {
  return {
    name: 'altertable-data-app-runtime',
    setup(build) {
      const { initialOptions } = build;
      initialOptions.format = 'cjs';
      initialOptions.banner = {
        ...initialOptions.banner,
        js: `${RUNTIME_GLOBAL}(function (require, module, exports) {\n${initialOptions.banner?.js ?? ''}`,
      };
      initialOptions.footer = {
        ...initialOptions.footer,
        js: `${initialOptions.footer?.js ?? ''}\n});`,
      };
      // Dynamic imports must use the wrapper's `require`.
      initialOptions.supported = {
        ...initialOptions.supported,
        'dynamic-import': false,
      };
      // esbuild's `external` option would also match subpaths.
      build.onResolve(
        { filter: new RegExp(`^(?:${RUNTIME_MODULES.join('|')})$`) },
        ({ path }) => ({ path, external: true })
      );
    },
  };
}
