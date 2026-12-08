import { ShimmerText } from './ShimmerText.tsx';
import { useDelayedLoading } from './useDelayedLoading.ts';

type LoadingStatusProps = { label: string };

export function LoadingStatus({ label }: LoadingStatusProps) {
  const showLabel = useDelayedLoading(true);
  return (
    <output
      className="altertable-loading-status"
      data-visible={showLabel || undefined}
    >
      {showLabel ? <ShimmerText>{label}</ShimmerText> : null}
    </output>
  );
}
