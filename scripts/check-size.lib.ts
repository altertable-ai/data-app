export type SizeBudget = { gzip: number; loadedBy: string };

export type SizeResult = {
  file: string;
  loadedBy: string;
  gzip: number;
  budget: number;
  status: 'over' | 'within' | 'well-under';
};

// Below this share of its budget, a file has room to lock in a saving.
const WELL_UNDER = 0.97;

export function compareSizes(
  budgets: Record<string, SizeBudget>,
  measure: (file: string) => number
): SizeResult[] {
  return Object.entries(budgets).map(([file, { gzip: budget, loadedBy }]) => {
    const gzip = measure(file);
    const status =
      gzip > budget
        ? 'over'
        : gzip < budget * WELL_UNDER
          ? 'well-under'
          : 'within';
    return { file, loadedBy, gzip, budget, status };
  });
}

function kilobytes(bytes: number) {
  return `${(bytes / 1000).toFixed(1)} kB`;
}

export function formatSizeResult(result: SizeResult): string {
  const size = `${kilobytes(result.gzip)} of ${kilobytes(result.budget)} gzip`;
  switch (result.status) {
    case 'over':
      return `✗ ${result.file}: ${size}, loaded by ${result.loadedBy}. Find what grew, or raise its budget in scripts/size-budgets.json and say why in the PR.`;
    case 'well-under':
      return `✓ ${result.file}: ${size}. Lower its budget to ${Math.ceil(result.gzip * 1.005)} to keep the saving.`;
    case 'within':
      return `✓ ${result.file}: ${size}`;
  }
}
