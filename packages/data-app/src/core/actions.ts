import { isRecord } from './record.ts';
import { isTimestamp } from './timestamp.ts';

/** Page actions an embedded app offers its host, replaced as a whole on every change.
 * An absent key means the app does not offer that action. */
export type DataAppActions = {
  /** Run `refresh`; while `refreshing`, run `cancelRefresh` if `cancellable`.
   * `updatedAt` is when the shown data was read, as an ISO timestamp. With
   * `updatedAtIsReference`, it is instead the time a relative date range was rounded
   * down to so page loads share cached results: show it as a time, not an age. */
  refresh?: {
    refreshing: boolean;
    cancellable: boolean;
    updatedAt?: string;
    updatedAtIsReference?: boolean;
  };
  /** Run `exportCsv`. `tables` names the datasets an action's `table` may select. */
  exportCsv?: { enabled: boolean; tables: readonly string[] };
  /** Run `aboutData` to open the data inspector. */
  aboutData?: { enabled: boolean };
};

/** A host request to run an offered page action. The app ignores unavailable actions. */
export type DataAppAction =
  | { type: 'refresh' }
  | { type: 'cancelRefresh' }
  /** Omit `table` to export every dataset, as a ZIP when there are several. */
  | { type: 'exportCsv'; table?: string }
  | { type: 'aboutData' };

const MAX_TABLES = 64;
const MAX_TABLE_NAME_LENGTH = 256;

function listable(tables: readonly unknown[]): tables is readonly string[] {
  return (
    tables.length <= MAX_TABLES &&
    tables.every(
      table =>
        typeof table === 'string' && table.length <= MAX_TABLE_NAME_LENGTH
    )
  );
}

/** The tables to offer a host by name: all of them, or none when there are more
 * than it accepts. Exporting every table works either way. */
export function offeredTables(names: readonly string[]): readonly string[] {
  return listable(names) ? names : [];
}

export function parseDataAppActions(value: unknown): DataAppActions {
  if (!isRecord(value)) throw new Error('Invalid actions.');
  const actions: DataAppActions = {};
  const { refresh, exportCsv } = value;
  if (refresh !== undefined) {
    if (
      !isRecord(refresh) ||
      typeof refresh.refreshing !== 'boolean' ||
      typeof refresh.cancellable !== 'boolean' ||
      (refresh.updatedAt !== undefined && !isTimestamp(refresh.updatedAt))
    )
      throw new Error('Invalid refresh action.');
    actions.refresh = {
      refreshing: refresh.refreshing,
      cancellable: refresh.cancellable,
      ...(refresh.updatedAt === undefined
        ? {}
        : {
            updatedAt: refresh.updatedAt,
            // Anything but `true` reads as an ordinary read time.
            ...(refresh.updatedAtIsReference === true && {
              updatedAtIsReference: true,
            }),
          }),
    };
  }
  if (exportCsv !== undefined) {
    if (
      !isRecord(exportCsv) ||
      typeof exportCsv.enabled !== 'boolean' ||
      !Array.isArray(exportCsv.tables) ||
      !listable(exportCsv.tables)
    )
      throw new Error('Invalid export action.');
    actions.exportCsv = {
      enabled: exportCsv.enabled,
      tables: [...exportCsv.tables],
    };
  }
  const { aboutData } = value;
  if (aboutData !== undefined) {
    if (!isRecord(aboutData) || typeof aboutData.enabled !== 'boolean')
      throw new Error('Invalid inspection action.');
    actions.aboutData = { enabled: aboutData.enabled };
  }
  return actions;
}

export function parseDataAppAction(value: unknown): DataAppAction {
  if (!isRecord(value)) throw new Error('Invalid action.');
  switch (value.type) {
    case 'refresh':
    case 'cancelRefresh':
    case 'aboutData':
      return { type: value.type };
    case 'exportCsv':
      if (value.table !== undefined && typeof value.table !== 'string')
        throw new Error('Invalid export table.');
      return value.table === undefined
        ? { type: 'exportCsv' }
        : { type: 'exportCsv', table: value.table };
    default:
      throw new Error('Unknown action.');
  }
}
