import { type DataView } from '@altertable/data-app/internal';

import { Toast } from './Toast.tsx';
import { useDelayedLoading } from './useDelayedLoading.ts';

type DataViewToastProps<Data, Input> = {
  view: DataView<Data, Input>;
  refreshing?: boolean;
  onRetry?: () => void;
};

/** Page-level refresh failures. Routine activity belongs to the toolbar. */
export function DataViewToast<Data, Input>({
  view,
  refreshing,
  onRetry,
}: DataViewToastProps<Data, Input>) {
  const failure =
    view.kind === 'stale-error' && !refreshing ? view.message : undefined;
  const settled = useDelayedLoading(failure !== undefined, 3000);

  if (!settled || failure === undefined) return null;
  return <Toast onRetry={onRetry}>Couldn’t refresh. {failure}</Toast>;
}
