import { type DataAppConfig } from '@altertable/data-app/config';
import { assertAuthoring } from '@altertable/data-app/internal';
import { createContext, use } from 'react';

export const DataAppContext = createContext<DataAppConfig | null>(null);

export function useDataApp() {
  const app = use(DataAppContext);
  assertAuthoring(app, 'Data app components require <DataAppProvider>.');
  return app;
}
