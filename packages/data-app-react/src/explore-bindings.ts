import { assertAuthoring } from '@altertable/data-app/internal';
import { createContext } from 'react';

import {
  Dataset,
  type Metric,
  RegisteredBinding,
  type Breakdown,
  ExportDataset,
} from './bindings.ts';
import {
  DeclaredView,
  type ClientFilters,
  type ViewResult,
} from './view-runtime.tsx';

/** Any view's metric. Its actions depend on the view's input, so they are left out. */
export type AnyMetric = RegisteredBinding &
  Pick<Metric<never, never>, 'definition' | 'read'>;
/** A number, or rows that split one. */
export type ExploreBinding = AnyMetric | ExportDataset<never, never>;

export const ExploreContext = createContext<readonly ExploreBinding[]>([]);

export type ExploredMetric = {
  metric: AnyMetric;
  view: DeclaredView<unknown, unknown>;
};
export type ExploredBreakdown = Breakdown & {
  view: DeclaredView<unknown, unknown>;
};

/** A breakdown with its result. */
export type LoadedBreakdown = ExploredBreakdown & {
  result: ViewResult<unknown, unknown>;
};

/** What a panel offers about some terms, first the metric they name: that metric, and
 * the breakdowns that split it. Each must read the subject's filters, or a panel would
 * show it for other data than the subject's. */
export function explorable(
  bindings: readonly ExploreBinding[],
  subject: DeclaredView<unknown, unknown>,
  terms: readonly string[],
  own?: AnyMetric
): { number?: ExploredMetric; breakdowns: readonly ExploredBreakdown[] } {
  const offered = bindings.flatMap(binding => {
    const view = RegisteredBinding.owner(binding);
    return view instanceof DeclaredView &&
      missingFilters(subject, view).length === 0
      ? [{ binding, view }]
      : [];
  });
  const metrics: ExploredMetric[] = own
    ? [{ metric: own, view: subject }]
    : offered.flatMap(({ binding, view }) =>
        binding instanceof ExportDataset ? [] : [{ metric: binding, view }]
      );
  // A dataset's other columns may name terms too, but nothing splits those.
  const measured = new Set(
    [own, ...bindings].map(binding =>
      !binding || binding instanceof ExportDataset ? undefined : termOf(binding)
    )
  );
  for (const term of terms) {
    if (!measured.has(term)) continue;
    const breakdowns = offered.flatMap(({ binding, view }) => {
      const breakdown =
        binding instanceof ExportDataset
          ? Dataset.breakdown(binding, term)
          : undefined;
      if (!breakdown) return [];
      // A panel changes only the filters its subject reads.
      const { filters } = DeclaredView.definition(subject);
      const { filter } = breakdown;
      const drills = filter !== undefined && Object.hasOwn(filters, filter);
      return [{ ...breakdown, view, filter: drills ? filter : undefined }];
    });
    const number = metrics.find(({ metric }) => termOf(metric) === term);
    if (number || breakdowns.length > 0) return { number, breakdowns };
  }
  return { breakdowns: [] };
}

function termOf(metric: AnyMetric) {
  return metric.definition.evidence.glossaryIds?.[0];
}

/** The scope filters one view reads and another does not. */
function missingFilters(
  from: DeclaredView<unknown, unknown>,
  to: DeclaredView<unknown, unknown>
): readonly string[] {
  const { filters } = DeclaredView.definition(to);
  return Object.entries(DeclaredView.definition(from).filters).flatMap(
    ([name, filter]) =>
      filter.presentation?.group === 'display' || filters[name] === filter
        ? []
        : [name]
  );
}

/** A panel shows a metric's breakdowns together, and each may run a query. */
const maxBreakdowns = 6;

/** Explain a declaration that would leave a breakdown out of its metric's panel. */
export function assertExplorable(
  bindings: readonly ExploreBinding[],
  clientFilters: ClientFilters
) {
  const metrics: ExploredMetric[] = [];
  const datasets: {
    dataset: ExportDataset<never, never>;
    view: DeclaredView<unknown, unknown>;
  }[] = [];
  for (const binding of bindings) {
    const view = RegisteredBinding.owner(binding);
    assertAuthoring(
      view instanceof DeclaredView &&
        DeclaredView.definition(view).clientFilters === clientFilters,
      '`explore` takes metrics and datasets of views from the same createDataHooks() client.'
    );
    if (binding instanceof ExportDataset)
      datasets.push({ dataset: binding, view });
    else metrics.push({ metric: binding, view });
  }
  const unused = new Set(datasets);
  for (const { metric, view } of metrics) {
    const term = termOf(metric);
    if (term === undefined) continue;
    const { label } = metric.definition;
    const splits = datasets.filter(({ dataset }) =>
      Dataset.breakdown(dataset, term)
    );
    for (const split of splits) {
      unused.delete(split);
      const missing = missingFilters(view, split.view);
      assertAuthoring(
        missing.length === 0,
        `Dataset ${split.dataset.name} splits ${label}, so its operation must read the same filters. Add ${missing.join(', ')}.`
      );
    }
    assertAuthoring(
      splits.length <= maxBreakdowns,
      `${label} has ${splits.length} breakdowns in \`explore\`. Keep the ${maxBreakdowns} that explain it best.`
    );
  }
  for (const { dataset } of unused)
    assertAuthoring(
      false,
      `Dataset ${dataset.name} splits no metric in \`explore\`. Give its number the \`glossaryId\` of one that is.`
    );
}
