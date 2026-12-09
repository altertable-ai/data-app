import { getDataAppTransport } from '@altertable/data-app/client';
import { downloadBlob } from '@altertable/data-app/internal';
import { strToU8, zipSync } from 'fflate';

export type CsvCell = string | number | boolean | null | undefined;

/** One named dataset with ordered columns and raw displayed values. */
export type CsvTable = {
  name: string;
  columns: readonly string[];
  rows: readonly (readonly CsvCell[])[];
};

/** All distinct datasets in the displayed result; filename names the download. */
export type CsvExport = {
  filename: string;
  tables: readonly [CsvTable, ...CsvTable[]];
};

/** Internal download plan: toolbar and host actions read names without preparing rows. */
export type CsvTableSource = CsvTable | { name: string; read: () => CsvTable };
export type CsvExportSource = {
  filename: string;
  tables: readonly [CsvTableSource, ...CsvTableSource[]];
};

function readTable(table: CsvTableSource): CsvTable {
  return 'read' in table ? table.read() : table;
}

function formatCsv({
  columns,
  rows,
}: Pick<CsvTable, 'columns' | 'rows'>): string {
  if (!columns.length) throw new Error('CSV export needs at least one column.');
  if (rows.some(row => row.length !== columns.length))
    throw new Error('CSV rows must match the export columns.');
  function cell(value: CsvCell): string {
    if (value === null || value === undefined) return '';
    let text = String(value);
    if (typeof value === 'string' && /^[\s]*[=+\-@]|^[\t\r\n]/.test(text))
      text = `'${text}`;
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  }
  return (
    [columns, ...rows].map(row => row.map(cell).join(',')).join('\r\n') + '\r\n'
  );
}

function filenameWithExtension(name: string, extension: 'csv' | 'zip'): string {
  const filename = name.toLowerCase().endsWith(`.${extension}`)
    ? name
    : `${name.replace(/\.(?:csv|zip)$/i, '')}.${extension}`;
  if (!name.trim() || filename.length > 255 || /[\p{Cc}\\/]/u.test(filename))
    throw new Error('Export filenames must be nonempty names without paths.');
  return filename;
}

function createCsvDownload(
  data: CsvExportSource,
  selectedTable?: CsvTableSource
): { filename: string; blob: Blob; route: 'export:csv' | 'export:zip' } {
  if (!data.tables.length)
    throw new Error('CSV export needs at least one dataset.');
  const namedTables = data.tables.map(table => ({
    table,
    name: filenameWithExtension(table.name, 'csv'),
  }));
  if (
    new Set(namedTables.map(({ name }) => name.toLowerCase())).size !==
    namedTables.length
  )
    throw new Error('CSV dataset names must be unique.');
  const table =
    selectedTable ?? (data.tables.length === 1 ? data.tables[0] : undefined);
  if (table)
    return {
      filename: filenameWithExtension(
        selectedTable ? table.name : data.filename,
        'csv'
      ),
      blob: new Blob(['\uFEFF' + formatCsv(readTable(table))], {
        type: 'text/csv;charset=utf-8',
      }),
      route: 'export:csv',
    };
  const files = Object.fromEntries(
    namedTables.map(({ table: dataset, name }) => [
      name,
      strToU8('\uFEFF' + formatCsv(readTable(dataset))),
    ])
  );
  return {
    filename: filenameWithExtension(data.filename, 'zip'),
    blob: new Blob([zipSync(files, { level: 1 })], { type: 'application/zip' }),
    route: 'export:zip',
  };
}

export async function exportCsv(
  data: CsvExportSource,
  table?: CsvTableSource
): Promise<void> {
  const { filename, blob, route } = createCsvDownload(data, table);
  const transport = getDataAppTransport();
  if (transport) {
    await transport.request({ route, payload: { filename, blob } });
    return;
  }
  downloadBlob({ filename, blob });
}
