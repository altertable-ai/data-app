import { dataAppBundleOptions } from './bundler.ts';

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
 * esbuild plugin that applies {@link dataAppBundleOptions}. It also bundles subpaths the runtime
 * does not provide and supports dynamic imports. Register before plugins that handle every import.
 */
export function dataAppRuntimePlugin(): {
  name: string;
  setup(build: EsbuildPluginBuild): void;
} {
  return {
    name: 'altertable-data-app-runtime',
    setup(build) {
      const { initialOptions } = build;
      const { format, external, banner, footer } = dataAppBundleOptions;
      initialOptions.format = format;
      initialOptions.banner = {
        ...initialOptions.banner,
        js: banner + (initialOptions.banner?.js ?? ''),
      };
      initialOptions.footer = {
        ...initialOptions.footer,
        js: (initialOptions.footer?.js ?? '') + footer,
      };
      // Dynamic imports must use the wrapper's `require`.
      initialOptions.supported = {
        ...initialOptions.supported,
        'dynamic-import': false,
      };
      // esbuild's `external` option would also match subpaths.
      build.onResolve(
        { filter: new RegExp(`^(?:${external.join('|')})$`) },
        ({ path }) => ({ path, external: true })
      );
    },
  };
}
