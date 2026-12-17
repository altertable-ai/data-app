import { numberFormat } from '@altertable/data-app/internal';
import {
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ComponentRef,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';

import {
  primaryAction,
  useMenu,
  withOrigin,
  type MenuSections,
  runAction,
} from './action-menu.tsx';
import { formatterFor, type ChartValueFormat } from './chart-model.ts';
import { classNames } from './classNames.ts';
import {
  isContextMenuKey,
  rowMenu,
  type ItemActions,
} from './ExplorationActionControl.tsx';
import { createFunnelFlowRenderer } from './funnel-flow-renderer.ts';
import { AppIcon } from './icons.ts';
import { Placeholder, type DataStateProps } from './Placeholder.tsx';
import { fieldReader, type RowField } from './row-field.ts';

/** Words for what the funnel counts, such as visits or users. */
export type FunnelFlowUnit = { one: string; other: string };

export type FunnelFlowProps<Step> = {
  ariaLabel: string;
  /** In order; the last one is the goal. */
  steps: readonly Step[];
  /** A stable key per step. */
  id: RowField<Step, string>;
  /** What the step is, such as a page. */
  label: RowField<Step, ReactNode>;
  /** How many reached the step. Counts should not grow from step to step. */
  count: RowField<Step, number>;
  unit?: FunnelFlowUnit;
  valueFormat?: ChartValueFormat;
  /** What those who leave do instead, below the flow, such as a `RankedList`.
   * The goal's are what happens after it. */
  exits?: (step: Step, index: number) => ReactNode;
  /** Actions for a step's heading. A sole action, or the one marked `primary`,
   * runs on press. */
  itemActions?: ItemActions<Step>;
  /** More entries for a step's menu, after its actions. */
  menu?: (step: Step) => MenuSections;
  /** Columns to lay out, at least one per step. The goal's count flows on through
   * the rest, so funnels of different lengths line up. */
  columns?: number;
  /** Draws the flow's shape alone, with nothing on the move. */
  still?: boolean;
  /** The flow color, as a CSS color. */
  tone?: string;
  className?: string;
} & DataStateProps;

/** People moving through ordered steps, with how many reached each one and where
 * the others went. Narrow containers scroll from one step to the next. */
export function FunnelFlow<Step>({
  ariaLabel,
  steps,
  id: idField,
  label: labelField,
  count: countField,
  unit,
  valueFormat,
  exits,
  itemActions,
  menu: menuEntries,
  columns = steps.length,
  still = false,
  tone,
  loading = false,
  empty,
  className,
}: FunnelFlowProps<Step>) {
  const format = useMemo(() => formatterFor(valueFormat), [valueFormat]);
  const sections = useMemo(
    () => rowMenu(itemActions, menuEntries),
    [itemActions, menuEntries]
  );
  const menu = useMenu();
  const id = fieldReader(idField);
  const label = fieldReader(labelField);
  const counts = steps.map(fieldReader(countField));
  const goal = counts.at(-1) ?? 0;
  const width = Math.max(columns, steps.length);
  const flow = Array.from(
    { length: width },
    (_, index) => counts[index] ?? goal
  );
  const lost = counts.map((reached, index) =>
    index < counts.length - 1 ? reached - (counts[index + 1] ?? 0) : 0
  );
  const biggest = biggestDrop(lost);
  if (loading || steps.length === 0)
    return (
      <figure
        className={classNames('altertable-funnel-flow', className)}
        aria-label={ariaLabel}
        aria-busy={loading || undefined}
        style={tone ? ({ '--atbl-funnel-tone': tone } as CSSProperties) : {}}
      >
        <Placeholder
          loading={loading}
          empty={empty}
          shape={<FunnelShape steps={width || 4} />}
        />
      </figure>
    );
  return (
    <div
      className={classNames('altertable-funnel-flow', className)}
      style={
        {
          '--atbl-funnel-columns': width,
          ...(tone ? { '--atbl-funnel-tone': tone } : {}),
        } as CSSProperties
      }
    >
      <div className="altertable-funnel-flow-track">
        <FlowCanvas counts={flow} still={still} />
        <ol aria-label={ariaLabel}>
          {steps.map((step, index) => {
            const reached = counts[index] ?? 0;
            const isGoal = index === steps.length - 1;
            const content = exits?.(step, index);
            return (
              <li
                key={id(step)}
                className="altertable-funnel-step"
                style={
                  {
                    '--atbl-internal-funnel-reach': `${(reached / Math.max(1, counts[0] ?? 0)) * 100}%`,
                  } as CSSProperties
                }
              >
                <div className="altertable-funnel-step-header">
                  <StepHeading
                    number={index + 1}
                    goal={isGoal}
                    sections={sections?.(step)}
                    openMenu={(origin, anchor, entries) =>
                      menu.open({
                        origin,
                        anchor,
                        label:
                          origin.querySelector('.altertable-funnel-step-label')
                            ?.textContent ?? ariaLabel,
                        sections: withOrigin(entries, origin),
                      })
                    }
                  >
                    {label(step)}
                  </StepHeading>
                  <p className="altertable-funnel-step-count">
                    <span className="altertable-funnel-step-value">
                      {format(reached)}
                    </span>
                    {unit && ` ${plural(reached, unit)}`}
                  </p>
                  {index > 0 && (
                    <p className="altertable-funnel-step-share">
                      <strong>{share(reached, counts[index - 1] ?? 0)}</strong>{' '}
                      continued
                      {index > 1 &&
                        ` · ${share(reached, counts[0] ?? 0)} overall`}
                    </p>
                  )}
                </div>
                {/* The flow runs between the numbers and what comes after; in a
                    narrow container, each step draws its own share of the first. */}
                <div className="altertable-funnel-step-flow" />
                <div className="altertable-funnel-step-exits">
                  {isGoal ? (
                    content &&
                    reached > 0 && (
                      <p className="altertable-funnel-exits-heading">
                        After the goal
                      </p>
                    )
                  ) : (lost[index] ?? 0) === 0 ? (
                    <p className="altertable-funnel-exits-heading">
                      No drop-off
                    </p>
                  ) : (
                    <p
                      className="altertable-funnel-exits-heading"
                      data-biggest={index === biggest ? true : undefined}
                    >
                      <span>
                        {index === biggest ? 'Biggest drop-off' : 'Drop-off'}
                      </span>
                      {share(lost[index] ?? 0, reached)}
                      <strong>{format(lost[index] ?? 0)}</strong>
                    </p>
                  )}
                  {content}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
      {menu.node}
    </div>
  );
}

type FunnelShapeProps = { steps: number };

/** Step headings over a band that narrows from step to step, without values. */
function FunnelShape({ steps }: FunnelShapeProps) {
  return (
    <div
      className="altertable-funnel-placeholder"
      style={{ '--atbl-funnel-columns': steps } as CSSProperties}
    >
      {Array.from({ length: steps }, (_, index) => (
        <div className="altertable-funnel-step" key={index}>
          <span className="altertable-placeholder-shape" />
          <span className="altertable-placeholder-shape" />
          <span
            className="altertable-placeholder-shape"
            style={{ height: `${100 * 0.62 ** index}%` }}
          />
        </div>
      ))}
    </div>
  );
}

/** The step that loses the most, once there are several to compare. */
function biggestDrop(lost: readonly number[]) {
  const drops = lost.filter(count => count > 0).length;
  if (drops < 2) return null;
  return lost.indexOf(Math.max(...lost));
}

/** A share with a decimal only near either end, where rounding would mislead. */
function share(count: number, total: number) {
  const value = total > 0 ? count / total : 0;
  if (value > 0 && value < 0.001) return '<0.1%';
  if (value > 0.999 && value < 1) return '>99.9%';
  const nearAnEnd = (value > 0 && value < 0.1) || (value > 0.99 && value < 1);
  return numberFormat('en-US', {
    style: 'percent',
    maximumFractionDigits: nearAnEnd ? 1 : 0,
  }).format(value);
}

const pluralRules = new Intl.PluralRules('en-US');

function plural(count: number, unit: FunnelFlowUnit) {
  return pluralRules.select(count) === 'one' ? unit.one : unit.other;
}

type FlowCanvasProps = { counts: readonly number[]; still: boolean };

/** The flow behind the steps. The numbers beside it say the same, so it is hidden
 * from assistive technology. */
function FlowCanvas({ counts, still: alwaysStill }: FlowCanvasProps) {
  const canvas = useRef<ComponentRef<'canvas'>>(null);
  const update = useRef<((counts: readonly number[]) => void) | null>(null);
  const prefersStill = useMediaQuery('(prefers-reduced-motion: reduce)');
  const dark = useMediaQuery('(prefers-color-scheme: dark)');
  const still = alwaysStill || prefersStill;
  const key = counts.join(' ');
  const sync = useEffectEvent(() => update.current?.(counts));
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const renderer = createFunnelFlowRenderer({
      canvas: element,
      colors: () => ({
        flow: resolvedColor(element, 'var(--atbl-funnel-tone)'),
        drop: resolvedColor(element, 'var(--atbl-muted)'),
      }),
      still,
    });
    update.current = renderer.update;
    renderer.update(counts);
    return () => renderer.destroy();
    // Counts change through `sync` below, without starting over.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [still]);
  useEffect(() => sync(), [key, dark]);
  return (
    <canvas
      ref={canvas}
      aria-hidden
      className="altertable-funnel-flow-canvas"
    />
  );
}

/** A CSS color as the canvas reads it, after variables and themes resolve. */
function resolvedColor(element: HTMLElement, value: string) {
  element.style.color = value;
  return getComputedStyle(element).color;
}

function useMediaQuery(query: string) {
  return useSyncExternalStore(
    change => {
      const list = matchMedia(query);
      list.addEventListener('change', change);
      return () => list.removeEventListener('change', change);
    },
    () => matchMedia(query).matches,
    () => false
  );
}

type StepHeadingProps = {
  number: number;
  goal: boolean;
  sections: MenuSections | undefined;
  openMenu: (
    origin: HTMLElement,
    anchor: HTMLElement | { x: number; y: number },
    sections: MenuSections
  ) => void;
  children: ReactNode;
};

/** The step's number and name. With actions, it presses like a button and has a
 * context menu. */
function StepHeading({
  number,
  goal,
  sections,
  openMenu,
  children,
}: StepHeadingProps) {
  const content = (
    <>
      <span className="altertable-funnel-step-number">{number}</span>
      <span className="altertable-funnel-step-label">{children}</span>
      {goal && (
        <>
          <AppIcon name="goal" className="altertable-funnel-goal" />
          <span className="altertable-sr-only">, goal</span>
        </>
      )}
    </>
  );
  const entries = sections && sections.length > 0 ? sections : undefined;
  if (!entries)
    return <div className="altertable-funnel-step-heading">{content}</div>;
  const primary = primaryAction(entries);
  return (
    <button
      type="button"
      className="altertable-funnel-step-heading"
      data-atbl-focus="ring"
      aria-haspopup={primary ? undefined : 'menu'}
      onClick={event => {
        const origin = event.currentTarget;
        if (primary) runAction(primary, origin);
        else
          openMenu(
            origin,
            event.detail === 0
              ? origin
              : { x: event.clientX, y: event.clientY },
            entries
          );
      }}
      onContextMenu={(event: MouseEvent<HTMLElement>) => {
        event.preventDefault();
        openMenu(
          event.currentTarget,
          { x: event.clientX, y: event.clientY },
          entries
        );
      }}
      onKeyDown={(event: KeyboardEvent<HTMLElement>) => {
        if (!isContextMenuKey(event)) return;
        event.preventDefault();
        openMenu(event.currentTarget, event.currentTarget, entries);
      }}
    >
      {content}
    </button>
  );
}
