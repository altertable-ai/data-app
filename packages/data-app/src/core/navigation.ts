import { isRecord } from './record.ts';

/** App-owned URL state shared by controls, frame adapters, and host navigation. */
export type AppLocation = { search: string; hash: string };
export type HistoryMode = 'push' | 'replace';
export type NavigationUpdate = AppLocation & {
  mode: HistoryMode;
  title?: string;
};

export function validLocation(value: unknown): value is AppLocation {
  return (
    isRecord(value) &&
    typeof value.search === 'string' &&
    value.search.length <= 16_384 &&
    (value.search === '' || value.search.startsWith('?')) &&
    typeof value.hash === 'string' &&
    value.hash.length <= 4096 &&
    (value.hash === '' || value.hash.startsWith('#'))
  );
}
