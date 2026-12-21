import { formatPercent } from '@altertable/data-app/format';
import {
  type ComponentRef,
  type ReactNode,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';

import type { MenuSections } from './action-menu.tsx';
import { Button } from './Button.tsx';
import { useCaptureCheck } from './capture.ts';
import type { CountChartProps } from './chart-data.ts';
import { formatterFor } from './chart-model.ts';
import { unitFor, withUnit } from './chart-unit.ts';
import { classNames } from './classNames.ts';
import {
  hasLabel,
  useAuthoringWarning,
  useShownItems,
} from './data-warnings.ts';
import type { ItemActions } from './ExplorationActionControl.tsx';
import { GradientScroll } from './GradientScroll.tsx';
import { AppIcon } from './icons.ts';
import { useItemMenu } from './item-menu.tsx';
import {
  buildJourneyFlow,
  limitJourneyFlow,
  type JourneyChartPath,
  type JourneyNode,
} from './journey-flow.ts';
import { scrollBehavior } from './motion.ts';
import { NARROW_WIDTH } from './narrow.ts';
import { Placeholder } from './Placeholder.tsx';
import { fieldReader, type RowField } from './row-field.ts';
import { useStaticMode } from './VisualizationProvider.tsx';

export type { JourneyChartPath } from './journey-flow.ts';
/** Rows of a paths query, one per path people followed. */
type JourneyChartRowsInput<Row> = {
  rows: readonly Row[];
  /** The events the path went through, in order. To split an event by a
   * property, name it with both, such as "Viewed page · /pricing". */
  path: RowField<Row, readonly string[]>;
  /** How many followed the path. */
  count: RowField<Row, number>;
  /** How the path ended: `converted`, `dropped`, or `truncated` when it
   * stops at the last event loaded; anything else, or null, leaves it
   * unclassified. */
  outcome?: RowField<Row, string | null>;
  paths?: never;
};

type JourneyChartPathsInput = {
  /** @deprecated Pass `rows` with field names, as every chart takes them. */
  paths: readonly JourneyChartPath[];
  rows?: never;
};

export type JourneyChartProps<Row = unknown> = CountChartProps &
  (JourneyChartRowsInput<Row> | JourneyChartPathsInput) & {
    /** The flow color, as a CSS color. */
    color?: string;
    /** Actions for a step's event. A sole action, or the one marked `primary`,
     * runs on press; every event also has a menu that copies it and every event. */
    itemActions?: ItemActions<JourneyChartStep>;
    /** More entries for an event's menu, after its actions and before copying. */
    menu?: (step: JourneyChartStep) => MenuSections;
    /** Draws an event's heading, inside the button that opens its menu, so keep it
     * text. Render `<JourneyCardContent step={step} />` inside to extend it. */
    card?: (step: JourneyChartStep) => ReactNode;
  };

/** An event at one step of the journey, and how many reached it there. */
export type JourneyChartStep = {
  /** The event, or an outcome such as "Drop-off". */
  label: string;
  /** How far into the journey, counted from 1. */
  depth: number;
  /** @deprecated Use `depth`. */
  step: number;
  count: number;
  /** The count, formatted, such as "880". */
  countText: string;
  /** The count with its unit, such as "880 users". */
  text: string;
  /** The share of everyone who started, such as "88%". */
  shareText: string;
  outcome: JourneyNode['outcome'];
  /** Events past this step that the chart folds away. */
  hiddenEvents: number;
};

/** Path exploration with two initial steps, expandable prefixes, and three events per depth.
 * Counts and flows use the Step 1 population. Compose inside VisualizationWidget. */
export function JourneyChart<Row>(props: JourneyChartProps<Row>) {
  const {
    unit,
    ariaLabel,
    className,
    valueFormat,
    loading = false,
    empty,
    color,
    itemActions,
    menu,
    card = step => <JourneyCardContent step={step} />,
  } = props;
  const suppliedPaths = useJourneyPaths(props);
  useAuthoringWarning(
    ariaLabel,
    props.rows === undefined
      ? 'JourneyChart paths is deprecated. Pass rows with field names.'
      : undefined
  );
  const formatValue = useMemo(() => formatterFor(valueFormat), [valueFormat]);
  const paths = useShownItems(
    ariaLabel,
    'paths',
    suppliedPaths,
    (path, unique) => {
      if (!Number.isFinite(path.count) || path.count < 0)
        return 'without a finite, nonnegative count';
      // Typed as a list of steps, but rows straight from SQL may hold null.
      if (!Array.isArray(path.steps) || !path.steps.length)
        return 'without steps';
      if (path.steps.some(step => !hasLabel(step?.event)))
        return 'with a blank event';
      return unique(path.id);
    }
  );
  // A changed displayed result starts a new exploration, including in inspection views.
  const pathsKey = useMemo(() => JSON.stringify(paths), [paths]);
  return (
    <figure
      className={classNames('altertable-journey-chart', className)}
      aria-label={ariaLabel}
      aria-busy={loading || undefined}
      style={color ? ({ '--atbl-journey-tone': color } as CSSProperties) : {}}
    >
      {loading || paths.length === 0 ? (
        <Placeholder loading={loading} empty={empty} shape={<JourneyShape />} />
      ) : (
        <JourneyFlow
          key={pathsKey}
          ariaLabel={ariaLabel}
          paths={paths}
          unit={unit}
          formatValue={formatValue}
          itemActions={itemActions}
          menu={menu}
          card={card}
        />
      )}
    </figure>
  );
}

/** The paths to draw: from `rows`, or the deprecated `paths`. */
function useJourneyPaths<Row>(
  props: JourneyChartProps<Row>
): readonly JourneyChartPath[] {
  // Either input's fields, read once so the memo can depend on each.
  const input: Partial<Omit<JourneyChartRowsInput<Row>, 'paths'>> &
    Partial<Omit<JourneyChartPathsInput, 'rows'>> = props;
  const { rows, paths, path, count, outcome } = input;
  return useMemo(() => {
    if (rows === undefined || !path || !count) return paths ?? [];
    const readPath = fieldReader(path);
    const readCount = fieldReader(count);
    const readOutcome = outcome && fieldReader(outcome);
    return rows.map((row): JourneyChartPath => {
      const events = readPath(row);
      const ended = readOutcome?.(row) ?? null;
      return {
        // Typed as a list, but rows straight from SQL may hold null.
        id: JSON.stringify(events),
        steps: (Array.isArray(events) ? events : []).map(event => ({
          event,
          property: null,
        })),
        count: readCount(row),
        converted:
          ended === 'converted' ? true : ended === 'dropped' ? false : null,
        truncated: ended === 'truncated',
      };
    });
  }, [rows, paths, path, count, outcome]);
}

// Branches per step, fewer as paths split off and end.
const journeyNodes = [2, 3, 3, 2];

/** Steps of branching nodes, without events or counts. */
function JourneyShape() {
  return (
    <div className="altertable-journey-placeholder">
      {journeyNodes.map((nodes, step) => (
        <div key={step}>
          {Array.from({ length: nodes }, (_, node) => (
            <div key={node}>
              <span className="altertable-placeholder-shape" />
              <span
                className="altertable-placeholder-shape"
                style={{ height: 56 - (step + node) * 8 }}
              />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

const barWidth = 8;
/** The height of a band that carries every starting population. */
const nodeHeight = 64;
/** A node's heading, its gap above the bar, and the space between rows. */
const rowSpacing = nodeHeight + 44 + 28;
const firstNodeTop = 24 + 44 + 12;
const minColumnSpacing = 208;
const maxColumnSpacing = 440;
const maxLabelWidth = 232;

type JourneyFlowProps = Pick<
  JourneyChartProps,
  'ariaLabel' | 'unit' | 'itemActions' | 'menu'
> &
  Required<Pick<JourneyChartProps, 'card'>> & {
    paths: readonly JourneyChartPath[];
    formatValue: (value: number) => string;
  };

/** Bands deepen near their events and ease off between them; a band into an
 * outcome fades from the journey's tone to the outcome's gray. */
const flowGradients = (['event', 'outcome'] as const).flatMap(into =>
  [false, true].map(related => ({ into, related }))
);

function JourneyFlow({
  ariaLabel,
  paths,
  unit,
  formatValue,
  itemActions,
  menu,
  card,
}: JourneyFlowProps) {
  const staticMode = useStaticMode();
  const [expandedBranch, setExpandedBranch] = useState<string[]>([]);
  const [visibleEventsByDepth, setVisibleEventsByDepth] = useState<
    Record<number, number>
  >({});
  // Hovering and focusing re-render often; the graph changes only with its inputs.
  const graph = useMemo(
    () =>
      staticMode
        ? buildJourneyFlow(paths)
        : limitJourneyFlow(
            buildJourneyFlow(paths, expandedBranch),
            visibleEventsByDepth
          ),
    [staticMode, paths, expandedBranch, visibleEventsByDepth]
  );
  const scrollRef = useRef<ComponentRef<'div'>>(null);
  const pendingDepth = useRef<number | null>(null);
  const depthCount = Math.max(0, ...graph.nodes.map(node => node.depth)) + 1;
  const startingCount = graph.nodes
    .filter(node => node.depth === 0)
    .reduce((sum, node) => sum + node.count, 0);
  function percent(count: number) {
    return formatPercent(startingCount > 0 ? count / startingCount : null);
  }
  const [containerWidth, setContainerWidth] = useState(0);
  useCaptureCheck(
    containerWidth,
    width => width > 0 && Math.round(width) === scrollRef.current?.clientWidth
  );
  const [focusKey, setFocusKey] = useState<string | null>(null);
  useLayoutEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    const observer = new ResizeObserver(([entry]) =>
      setContainerWidth(entry?.contentRect.width ?? 0)
    );
    observer.observe(container);
    return () => observer.disconnect();
  }, []);
  // Columns spread to fill the card, within a readable range, and scroll past it.
  const columnSpacing =
    depthCount > 1
      ? Math.min(
          maxColumnSpacing,
          Math.max(
            minColumnSpacing,
            (containerWidth - 10 - maxLabelWidth) / (depthCount - 1)
          )
        )
      : maxColumnSpacing;
  const nodeWidth = Math.min(maxLabelWidth, columnSpacing - 40);
  const width = 34 + nodeWidth + (depthCount - 1) * columnSpacing;
  const stacked = containerWidth > 0 && containerWidth < NARROW_WIDTH;
  function columnX(depth: number) {
    return 10 + depth * columnSpacing;
  }
  useLayoutEffect(() => {
    const depth = pendingDepth.current;
    const container = scrollRef.current;
    if (depth === null || !container || depth >= depthCount) return;
    pendingDepth.current = null;
    const left = columnX(depth);
    const right = left + nodeWidth + 24;
    const nextLeft =
      left < container.scrollLeft
        ? left - 24
        : right > container.scrollLeft + container.clientWidth
          ? right - container.clientWidth
          : container.scrollLeft;
    if (nextLeft !== container.scrollLeft)
      container.scrollTo({
        left: Math.max(0, nextLeft),
        behavior: scrollBehavior(),
      });
  });
  const columns = Array.from({ length: depthCount }, (_, depth) =>
    graph.nodes
      .filter(node => node.depth === depth)
      .sort((a, b) => {
        function rank(node: JourneyNode) {
          return node.outcome === 'event'
            ? 0
            : node.outcome === 'other'
              ? 1
              : 2;
        }
        return (
          rank(a) - rank(b) || b.count - a.count || a.key.localeCompare(b.key)
        );
      })
  );
  const positions = new Map<
    string,
    { node: JourneyNode; x: number; y: number }
  >();
  columns.forEach((column, depth) => {
    const parent = columns[depth - 1]?.find(node => node.expanded);
    const parentY = parent ? positions.get(parent.key)?.y : undefined;
    const top = Math.max(
      firstNodeTop,
      (parentY ?? firstNodeTop) - (column.length > 1 ? rowSpacing : 0)
    );
    column.forEach((node, index) =>
      positions.set(node.key, {
        node,
        x: columnX(depth),
        y: top + index * rowSpacing,
      })
    );
  });
  const height = Math.max(
    280,
    ...[...positions.values()].map(position => position.y + nodeHeight + 40)
  );
  const gradientId = useId();
  const outgoingOffsets = new Map<string, number>();
  const incomingOffsets = new Map<string, number>();
  const orderedLinks = [...graph.links].sort(
    (a, b) =>
      (positions.get(a.source)?.y ?? 0) - (positions.get(b.source)?.y ?? 0) ||
      (positions.get(a.target)?.y ?? 0) - (positions.get(b.target)?.y ?? 0)
  );
  const links = orderedLinks.flatMap(link => {
    const source = positions.get(link.source);
    const target = positions.get(link.target);
    if (!source || !target || link.count <= 0 || startingCount <= 0) return [];
    const x0 = source.x + barWidth;
    const x1 = target.x;
    const mid = (x0 + x1) / 2;
    const sourceTop = source.y + (outgoingOffsets.get(link.source) ?? 0);
    const targetTop = target.y + (incomingOffsets.get(link.target) ?? 0);
    const thickness = (link.count / startingCount) * nodeHeight;
    outgoingOffsets.set(
      link.source,
      (outgoingOffsets.get(link.source) ?? 0) + thickness
    );
    incomingOffsets.set(
      link.target,
      (incomingOffsets.get(link.target) ?? 0) + thickness
    );
    return [
      {
        source: link.source,
        target: link.target,
        into: target.node.outcome === 'event' ? 'event' : 'outcome',
        d: `M${x0},${sourceTop} C${mid},${sourceTop} ${mid},${targetTop} ${x1},${targetTop} L${x1},${targetTop + thickness} C${mid},${targetTop + thickness} ${mid},${sourceTop + thickness} ${x0},${sourceTop + thickness} Z`,
      },
    ];
  });
  function stepOf(node: JourneyNode): JourneyChartStep {
    return {
      label: node.label,
      depth: node.depth + 1,
      step: node.depth + 1,
      count: node.count,
      countText: formatValue(node.count),
      text: withUnit(formatValue(node.count), node.count, unit),
      shareText: percent(node.count),
      outcome: node.outcome,
      hiddenEvents: node.hiddenBranchCount ?? 0,
    };
  }
  function reading(step: JourneyChartStep) {
    return `${step.text} · ${step.shareText}`;
  }
  // The flows into and out of the event in focus, or else along the open branch.
  const expandedKeys = new Set(
    graph.nodes.filter(node => node.expanded).map(node => node.key)
  );
  function relatedTo(link: { source: string; target: string }) {
    return focusKey
      ? link.source === focusKey || link.target === focusKey
      : expandedKeys.has(link.source);
  }
  const itemMenu = useItemMenu<JourneyChartStep>({
    ariaLabel,
    itemActions,
    menu,
    describe: step => ({
      label: step.label,
      reading: `Step ${step.depth}: ${reading(step)}`,
    }),
    table: () =>
      [
        ['Step', 'Event', unitFor(unit), 'Share'],
        ...graph.nodes.map(node => [
          String(node.depth + 1),
          node.label,
          String(node.count),
          percent(node.count),
        ]),
      ]
        .map(cells => cells.join('\t'))
        .join('\n'),
  });
  function renderNode(node: JourneyNode, style: CSSProperties) {
    return (
      <div
        key={node.key}
        className="altertable-journey-node"
        data-event={node.outcome === 'event' || undefined}
        style={style}
      >
        <div
          className="altertable-journey-bar"
          aria-hidden="true"
          style={stacked ? undefined : { width: barWidth }}
        />
        <button
          type="button"
          className="altertable-journey-label"
          data-atbl-focus="ring"
          data-expandable={node.expandable || undefined}
          onPointerEnter={() => setFocusKey(node.key)}
          onPointerLeave={() =>
            setFocusKey(key => (key === node.key ? null : key))
          }
          onFocus={() => setFocusKey(node.key)}
          onBlur={() => setFocusKey(key => (key === node.key ? null : key))}
          {...itemMenu.triggerProps(stepOf(node))}
        >
          <span className="altertable-sr-only">Step {node.depth + 1}: </span>
          {card(stepOf(node))}
        </button>
        {node.expandable && (
          <Button
            variant="ghost"
            size="icon-compact"
            className="altertable-journey-expand"
            aria-label={`${node.expanded ? 'Less' : 'More'} after ${node.label}, step ${node.depth + 1}`}
            aria-expanded={Boolean(node.expanded)}
            onClick={() => {
              pendingDepth.current = node.expanded ? null : node.depth + 1;
              setVisibleEventsByDepth(limits =>
                Object.fromEntries(
                  Object.entries(limits).filter(
                    ([depth]) => Number(depth) <= node.depth
                  )
                )
              );
              setExpandedBranch(
                node.expanded
                  ? (node.branchKeys ?? []).slice(0, -1)
                  : (node.branchKeys ?? [])
              );
            }}
          >
            <AppIcon name="inspect" />
          </Button>
        )}
        {node.outcome === 'other' && (
          <Button
            size="compact"
            variant="ghost"
            className="altertable-journey-more"
            aria-label={`Show more events at step ${node.depth + 1}`}
            onClick={() =>
              setVisibleEventsByDepth(limits => ({
                ...limits,
                [node.depth]: (limits[node.depth] ?? 3) + 3,
              }))
            }
          >
            Show more events
          </Button>
        )}
      </div>
    );
  }
  function stageLabel(column: readonly JourneyNode[], depth: number) {
    return column.length > 0 &&
      column.every(node => node.outcome !== 'event' && node.outcome !== 'other')
      ? 'Outcome'
      : `Step ${depth + 1}`;
  }
  // A narrow card lists each step's events under it instead of scrolling a flow.
  if (stacked)
    return (
      <GradientScroll
        ref={scrollRef}
        axis="vertical"
        className="altertable-journey-scroll"
      >
        <div className="altertable-journey-plot" data-stacked>
          {columns.map((column, depth) => (
            <section key={depth} className="altertable-journey-column">
              <span className="altertable-journey-stage">
                {stageLabel(column, depth)}
              </span>
              {column.map(node =>
                renderNode(node, {
                  '--atbl-internal-journey-share': `${startingCount > 0 ? (node.count / startingCount) * 100 : 0}%`,
                } as CSSProperties)
              )}
            </section>
          ))}
        </div>
        {itemMenu.node}
      </GradientScroll>
    );
  // Both layouts keep one scroll element, so the width observer stays on it.
  // Edges fade only while the flow goes on past them.
  return (
    <GradientScroll
      ref={scrollRef}
      axis="horizontal"
      className="altertable-journey-scroll"
    >
      <div
        className="altertable-journey-plot"
        style={{ minWidth: width, minHeight: height }}
      >
        <svg width="100%" height="100%" aria-hidden="true" focusable="false">
          <defs>
            {flowGradients.map(({ into, related }) => (
              <linearGradient
                key={`${into}-${related}`}
                id={`${gradientId}-${into}-${related}`}
                className="altertable-journey-gradient"
                data-into={into}
                data-related={related || undefined}
              >
                <stop offset="0" />
                <stop offset="0.5" />
                <stop offset="1" />
              </linearGradient>
            ))}
          </defs>
          {links.map(link => {
            const related = relatedTo(link);
            return (
              <path
                key={`${link.source}>${link.target}`}
                d={link.d}
                className="altertable-journey-flow"
                fill={`url(#${gradientId}-${link.into}-${related})`}
                data-related={related || undefined}
              />
            );
          })}
        </svg>
        {columns.map((column, depth) => (
          <span
            key={depth}
            className="altertable-journey-stage"
            style={{ left: columnX(depth) }}
          >
            {stageLabel(column, depth)}
          </span>
        ))}
        {[...positions.values()].map(({ node, x, y }) =>
          renderNode(node, {
            left: x,
            top: y,
            width: nodeWidth,
            height:
              startingCount > 0
                ? Math.max(2, (node.count / startingCount) * nodeHeight)
                : 0,
          })
        )}
      </div>
      {itemMenu.node}
    </GradientScroll>
  );
}

export type JourneyCardContentProps = { step: JourneyChartStep };

/** The journey's own event heading: the event, its count and share, and how many
 * events it folds away. */
export function JourneyCardContent({ step }: JourneyCardContentProps) {
  return (
    <>
      <span className="altertable-journey-name" title={step.label}>
        {step.label}
      </span>
      <span>
        <strong>{step.countText}</strong>
        {step.text.slice(step.countText.length)} · {step.shareText}
      </span>
      {step.hiddenEvents > 0 && (
        <span>
          {step.hiddenEvents} hidden{' '}
          {step.hiddenEvents === 1 ? 'event' : 'events'}
        </span>
      )}
    </>
  );
}
