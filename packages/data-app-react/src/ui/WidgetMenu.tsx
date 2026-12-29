import type { MenuEntry } from '@altertable/data-app-visualization';
import {
  AppIcon,
  Button,
  copyText,
  useMenu,
} from '@altertable/data-app-visualization/internal';
import { getDataAppTransport } from '@altertable/data-app/client';
import {
  inlineQueryParameters,
  type DisclosedQuery,
  type OpenQuery,
} from '@altertable/data-app/contract';
import { useEffect, useState, type ComponentRef, type ReactNode } from 'react';

import { subjectQueries, type AboutSubject } from './AboutData.tsx';
import { useInspectionDefaults } from './InspectionContext.tsx';
import { Toast } from './Toast.tsx';
import { presentationFromBridgeState } from './useDataAppPresentation.ts';

type WidgetMenuProps = {
  title: ReactNode;
  description?: ReactNode;
  /** What the widget draws from, which selects its queries. */
  references: AboutSubject['references'];
  /** Opens the widget's details. Omit while there are none to show. */
  onExplore?: () => void;
};

/** What the widget shows, and the way to take its queries further. */
export function WidgetMenu({
  title,
  description,
  references,
  onExplore,
}: WidgetMenuProps) {
  const defaults = useInspectionDefaults();
  const menu = useMenu();
  const [outcome, setOutcome] = useOutcome();
  const label = `${typeof title === 'string' ? title : 'Widget'} options`;

  async function copySql({ statement, params }: DisclosedQuery) {
    try {
      await copyText(inlineQueryParameters(statement.trim(), params));
      setOutcome('copied');
    } catch {
      setOutcome('copy-failed');
    }
  }

  async function openQuery({ name, params }: DisclosedQuery) {
    const payload: OpenQuery = { queryId: name, params };
    try {
      await getDataAppTransport()?.request({ route: 'query:open', payload });
    } catch {
      setOutcome('open-failed');
    }
  }

  function openMenu(trigger: ComponentRef<'button'>) {
    const queries = subjectQueries(
      { references, dataContext: defaults?.dataContext },
      defaults?.queries
    );
    menu.open({
      label,
      description,
      origin: trigger,
      anchor: trigger,
      sections: [
        [
          {
            id: 'explore',
            label: 'Explore',
            icon: <AppIcon name="explore" />,
            disabled: !onExplore,
            onSelect: () => onExplore?.(),
          },
          queryEntry({
            id: 'copy-sql',
            label: 'Copy SQL',
            icon: <AppIcon name="copy" />,
            queries,
            onSelect: query => void copySql(query),
          }),
          ...(hostOpensQueries()
            ? [
                queryEntry({
                  id: 'open-query',
                  label: 'Open in Query',
                  icon: <AppIcon name="sql" />,
                  queries,
                  onSelect: query => void openQuery(query),
                }),
              ]
            : []),
        ],
      ],
    });
  }

  return (
    <>
      <Button
        variant="ghost"
        size="icon-compact"
        className="altertable-widget-menu-trigger"
        aria-label={label}
        aria-haspopup="menu"
        onClick={event => openMenu(event.currentTarget)}
      >
        <AppIcon name={outcome === 'copied' ? 'check' : 'moreActions'} />
      </Button>
      <output className="altertable-sr-only">
        {outcome === 'copied' && 'SQL copied'}
      </output>
      {outcome === 'copy-failed' && <Toast>Couldn’t copy the SQL</Toast>}
      {outcome === 'open-failed' && <Toast>Couldn’t open the query</Toast>}
      {menu.node}
    </>
  );
}

type Outcome = 'copied' | 'copy-failed' | 'open-failed';

/** What the last action did, shown for a moment. */
function useOutcome() {
  const [outcome, setOutcome] = useState<Outcome>();
  useEffect(() => {
    if (!outcome) return;
    const timer = window.setTimeout(
      () => setOutcome(undefined),
      outcome === 'copied' ? 1500 : 5000
    );
    return () => window.clearTimeout(timer);
  }, [outcome]);
  return [outcome, setOutcome] as const;
}

/** Read as the menu opens, so widgets need no subscription to the host. */
function hostOpensQueries() {
  return (
    presentationFromBridgeState(getDataAppTransport()?.snapshot())
      ?.openQuery === true
  );
}

/** One action for a widget's only query, or a submenu to choose among several.
 * It stays disabled until a query has run, so the menu keeps its shape. */
function queryEntry({
  id,
  label,
  icon,
  queries,
  onSelect,
}: {
  id: string;
  label: string;
  icon: ReactNode;
  queries: readonly DisclosedQuery[];
  onSelect: (query: DisclosedQuery) => void;
}): MenuEntry {
  const choices = distinctQueries(queries);
  const [query, ...others] = choices;
  if (!query) return { id, label, icon, disabled: true, onSelect: () => {} };
  if (others.length === 0)
    return { id, label, icon, onSelect: () => onSelect(query) };
  return {
    kind: 'submenu',
    id,
    label,
    icon,
    sections: [
      choices.map((item, index) => ({
        id: `${id}-${index}`,
        label: item.name,
        detail: differingValues(item, choices),
        onSelect: () => onSelect(item),
      })),
    ],
  };
}

/** Drops queries that ran again with the same parameters. */
function distinctQueries(queries: readonly DisclosedQuery[]) {
  return [
    ...new Map(
      queries.map(query => [JSON.stringify([query.name, query.params]), query])
    ).values(),
  ];
}

/** The values that set a query apart from the others with its name, such as the dates
 * of the current and the previous period. */
function differingValues(
  { name, params = {} }: DisclosedQuery,
  queries: readonly DisclosedQuery[]
): string | undefined {
  const namesakes = queries.filter(query => query.name === name);
  return (
    Object.entries(params)
      .filter(([key, value]) =>
        namesakes.some(query => query.params?.[key] !== value)
      )
      // Midnight adds nothing to a date.
      .map(([, value]) => String(value).replace(/T00:00:00(\.0+)?Z?$/, ''))
      .join(', ') || undefined
  );
}
