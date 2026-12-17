import * as dataApp from '@altertable/data-app';
import * as dataAppReact from '@altertable/data-app-react';
import * as ui from '@altertable/data-app-react/ui';
import * as visualization from '@altertable/data-app-visualization';
import * as appearance from '@altertable/data-app/appearance';
import * as client from '@altertable/data-app/client';
import * as config from '@altertable/data-app/config';
import * as contract from '@altertable/data-app/contract';
import * as format from '@altertable/data-app/format';
import * as react from 'react';
import * as reactDom from 'react-dom';
import * as reactDomClient from 'react-dom/client';
import * as jsxRuntime from 'react/jsx-runtime';

import { RUNTIME_GLOBAL, type RuntimeModule } from './modules.ts';

const modules = {
  react,
  'react/jsx-runtime': jsxRuntime,
  'react-dom': reactDom,
  'react-dom/client': reactDomClient,
  '@altertable/data-app': dataApp,
  '@altertable/data-app/appearance': appearance,
  '@altertable/data-app/client': client,
  '@altertable/data-app/config': config,
  '@altertable/data-app/contract': contract,
  '@altertable/data-app/format': format,
  '@altertable/data-app-react': dataAppReact,
  '@altertable/data-app-react/ui': ui,
  '@altertable/data-app-visualization': visualization,
} satisfies Record<RuntimeModule, object>;

function requireModule(name: string) {
  if (!Object.hasOwn(modules, name))
    throw new Error(`The data app runtime does not provide "${name}".`);

  return modules[name as RuntimeModule];
}

function runBundle(
  bundle: (
    require: typeof requireModule,
    module: { exports: object },
    exports: object
  ) => void
) {
  const module = { exports: {} };
  bundle(requireModule, module, module.exports);
}

Object.defineProperty(globalThis, RUNTIME_GLOBAL, { value: runBundle });
