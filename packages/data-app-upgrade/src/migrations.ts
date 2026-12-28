import { moveFilterImports } from './move-filter-imports.ts';
import { removeStories, reviewStories } from './remove-stories.ts';
import { reviewCharts } from './review-charts.ts';

type MigrationStep = { id: string; supersededIn?: string } & (
  | { rewrite: (source: string) => string }
  | { pattern: RegExp; message: string }
  | { review: (source: string) => string | undefined }
);

export const migrationsByVersion: Readonly<
  Record<string, readonly MigrationStep[]>
> = {
  '0.76.0': [
    {
      id: 'calendar-date-ranges',
      pattern:
        /\b(?:DateRangePicker|DateRangeRequest|dateRangeVariable|defineDateRangeContract)\b/,
      message:
        'Review date bounds, reporting timezones, and SQL predicates when moving to datetime ranges.',
    },
  ],
  '0.77.0': [
    {
      id: 'move-filter-imports',
      rewrite: moveFilterImports,
    },
    {
      id: 'operation-filters-and-views',
      pattern:
        /\b(?:defineDataView|defineTimeView|defineFacetFilter|defineDateRangeContract|dateTimeRangeVariable|searchVariable|choiceVariable|multiChoiceVariable|variableInput|parseEmptyInput)\b/,
      message:
        'Review operation inputs, filter defaults, and widget query scope against the new view API.',
    },
  ],
  '0.78.0': [
    {
      id: 'registered-query-client',
      pattern: /\b(?:serveLocalApp|createDataClient|defineDataQueryRoute)\b/,
      message:
        'Review how app operations use the registered-query client and how local apps serve queries.',
    },
    {
      id: 'embedded-page-actions',
      pattern:
        /\b(?:DataAppBridge|attachDataAppBridge|toolbarActions|footerActions)\b/,
      message:
        'Review custom page actions and move embedded controls into the host where needed.',
    },
  ],
  '0.79.0': [
    {
      id: 'unbound-ui-widgets',
      pattern:
        /import\s*(?:type\s*)?\{[^}]*\b(?:DataApp|DataValue|MetricWidget|TableWidget|TextWidget|VisualizationWidget)(?:Props)?\b[^}]*\}\s*from\s*['"]@altertable\/data-app-react\/ui['"]/,
      message:
        'Bind these widgets to a view: `@altertable/data-app-react/ui` no longer exports unbound `DataApp`, `DataValue`, `MetricWidget`, `TableWidget`, `TextWidget`, or `VisualizationWidget`.',
    },
    {
      id: 'empty-row-views',
      pattern: /\bdefine(?:Detail)?View\(/,
      message:
        "Review views that return rows without `isEmpty`: a result with no rows now shows the view's empty state.",
    },
  ],
  '0.81.0': [
    {
      id: 'client-queries-by-id',
      pattern: /\b(?:Lakehouse|SqlLakehouse|localLakehouse|queryAll)\b/,
      message:
        'Review custom lakehouses and hand-written operations: clients now run registered queries by ID through `queryAllById()`.',
    },
  ],
  '0.82.0': [
    {
      id: 'declared-story-findings',
      supersededIn: '0.85.0',
      pattern: /\bBoundStory\b|\bstory\s*[=:]|\.finding\(/,
      message:
        'Declare story findings with `view.finding()` and list them in `story`. Replace `dataContext.finding()` and `BoundStory`.',
    },
  ],
  '0.84.0': [
    {
      id: 'visible-text-names',
      pattern: /getByRole\(\s*['"](?:region|button)['"]/,
      message:
        'Controls are now named by their visible text and charts are figures: update test queries by role and name.',
    },
    {
      id: 'search-suggests-filter-values',
      pattern: /\bsuggestions\s*:\s*\{|\bDatasetSuggestionOptions\b/,
      message:
        'Remove `suggestions` from datasets: search now suggests filter values. Open records from a row detail action.',
    },
  ],
  '0.85.0': [
    { id: 'remove-stories', rewrite: removeStories },
    {
      id: 'remaining-story-usage',
      review: reviewStories,
    },
    {
      id: 'story-host-actions',
      pattern: /\b(?:presentStory|closeStory|_present|_step)\b/,
      message:
        'Remove presentStory and closeStory controls and stop generating _present and _step links. Keep other URL parameters.',
    },
    { id: 'chart-engine', review: reviewCharts },
    {
      id: 'table-widget-columns',
      pattern: /\bTableWidgetColumn\b|<TableWidget\b[^>]*\bcolumns=/,
      message:
        'TableWidget columns now take `label` and a typed `value`: name each column with `label`, and give number and datetime columns a `value`.',
    },
    {
      id: 'dataset-column-cell',
      pattern: /\bformat:\s*(?:\([^)]*\)|\w+)\s*=>/,
      message:
        'Dataset columns render custom content with `cell(row, cell)` instead of a `format` function; mark search terms with `cell.mark(cell.text)`.',
    },
    {
      id: 'table-cell-search-hit',
      pattern: /\bcell:\s*\(\s*\w+\s*,\s*hit\b/,
      message:
        'Table `cell` now receives `{ text, mark }` instead of the search hit: mark search terms with `cell.mark(cell.text)`.',
    },
    {
      id: 'table-grid-roles',
      pattern: /getByRole\(\s*['"](?:table|cell)['"]/,
      message:
        'Tables are now ARIA grids: query them by role `grid` and their cells by role `gridcell`.',
    },
  ],
  '0.87.0': [
    {
      id: 'joined-grid-widgets',
      pattern: /<Grid\b/,
      message:
        'Grids now join their widgets with shared lines. Set `gap="lg"` to keep widgets apart, or nest grids to join rows.',
    },
    {
      id: 'square-flat-widgets',
      pattern: /\b(?:cornerRadius|elevation)\s*:/,
      message:
        '`cornerRadius` and `elevation` no longer change widgets, which are square and flat. They still style controls, menus, and overlays.',
    },
  ],
};
