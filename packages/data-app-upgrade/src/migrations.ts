import { moveFilterImports } from './move-filter-imports.ts';
import { removeStories } from './remove-stories.ts';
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
      pattern:
        /\b(?:BoundStory|FindingDefinition|StoryFinding|PresentStory|PresentStoryProps)\b|\bFinding\b(?=[^}]*\}\s*from\s*['"]@altertable\/data-app-react['"])|\bstory\s*[=:]|\.finding\s*\(|\bemphasis\s*[=:]\s*\{?\s*['"](?:standard|story)['"]|\b(?:icon|name)\s*[=:]\s*\{?\s*['"]present['"]/,
      message:
        'Preserve side effects of custom .finding() calls when removing story declarations, props, imports and controls. Keep dashboard widgets and datasets used for export.',
    },
    {
      id: 'story-host-actions',
      pattern: /\b(?:presentStory|closeStory|_present|_step)\b/,
      message:
        'Remove presentStory and closeStory controls and stop generating _present and _step links. Keep other URL parameters.',
    },
    { id: 'chart-engine', review: reviewCharts },
  ],
};
