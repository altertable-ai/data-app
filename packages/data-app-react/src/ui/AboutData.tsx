import {
  Button,
  AppIcon,
  Tooltip,
  type ButtonProps,
} from '@altertable/data-app-visualization/internal';
import { type DisclosedQuery } from '@altertable/data-app/contract';
import { assertAuthoring } from '@altertable/data-app/internal';
import { useMergeRefs } from '@floating-ui/react';
import {
  useEffect,
  useEffectEvent,
  useRef,
  use,
  useId,
  useSyncExternalStore,
  type ComponentRef,
  type ReactNode,
  type RefObject,
  type ComponentProps,
  type ContextType,
} from 'react';

import { DateFormattingContext } from '../date-formatting.ts';
import { WidgetExplorationContext } from '../widget-exploration.ts';
import { type DataContext, type GlossaryEntry } from './data-context.ts';
import { EmptyState } from './EmptyState.tsx';
import { useInspectionDefaults } from './InspectionContext.tsx';
import { InspectionOwner, InspectionVisual } from './InspectionProvider.tsx';
import { Kbd } from './Kbd.tsx';
import { QueryList } from './QueryList.tsx';
import { slug } from './search.ts';
import { Sheet, type SheetDialogProps } from './Sheet.tsx';
import { ariaKeyShortcuts, shortcuts, useShortcut } from './shortcuts.ts';
import {
  SegmentedTab,
  SegmentedTabList,
  Tabs,
  TabPanels,
  TabPanel,
} from './Tabs.tsx';

export type InspectionRecords = { scope: string; content: ReactNode };

export type AboutTab = 'records' | 'glossary' | 'queries';

const aboutTabs = new Map<string, AboutTab>([
  ['records', 'records'],
  ['glossary', 'glossary'],
  ['queries', 'queries'],
]);

export function resolveAboutTab(tab: string | null | undefined): AboutTab {
  return aboutTabs.get(tab ?? '') ?? 'glossary';
}
export type AboutEmpty = {
  glossary: { title: string; description?: string };
  queries: { title: string; description?: string };
};

const defaultAboutEmpty: AboutEmpty = {
  glossary: { title: 'No glossary terms for this view' },
  queries: { title: 'SQL is not available for this view' },
};

export type AboutSubject = {
  empty?: AboutEmpty;
  id?: string;
  title?: ReactNode;
  description?: ReactNode;
  visual?: ReactNode;
  visualKind?: 'metric' | 'chart' | 'widget';
  dataContext?: DataContext;
  references?:
    | {
        kind: 'ids';
        glossaryIds?: readonly string[];
        queryNames?: readonly string[];
      }
    | { kind: 'entries'; entries: readonly GlossaryEntry[] };
  queries?: DisclosedQuery[];
  records?: InspectionRecords;
};

export type AboutDataProps = AboutSubject & {
  variant?: ButtonProps['variant'];
  /**
   * Register the global inspect shortcut. Defaults on for existing toolbar triggers; local
   * triggers set false.
   */
  shortcut?: boolean;
  tooltip?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  portalRoot?: RefObject<HTMLElement | null>;
  sheetProps?: SheetDialogProps;
  headerActions?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Initial inspect tab. While open, the URL's `tab` parameter tracks selection. */
  tab?: AboutTab;
  trigger?: boolean;
} & Omit<ComponentProps<'button'>, 'children' | 'title'> &
  AboutDataIconName;

/**
 * An icon-only trigger is named "Explore" and its title, so a title that is not text needs
 * an `aria-label`; otherwise every such trigger would share one name.
 */
type AboutDataIconName =
  | { iconOnly?: false }
  | { iconOnly: true; title?: string }
  | {
      iconOnly: true;
      title: Exclude<ReactNode, string>;
      'aria-label': string;
    }
  | {
      iconOnly: true;
      title: Exclude<ReactNode, string>;
      'aria-label'?: undefined;
      readonly 'Name an icon-only trigger with a non-text title using aria-label.': never;
    };

function namedGlossaryEntries(
  dataContext: DataContext | undefined,
  ids: readonly string[]
): GlossaryEntry[] {
  return ids.map(id => {
    const entry = dataContext?.glossary[id];
    assertAuthoring(entry, `Unknown glossary entry: ${id}.`);

    return entry;
  });
}

function listedGlossaryEntries({
  references,
  dataContext,
}: AboutSubject): GlossaryEntry[] {
  if (references?.kind === 'entries') return [...references.entries];
  if (references?.kind === 'ids' && references.glossaryIds)
    return namedGlossaryEntries(dataContext, references.glossaryIds);

  return Object.values(dataContext?.glossary ?? {});
}

function glossaryQueries(subject: AboutSubject): string[] | undefined {
  if (
    subject.references?.kind === 'ids' &&
    subject.references.queryNames?.length
  )
    return [...subject.references.queryNames];
  const names = listedGlossaryEntries(subject).flatMap(
    item => item.queryNames ?? []
  );

  return names.length ? names : undefined;
}

/** The disclosed queries behind a subject: those it names, or all when it names none. */
export function subjectQueries(
  subject: AboutSubject,
  queries: readonly DisclosedQuery[] = []
): readonly DisclosedQuery[] {
  const names = glossaryQueries(subject);
  return names ? queries.filter(query => names.includes(query.name)) : queries;
}

function subjectId({ id, title }: AboutSubject): string {
  if (id) return id;

  return typeof title === 'string' ? slug(title) : 'data';
}

type GlossaryDetailProps = { entry: GlossaryEntry };

function GlossaryDetail({ entry }: GlossaryDetailProps) {
  return (
    <article className="altertable-about-glossary-entry">
      <h3>{entry.term}</h3>
      {entry.definition ? <p>{entry.definition}</p> : null}
    </article>
  );
}

export type InspectionSheetProps = AboutDataProps & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tab: AboutTab;
  onTabChange: (tab: AboutTab) => void;
  returnFocus: RefObject<ComponentRef<'button'> | null>;
};

/** What a subject's glossary and queries show, wherever its panel puts them. */
export function useAboutContent({
  references,
  dataContext,
  queries,
  empty,
}: Pick<AboutSubject, 'references' | 'dataContext' | 'queries' | 'empty'>) {
  const defaults = useInspectionDefaults();
  const resolvedContext = dataContext ?? defaults?.dataContext;
  const resolvedQueries = queries ?? defaults?.queries;
  const resolvedEmpty = empty ?? defaults?.empty ?? defaultAboutEmpty;
  const subject = { references, dataContext: resolvedContext };
  const listed = listedGlossaryEntries(subject);
  const names = glossaryQueries(subject);
  // A registered context knows every app query, including views that have not loaded yet.
  const knownQueries = resolvedContext?.queryNames
    ? Object.values(resolvedContext.queryNames)
    : resolvedQueries?.map(query => query.name);
  if (names && knownQueries?.length) {
    for (const name of names) {
      assertAuthoring(
        knownQueries.includes(name),
        `Unknown query name: ${name}.`
      );
    }
  }
  const shownQueries = subjectQueries(subject, resolvedQueries);
  return {
    description: resolvedContext?.description,
    glossary: listed.length ? (
      <div className="altertable-about-glossary-list">
        {listed.map(entry => (
          <GlossaryDetail key={entry.term} entry={entry} />
        ))}
      </div>
    ) : (
      <EmptyState {...resolvedEmpty.glossary} />
    ),
    queries:
      shownQueries.length > 0 ? (
        <QueryList queries={shownQueries} />
      ) : (
        <EmptyState {...resolvedEmpty.queries} />
      ),
  };
}

/**
 * Open state uses `?_about=`; tab selection uses `?_tab=`. Enable the global shortcut only on the
 * page-level trigger.
 */
export function InspectionSheet({
  title,
  description,
  visual,
  visualKind,
  records,
  footer,
  sheetProps,
  headerActions,
  open,
  onOpenChange,
  tab,
  onTabChange,
  returnFocus,
  ...subject
}: InspectionSheetProps) {
  const about = useAboutContent(subject);
  const heading = title ?? 'About the data';
  const activeTab = tab === 'records' && !records ? 'glossary' : tab;
  const summary =
    description ?? about.description ?? 'Glossary and queries for this view.';
  return (
    <Sheet
      {...sheetProps}
      open={open}
      onOpenChange={onOpenChange}
      title={heading}
      description={activeTab === 'records' && records ? records.scope : summary}
      wide={!!visual && visualKind !== 'metric'}
      returnFocus={returnFocus}
      footer={footer}
      headerActions={headerActions}
    >
      {visual && (
        <div className="altertable-about-visual" data-kind={visualKind}>
          {visual}
        </div>
      )}
      <div className="altertable-about-body">
        <Tabs
          selectedKey={activeTab}
          onSelectionChange={key => onTabChange(resolveAboutTab(String(key)))}
          className="altertable-about-tabs"
        >
          <div className="altertable-about-tabbar">
            <SegmentedTabList
              aria-label={
                typeof heading === 'string' ? heading : 'About the data'
              }
            >
              {records && <SegmentedTab id="records">Records</SegmentedTab>}
              <SegmentedTab id="glossary">Glossary</SegmentedTab>
              <SegmentedTab id="queries">Queries</SegmentedTab>
            </SegmentedTabList>
          </div>
          <TabPanels>
            {records && (
              <TabPanel id="records">
                {activeTab === 'records' ? records.content : null}
              </TabPanel>
            )}
            <TabPanel id="glossary">{about.glossary}</TabPanel>
            <TabPanel id="queries">{about.queries}</TabPanel>
          </TabPanels>
        </Tabs>
      </div>
    </Sheet>
  );
}

/** Whether two subjects are about the same thing. A shared query is not enough: one query
 * often returns several measures, and one says nothing about another. */
export function sharesTerm(left: AboutSubject, right: AboutSubject) {
  const terms = glossaryIds(left);
  return glossaryIds(right).some(id => terms.includes(id));
}

export function glossaryIds({ references }: AboutSubject): readonly string[] {
  return (references?.kind === 'ids' && references.glossaryIds) || [];
}

export function AboutData(props: AboutDataProps) {
  const owner = use(InspectionOwner);
  const visual = use(InspectionVisual);
  if (visual)
    return (
      <span className={props.className}>{props.children ?? props.title}</span>
    );
  assertAuthoring(owner, 'Inspection requires DataApp or DataAppProvider.');
  return <InspectionTrigger {...props} owner={owner} />;
}

type InspectionTriggerProps = AboutDataProps & {
  owner: NonNullable<ContextType<typeof InspectionOwner>>;
};

function InspectionTrigger({
  owner,
  variant = 'ghost',
  iconOnly = false,
  shortcut = true,
  tooltip,
  children,
  portalRoot,
  trigger = true,
  className,
  onClick,
  ref,
  ...props
}: InspectionTriggerProps) {
  const defaults = useInspectionDefaults();
  const dateFormatting = use(DateFormattingContext);
  const exploration = use(WidgetExplorationContext);
  const triggerRef = useRef<ComponentRef<'button'>>(null);
  const mergedTrigger = useMergeRefs([triggerRef, ref]);
  const key = useId();
  const id = subjectId(props);
  const isOpen = useSyncExternalStore(
    owner.subscribe,
    () => {
      const selection = owner.snapshot();
      return !!selection?.open && selection.inspection.key === key;
    },
    () => false
  );
  const inspection = {
    key,
    id,
    exploration,
    trigger: triggerRef,
    props: {
      ...props,
      visual: props.visual ? (
        <DateFormattingContext value={dateFormatting}>
          {props.visual}
        </DateFormattingContext>
      ) : (
        props.visual
      ),
      dataContext: props.dataContext ?? defaults?.dataContext,
      queries: props.queries ?? defaults?.queries,
      empty: props.empty ?? defaults?.empty,
    },
  };
  useEffect(() => owner.register(inspection));
  useEffect(() => () => owner.remove(key), [owner, key]);
  const syncControlled = useEffectEvent((open: boolean | undefined) => {
    owner.controlled(inspection, open);
  });
  useEffect(() => syncControlled(props.open), [props.open]);
  const enabled = trigger && shortcut && !props.disabled;
  useShortcut(shortcuts.aboutData, () => owner.open(inspection), enabled);
  const hint =
    tooltip ??
    (iconOnly ? (
      enabled ? (
        <>
          Explore data <Kbd shortcut={shortcuts.aboutData} />
        </>
      ) : (
        'Explore data'
      )
    ) : null);
  if (!trigger) return null;
  const {
    id: _subjectId,
    title,
    description: _description,
    visual: _visual,
    visualKind: _visualKind,
    dataContext: _dataContext,
    references: _references,
    queries: _queries,
    empty: _empty,
    records: _records,
    footer: _footer,
    sheetProps: _sheetProps,
    headerActions: _headerActions,
    open: _open,
    onOpenChange: _onOpenChange,
    tab: _tab,
    ...buttonProps
  } = props;
  const button = (
    <Button
      {...buttonProps}
      ref={mergedTrigger}
      variant={variant}
      {...(iconOnly
        ? {
            size: 'icon',
            'aria-label':
              buttonProps['aria-label'] ??
              (typeof title === 'string' ? `Explore ${title}` : 'Explore data'),
          }
        : { size: 'default' })}
      className={className}
      data-open={isOpen || undefined}
      aria-keyshortcuts={
        buttonProps['aria-keyshortcuts'] ??
        (enabled ? ariaKeyShortcuts(shortcuts.aboutData) : undefined)
      }
      onClick={event => {
        onClick?.(event);
        if (!event.defaultPrevented) owner.open(inspection);
      }}
    >
      {children ?? (
        <>
          <AppIcon name="info" />
          {!iconOnly && 'Explore details'}
        </>
      )}
    </Button>
  );
  return hint == null ? (
    button
  ) : (
    <Tooltip content={hint} portalRoot={portalRoot}>
      {button}
    </Tooltip>
  );
}
