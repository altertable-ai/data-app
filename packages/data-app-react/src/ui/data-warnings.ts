import { appDiagnostics } from '@altertable/data-app/client';
import { useEffect, useId } from 'react';

/** Items kept for display and a summary of the skipped ones, without their values. */
export type CheckedData<Item> = {
  items: Item[];
  /** Skipped item counts by reason. */
  skipped: ReadonlyMap<string, number>;
  warning: string | undefined;
};

/** Keep the items whose check passes; `check` returns why an item is skipped. */
export function checkData<Item>(
  noun: string,
  items: readonly Item[],
  check: (item: Item) => string | undefined
): CheckedData<Item> {
  const kept: Item[] = [];
  const skipped = new Map<string, number>();
  for (const item of items) {
    const reason = check(item);
    if (reason === undefined) kept.push(item);
    else skipped.set(reason, (skipped.get(reason) ?? 0) + 1);
  }
  return {
    items: kept,
    skipped,
    warning: skippedMessage(noun, items.length, skipped),
  };
}

/** Summary for diagnostics, or undefined when nothing was skipped. */
export function skippedMessage(
  noun: string,
  total: number,
  skipped: ReadonlyMap<string, number>
) {
  if (!skipped.size) return undefined;
  let count = 0;
  const reasons: string[] = [];
  for (const [reason, n] of skipped) {
    count += n;
    reasons.push(`${n} ${reason}`);
  }
  return `Skipped ${count} of ${total} ${noun}: ${reasons.join(', ')}.`;
}

/** Track item IDs; a blank or repeated ID returns why the item is skipped. */
export function idCheck() {
  const ids = new Set<string>();
  return (id: string) => {
    if (!id.trim()) return 'with a blank ID';
    if (ids.has(id)) return 'with a duplicate ID';
    ids.add(id);
    return undefined;
  };
}

/** Report content that rendered without some of its data while it stays mounted. */
export function useDataWarning(name: string, warning: string | undefined) {
  const identity = useId();
  useEffect(() => {
    if (!warning) return;
    appDiagnostics.warn(name, warning, identity);
    return () => appDiagnostics.clear('data', name, identity);
  }, [name, warning, identity]);
}
