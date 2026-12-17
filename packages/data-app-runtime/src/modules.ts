/** The runtime script's global function, which runs an app bundle. */
export const RUNTIME_GLOBAL = '__altertableDataAppRuntime';

/** Imports the runtime provides. Anything else stays in the app bundle. */
export const RUNTIME_MODULES = [
  'react',
  'react/jsx-runtime',
  'react-dom',
  'react-dom/client',
  '@altertable/data-app',
  '@altertable/data-app/appearance',
  '@altertable/data-app/client',
  '@altertable/data-app/config',
  '@altertable/data-app/contract',
  '@altertable/data-app/format',
  '@altertable/data-app-react',
  '@altertable/data-app-react/ui',
  '@altertable/data-app-visualization',
] as const;

export type RuntimeModule = (typeof RUNTIME_MODULES)[number];
