import { type DisclosedQuery } from '@altertable/data-app/contract';
import { createContext, use } from 'react';

import { type AboutEmpty } from './AboutData.tsx';
import { type DataContext } from './data-context.ts';

export type InspectionDefaults = {
  dataContext: DataContext;
  empty?: AboutEmpty;
  queries?: DisclosedQuery[];
};

export const InspectionContext =
  /* @__PURE__ */ createContext<InspectionDefaults | null>(null);

export function useInspectionDefaults(): InspectionDefaults | null {
  return use(InspectionContext);
}
