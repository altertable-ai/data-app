import { appDiagnostics, type AppWarning } from '@altertable/data-app/client';
import { createContext, use, useEffect, useId } from 'react';

/** The containing widget shows viewers each mounted warning, keyed by its source. */
const DataWarningsContext = createContext<
  ((identity: string, warning: string | undefined) => void) | undefined
>(undefined);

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

/** Report a warning while the reporting component stays mounted. */
function useAppWarning(
  kind: AppWarning['kind'],
  name: string,
  message: string | undefined,
  show?: (identity: string, warning: string | undefined) => void
) {
  const identity = useId();
  useEffect(() => {
    if (!message) return;
    appDiagnostics.warn(kind, name, message, identity);
    show?.(identity, message);
    return () => {
      appDiagnostics.clear(kind, name, identity);
      show?.(identity, undefined);
    };
  }, [kind, name, message, identity, show]);
}

/** Report content that rendered without some of its data, to diagnostics and to the
 * containing widget's viewers. */
export function useDataWarning(name: string, warning: string | undefined) {
  useAppWarning('data', name, warning, use(DataWarningsContext));
}

/** Report a prop that broke its contract while a safe default replaced it. The message
 * names the prop, the contract, and the default used. */
export function useAuthoringWarning(name: string, warning: string | undefined) {
  useAppWarning('authoring', name, warning);
}
