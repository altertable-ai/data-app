import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useState,
} from 'react';

import { knownTimeZone } from './time-zone.ts';

/** Where visualizations report data they could not draw and props that broke their
 * contract. Data apps connect it to their diagnostics; other hosts may log or ignore. */
export type WarningReporter = {
  warn(
    kind: WarningKind,
    name: string,
    message: string,
    identity: string
  ): void;
  clear(kind: WarningKind, name: string, identity: string): void;
};
export type WarningKind = 'data' | 'authoring';

/** Receives warnings from the visualizations it contains. Without one, warnings are dropped. */
export const WarningReporterContext = createContext<
  WarningReporter | undefined
>(undefined);

type HiddenItems = { name: string; hidden: number };

/** The containing widget collects hidden item counts by mounted source. */
export const HiddenItemsContext = createContext<
  ((identity: string, items: HiddenItems | undefined) => void) | undefined
>(undefined);

/** Collect hidden item counts for one widget. A source repeated under the same name, as in
 * an inspection view, counts once. */
export function useHiddenItemCount() {
  const [sources, setSources] = useState<ReadonlyMap<string, HiddenItems>>(
    () => new Map()
  );
  const report = useCallback(
    (identity: string, items: HiddenItems | undefined) =>
      setSources(previous => {
        const next = new Map(previous);
        if (items) next.set(identity, items);
        else next.delete(identity);
        return next;
      }),
    []
  );
  const byName = new Map<string, number>();
  for (const { name, hidden } of sources.values())
    byName.set(name, Math.max(hidden, byName.get(name) ?? 0));
  let hidden = 0;
  for (const count of byName.values()) hidden += count;
  return { hidden, report };
}

/** Items kept for display and a summary of the skipped ones, without their values. */
export type KeptItems<Item> = {
  items: Item[];
  /** Skipped item counts by reason. */
  skipped: ReadonlyMap<string, number>;
  warning: string | undefined;
};

/** Keep the items whose check passes; `check` returns why an item is skipped. */
export function keepItems<Item>(
  noun: string,
  items: readonly Item[],
  check: (item: Item) => string | undefined
): KeptItems<Item> {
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
    warning: describeSkipped(noun, items.length, skipped),
  };
}

/** Summary for diagnostics, or undefined when nothing was skipped. */
export function describeSkipped(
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

/** Whether a label has visible content. Rows straight from SQL may hold null where
 * their type promises text, so this checks the value, not its declared type. */
export function hasLabel(label: unknown) {
  if (typeof label === 'string') return !!label.trim();
  if (typeof label === 'number') return Number.isFinite(label);
  return label != null && typeof label !== 'boolean';
}

/** Track item IDs; a blank or repeated ID returns why the item is skipped. IDs are
 * typed as text, but rows straight from SQL may hold null. */
export function uniqueIds() {
  const ids = new Set<string>();
  return (id: string) => {
    if (typeof id !== 'string' || !id.trim()) return 'with a blank ID';
    if (ids.has(id)) return 'with a duplicate ID';
    ids.add(id);
    return undefined;
  };
}

/** Report a warning while the reporting component stays mounted. */
function useAppWarning(
  kind: WarningKind,
  name: string,
  message: string | undefined
) {
  const reporter = use(WarningReporterContext);
  const identity = useId();
  useEffect(() => {
    if (!message || !reporter) return;
    reporter.warn(kind, name, message, identity);
    return () => reporter.clear(kind, name, identity);
  }, [reporter, kind, name, message, identity]);
}

/** Report content that rendered without some of its data. Pass `hidden`, the number of
 * items left out, so the containing widget tells viewers. */
export function useDataWarning(
  name: string,
  warning: string | undefined,
  hidden?: number
) {
  useAppWarning('data', name, warning);
  const report = use(HiddenItemsContext);
  const identity = useId();
  useEffect(() => {
    if (!report || !hidden) return;
    report(identity, { name, hidden });
    return () => report(identity, undefined);
  }, [report, identity, name, hidden]);
}

/** Report a prop that broke its contract while a safe default replaced it. The message
 * names the prop, the contract, and the default used. */
export function useAuthoringWarning(name: string, warning: string | undefined) {
  useAppWarning('authoring', name, warning);
}

/** The zone a chart asked for, or UTC with a warning when no zone has its name. */
export function useTimeZone(name: string, timeZone = 'UTC'): string {
  const known = knownTimeZone(timeZone);
  useAuthoringWarning(
    name,
    known === timeZone
      ? undefined
      : `timeZone "${timeZone}" is not an IANA time zone, such as "Europe/Paris"; using UTC.`
  );
  return known;
}

/** Keep the items a component can draw and report the rest, so viewers see how many were
 * left out. `check` returns why an item is skipped; `unique` rejects blank and repeated IDs.
 * Returns `items` itself when nothing is skipped, so memoized consumers keep their inputs. */
export function useShownItems<Item>(
  name: string,
  noun: string,
  items: readonly Item[],
  check: (
    item: Item,
    unique: (id: string) => string | undefined
  ) => string | undefined
): readonly Item[] {
  // Checked once per items array, so the kept items keep their identity across
  // renders and memos downstream of them hold. `check` is a fixed rule per
  // call site, written inline.
  const checked = useMemo(() => {
    const unique = uniqueIds();
    return keepItems(noun, items, item => check(item, unique));
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [noun, items]);
  useDataWarning(name, checked.warning, items.length - checked.items.length);
  return checked.warning ? checked.items : items;
}
