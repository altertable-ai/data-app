import {
  type DataAppAction,
  type DataAppActions,
} from '@altertable/data-app/client';
import { type DisclosedQuery } from '@altertable/data-app/contract';
import { offeredTables } from '@altertable/data-app/internal';
import { useEffect, useEffectEvent, useState } from 'react';

import { AboutData } from './AboutData.tsx';
import { type CsvExportSource } from './csv-export.ts';
import { type DataContext } from './data-context.ts';
import { useCsvExport } from './ExportControl.tsx';
import { type InstalledTransport } from './useDataAppTransport.ts';

export type HostActionsProps = {
  transport: InstalledTransport;
  refresh?: {
    refreshing: boolean;
    onRefresh: () => void;
    onCancel?: () => void;
    updatedAt?: number;
    updatedAtIsReference?: boolean;
  };
  /** Null offers a disabled export while its data is unavailable. */
  csvExport?: CsvExportSource | null;
  dataContext: DataContext;
  queries?: DisclosedQuery[];
};

/** Offers page actions to the embedding host instead of a toolbar, and renders the
 * surfaces those actions open: the inspection sheet and export errors. */
export function HostActions({
  transport,
  refresh,
  csvExport,
  dataContext,
  queries,
}: HostActionsProps) {
  const [aboutOpen, setAboutOpen] = useState(false);
  const exporter = useCsvExport(csvExport ?? undefined);
  const actions: DataAppActions = {
    ...(refresh && {
      refresh: {
        refreshing: refresh.refreshing,
        cancellable: refresh.onCancel !== undefined,
        ...(refresh.updatedAt !== undefined && {
          updatedAt: new Date(refresh.updatedAt).toISOString(),
          ...(refresh.updatedAtIsReference && { updatedAtIsReference: true }),
        }),
      },
    }),
    ...(csvExport !== undefined && {
      exportCsv: {
        enabled: !!csvExport?.tables.length && exporter.status !== 'pending',
        tables: offeredTables(csvExport?.tables.map(table => table.name) ?? []),
      },
    }),
    aboutData: { enabled: true },
  };

  // Report the latest offer after every render; the transport skips unchanged sets.
  // Bootstraps that predate page actions lack these methods, so the app offers none.
  useEffect(() => {
    transport.setActions?.(actions);
  });
  useEffect(() => () => transport.setActions?.({}), [transport]);

  const run = useEffectEvent((action: DataAppAction) => {
    switch (action.type) {
      case 'refresh':
        if (refresh && !refresh.refreshing) refresh.onRefresh();
        break;
      case 'cancelRefresh':
        if (refresh?.refreshing) refresh.onCancel?.();
        break;
      case 'exportCsv': {
        const table =
          action.table === undefined
            ? undefined
            : csvExport?.tables.find(item => item.name === action.table);
        if (action.table === undefined || table) void exporter.download(table);
        break;
      }
      case 'aboutData':
        setAboutOpen(true);
        break;
    }
  });
  useEffect(() => transport.onAction?.(action => run(action)), [transport]);

  return (
    <>
      {exporter.errorToast}
      <AboutData
        id="data"
        trigger={false}
        open={aboutOpen}
        onOpenChange={setAboutOpen}
        dataContext={dataContext}
        queries={queries}
      />
    </>
  );
}
