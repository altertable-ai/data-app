import {
  classNames,
  HiddenItemsContext,
  useHiddenItemCount,
  AppIcon,
} from '@altertable/data-app-visualization/internal';
import {
  appDiagnostics,
  getDataAppTransport,
} from '@altertable/data-app/client';
import { formatCount } from '@altertable/data-app/format';
import {
  isAuthoringError,
  isInvariantError,
} from '@altertable/data-app/internal';
import {
  useId,
  Component,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  use,
  type ElementType,
  type ReactNode,
  type ComponentProps,
  type ComponentRef,
} from 'react';

import { getAnnotationProps } from '../annotations/getAnnotationProps.ts';
import { WidgetExplorationContext } from '../widget-exploration.ts';
import { AboutData, type InspectionRecords } from './AboutData.tsx';
import { ContentSkeletonBody } from './ContentSkeleton.tsx';
import { EmptyState } from './EmptyState.tsx';
import { InspectionVisual } from './InspectionProvider.tsx';
import { LoadingStatus } from './LoadingStatus.tsx';
import type { EmptyContent, BoundWidgetReading } from './presentation.ts';
import { RecoveryButton } from './RecoveryButton.tsx';
import {
  WidgetStatusControl,
  DisplayedDataContext,
  WidgetStatusContext,
  type WidgetStatus,
} from './RequestHint.tsx';
import { useWidgetFailure } from './SectionFailure.ts';
import { StatusPanel } from './StatusPanel.tsx';
import { WidgetFrameContext } from './widget-frame.ts';
import type { WidgetEvidence } from './WidgetEvidence.ts';
import { WidgetMenu } from './WidgetMenu.tsx';

type DataWidgetBaseProps = {
  title: ReactNode;
  /** Document outline level. The widget title keeps the shared widget-heading appearance. */
  headingLevel?: 2 | 3 | 4 | 5 | 6;
  /** Unique stable target for persisted feedback; overrides automatic evidence identity. */
  annotationId?: string;
  /** Result count beside the heading. Derive from the displayed result; zero is visible. */
  count?: number;
  /** What the widget shows. It opens from the widget's menu, or stays under the title
   * of a widget without `evidence`, which has no menu. */
  description?: ReactNode;
  evidence?: WidgetEvidence;
  /** Lazy detail records rendered as the first inspection tab. */
  records?: InspectionRecords;
  action?: ReactNode;
  /** Reserved feedback slot; retain displayed content while refreshing or after failure. */
  status?: WidgetStatus;
  footer?: ReactNode;
  bodyPadding?: 'inset' | 'flush';
} & Omit<ComponentProps<'section'>, 'about' | 'title' | 'children'>;

/** Owns loading, empty content, actions, and inspection. Page and sheet mount the same
 * body and footer; hold interactive child state above the widget to share it across mounts.
 * A bound reading requires evidence; its child renderer runs only for nonempty ready data. */
export type DataWidgetProps<Data = unknown> = DataWidgetBaseProps &
  (
    | (BoundWidgetReading<Data> & {
        children: (data: Data) => ReactNode;
      })
    | {
        reading?: never;
        isEmpty?: never;
        skeleton?: never;
        emptyFallback?: EmptyContent;
        children: ReactNode;
      }
  );

function DataWidgetInner<Data>(props: DataWidgetProps<Data>) {
  if (props.reading) {
    const { reading, isEmpty, emptyFallback, skeleton, children, ...shell } =
      props;
    if (reading.loading)
      return (
        <DataWidgetContent {...shell} aria-busy>
          <ContentSkeletonBody variant="panel" {...skeleton} />
        </DataWidgetContent>
      );
    const noData = isEmpty(reading.value);

    return (
      <DataWidgetContent
        {...shell}
        emptyFallback={noData ? emptyFallback : undefined}
      >
        {noData ? null : (
          <WidgetRender render={() => children(reading.value)} />
        )}
      </DataWidgetContent>
    );
  }

  return <DataWidgetContent {...props} />;
}

function DataWidgetContent({
  title,
  headingLevel = 2,
  annotationId,
  count,
  description,
  evidence,
  records,
  action,
  status: suppliedStatus,
  footer,
  emptyFallback,
  bodyPadding = 'inset',
  children,
  className,
  ...props
}: DataWidgetBaseProps & {
  emptyFallback?: EmptyContent;
  children: ReactNode;
}) {
  const frame = use(WidgetFrameContext);
  const exploration = use(WidgetExplorationContext);
  const titleId = useId();
  const exploreRef = useRef<ComponentRef<'button'>>(null);
  const sectionStatus = use(WidgetStatusContext);
  const failure = useWidgetFailure();
  const report = failure?.report;
  const notice = report?.kind === 'notice' ? report.content : undefined;
  const status =
    suppliedStatus ??
    (report?.kind === 'status' ? report.status : undefined) ??
    (sectionStatus && {
      kind: sectionStatus.showUpdating ? 'updating' : 'idle',
    });
  const inspectionVisual = use(InspectionVisual);
  // An inspected widget draws no controls of its own.
  const hasMenu = !!evidence && !inspectionVisual;
  const Heading = `h${headingLevel}` as ElementType;
  const busy = props['aria-busy'] === true || props['aria-busy'] === 'true';
  // A widget still waiting when its request fails has nothing to show.
  const missing = busy && failure ? (notice ?? 'Not loaded') : undefined;
  const loading = busy && !failure;
  const updating =
    !loading &&
    (suppliedStatus?.kind === 'updating' || sectionStatus?.updating === true);
  const hiddenItems = useHiddenItemCount();
  const content = emptyFallback ? <EmptyState {...emptyFallback} /> : children;
  if (frame === 'content') return content;
  const visual = (
    <HiddenItemsContext value={hiddenItems.report}>
      <WidgetContent
        bodyPadding={emptyFallback ? 'flush' : bodyPadding}
        footer={emptyFallback ? undefined : footer}
        loadingLabel={loading ? 'Loading' : undefined}
        updating={updating}
        missing={missing}
      >
        <WidgetBoundary
          name={typeof title === 'string' ? title : 'Widget'}
          mode="body"
        >
          {content}
        </WidgetBoundary>
      </WidgetContent>
    </HiddenItemsContext>
  );
  const hiddenNote = hiddenItems.hidden > 0 && !busy && (
    <HiddenItemsNote count={hiddenItems.hidden} />
  );
  if (frame === 'body')
    return (
      <WidgetFrameContext value="full">
        {report?.kind === 'status' && <WidgetStatusControl status={status} />}
        {!missing && notice && (
          <div className="altertable-data-widget-notice">{notice}</div>
        )}
        {visual}
      </WidgetFrameContext>
    );
  const explicitAnnotationId = annotationId ?? props.id;
  const references = evidence && {
    kind: 'ids' as const,
    glossaryIds: evidence.glossaryIds,
    queryNames: evidence.queryNames,
  };
  const help =
    evidence && !busy ? (
      <AboutData
        ref={exploreRef}
        id={evidence.id}
        references={references}
        variant="ghost"
        className="altertable-widget-heading-trigger"
        shortcut={false}
        title={title}
        headerActions={<WidgetStatusControl status={status} />}
        description={description}
        records={records}
        visual={visual}
        visualKind="widget"
      >
        <span className="altertable-sr-only">Explore </span>
        <span className="altertable-widget-heading-label">{title}</span>
        {count !== undefined && (
          <span className="altertable-data-widget-count">
            {formatCount(count)}
          </span>
        )}
      </AboutData>
    ) : undefined;

  const section = (
    <section
      {...props}
      aria-busy={loading || undefined}
      {...getAnnotationProps({
        id: explicitAnnotationId ?? evidence?.id ?? titleId,
        fallbackId:
          explicitAnnotationId === undefined && evidence?.id
            ? titleId
            : undefined,
        label: typeof title === 'string' ? title : undefined,
        evidence,
      })}
      className={classNames('altertable-data-widget', className)}
      aria-labelledby={props['aria-labelledby'] ?? titleId}
    >
      <header className="altertable-data-widget-header">
        <div className="altertable-data-widget-heading-row">
          <div className="altertable-data-widget-title">
            <Heading
              id={titleId}
              className="altertable-widget-heading"
              aria-label={typeof title === 'string' ? title : undefined}
            >
              {help ? (
                <WidgetExplorationContext value={exploration}>
                  {help}
                </WidgetExplorationContext>
              ) : (
                title
              )}
              {!help && count !== undefined && (
                <span className="altertable-data-widget-count">
                  {formatCount(count)}
                </span>
              )}
            </Heading>
            {hasMenu && (
              <WidgetMenu
                title={title}
                description={description}
                references={references}
                // The title owns the sheet, so both ways in open the same one.
                onExplore={help && (() => exploreRef.current?.click())}
              />
            )}
          </div>
          <div
            className="altertable-data-widget-help"
            data-has-action={!!action || undefined}
          >
            {hiddenNote}
            <WidgetStatusControl status={status} />
            {action}
          </div>
        </div>
        {description && !hasMenu && <p>{description}</p>}
      </header>
      {!missing && notice && (
        <div className="altertable-data-widget-notice">{notice}</div>
      )}
      {visual}
    </section>
  );
  // Only the title opens this widget's panel; widgets inside it open their own.
  return exploration ? (
    <WidgetExplorationContext value={null}>{section}</WidgetExplorationContext>
  ) : (
    section
  );
}

type HiddenItemsNoteProps = { count: number };

/** Viewers learn the widget left out data it couldn’t draw; diagnostics name the cause. */
function HiddenItemsNote({ count }: HiddenItemsNoteProps) {
  return (
    <span className="altertable-data-widget-hidden-note">
      <AppIcon name="info" size={14} />
      {formatCount(count)} {count === 1 ? 'item' : 'items'} not shown
    </span>
  );
}

type WidgetContentProps = {
  bodyPadding: 'inset' | 'flush';
  footer?: ReactNode;
  updating: boolean;
  loadingLabel?: string;
  /** Stands in for content that never loaded, which keeps its size underneath. */
  missing?: ReactNode;
  children: ReactNode;
};

/** The page and inspection sheet render the same body and footer, with the same spacing. */
function WidgetContent({
  bodyPadding,
  footer,
  updating,
  loadingLabel,
  missing,
  children,
}: WidgetContentProps) {
  return (
    <>
      <div
        className="altertable-data-widget-body"
        data-padding={bodyPadding}
        aria-busy={updating || undefined}
        data-updating={updating || undefined}
        data-missing={missing !== undefined || undefined}
      >
        {children}
        {missing !== undefined && (
          <div className="altertable-data-widget-missing">{missing}</div>
        )}
        {loadingLabel && <LoadingStatus label={loadingLabel} />}
      </div>
      {footer && (
        <footer className="altertable-data-widget-footer">{footer}</footer>
      )}
    </>
  );
}

type WidgetRenderProps = { render: () => ReactNode };

/** Renders inside a boundary, which then catches what `render` throws or suspends on. */
export function WidgetRender({ render }: WidgetRenderProps) {
  return render();
}

export const DataWidget = withWidgetBoundary(DataWidgetInner);

type RenderFailureProps = { cause: unknown };

/** Viewers learn who can fix the widget. The cause shows to those who can act on it:
 * authors whose code broke a contract, and anyone in a host that can repair the app. */
function RenderFailure({ cause }: RenderFailureProps) {
  const bridge = getDataAppTransport();
  const [state, setState] = useState(bridge?.snapshot());
  const [pending, setPending] = useState(false);
  useEffect(() => bridge?.subscribe(setState), [bridge]);
  const repair =
    state && typeof state === 'object' && 'repair' in state
      ? state.repair
      : undefined;
  const explained = repair !== undefined || isAuthoringError(cause);

  function requestRepair() {
    if (!bridge || pending) return;
    setPending(true);
    // Send the report and manual intent atomically through the shared controller.
    void bridge
      .request({
        route: 'diagnostics:repair',
        payload: appDiagnostics.snapshot(),
      })
      .catch(() => {})
      .finally(() => setPending(false));
  }

  return (
    <StatusPanel
      title="This widget is broken."
      description={
        explained && cause instanceof Error && cause.message
          ? cause.message.slice(0, 240)
          : 'Ask the app owner to fix it.'
      }
      action={
        repair !== undefined &&
        repair !== 'unsupported' && (
          <RecoveryButton
            disabled={pending || repair === 'pending'}
            onClick={requestRepair}
          >
            Fix error
          </RecoveryButton>
        )
      }
    />
  );
}

type RenderBoundaryProps = {
  name: string;
  identity: string;
  /** What the content draws; a change retries content that failed. */
  data: unknown;
  children: ReactNode;
  getDimensions: () => { height: number; width: number };
  mode: 'widget' | 'body' | 'plain';
  shell?: DataWidgetBaseProps;
};
type RenderBoundaryState = {
  failed: boolean;
  data: unknown;
  error?: unknown;
};

class RenderBoundary extends Component<
  RenderBoundaryProps,
  RenderBoundaryState
> {
  override state: RenderBoundaryState = {
    failed: false,
    data: this.props.data,
  };
  static getDerivedStateFromProps(
    { data }: RenderBoundaryProps,
    state: RenderBoundaryState
  ): RenderBoundaryState | null {
    return data === state.data
      ? null
      : { failed: false, data, error: undefined };
  }
  static getDerivedStateFromError(error: unknown) {
    return { failed: true, error };
  }
  override componentDidCatch(error: unknown) {
    if (isInvariantError(error)) return;
    appDiagnostics.record(
      'render',
      this.props.name,
      error,
      this.props.identity
    );
  }
  override componentDidUpdate(
    _: RenderBoundaryProps,
    previous: RenderBoundaryState
  ) {
    if (previous.failed && !this.state.failed)
      appDiagnostics.clear('render', this.props.name, this.props.identity);
  }
  override componentWillUnmount() {
    appDiagnostics.clear('render', this.props.name, this.props.identity);
  }
  override render() {
    if (!this.state.failed) return this.props.children;
    // An SDK bug leaves no state worth showing; the app root fails instead.
    if (isInvariantError(this.state.error)) throw this.state.error;
    const { error: cause } = this.state;
    const { height, width } = this.props.getDimensions();
    const error = (
      <section
        className={classNames(
          'altertable-widget-error',
          this.props.mode === 'plain' && 'altertable-data-widget'
        )}
        aria-label={`${this.props.name} error`}
        style={
          this.props.mode !== 'widget'
            ? {
                height: height || undefined,
                minHeight: height ? 0 : undefined,
                ...(this.props.mode === 'plain'
                  ? { width: width || undefined, maxWidth: '100%' }
                  : {}),
              }
            : undefined
        }
      >
        <RenderFailure cause={cause} />
      </section>
    );
    if (this.props.mode !== 'widget') return error;

    return (
      <RenderBoundary {...this.props} mode="plain">
        <DataWidgetContent
          {...this.props.shell}
          title={this.props.shell?.title ?? this.props.name}
          className={classNames(
            this.props.shell?.className,
            'altertable-widget-error-frame'
          )}
          style={{
            ...this.props.shell?.style,
            height: height || undefined,
            width: width || undefined,
            maxWidth: '100%',
            minHeight: height ? 0 : undefined,
          }}
        >
          {error}
        </DataWidgetContent>
      </RenderBoundary>
    );
  }
}

type WidgetBoundaryProps = {
  name: string;
  children: ReactNode;
  mode?: 'widget' | 'body';
  shell?: DataWidgetBaseProps;
};

function WidgetBoundary({
  name,
  children,
  mode = 'widget',
  shell,
}: WidgetBoundaryProps) {
  const framed = use(WidgetFrameContext) !== 'content';
  const data = use(DisplayedDataContext);
  const identity = useId();
  const ref = useRef<ComponentRef<'div'>>(null);
  const dimensions = useRef({ height: 0, width: 0 });
  useLayoutEffect(() => {
    const boundary = ref.current;
    if (!boundary || !framed) return;
    const frameElement =
      mode === 'body'
        ? boundary.parentElement
        : (boundary.querySelector('.altertable-data-widget') ?? boundary);
    if (!frameElement) return;
    // Hoisted callbacks below do not see narrowing, so keep the narrowed values.
    const element = boundary;
    const frame = frameElement;
    function measure() {
      if (element.querySelector('.altertable-widget-error')) return;
      const bounds = frame.getBoundingClientRect();
      const style = getComputedStyle(frame);
      dimensions.current.height =
        mode === 'body'
          ? bounds.height -
            parseFloat(style.paddingTop) -
            parseFloat(style.paddingBottom)
          : bounds.height;
      dimensions.current.width = bounds.width;
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [mode, framed]);

  if (!framed) return children;
  return (
    <div ref={ref} className="altertable-widget-boundary">
      <RenderBoundary
        name={name}
        identity={identity}
        data={data}
        getDimensions={() => dimensions.current}
        mode={mode}
        shell={shell}
      >
        {children}
      </RenderBoundary>
    </div>
  );
}

/** The props the boundary reads to label its shell; each widget has a subset. */
type BoundaryShellProps = Partial<
  Pick<
    DataWidgetBaseProps,
    | 'title'
    | 'headingLevel'
    | 'description'
    | 'footer'
    | 'action'
    | 'className'
    | 'style'
  >
> & {
  label?: string;
  metric?: { definition?: { label?: string }; label?: string };
  dataset?: { name?: string };
};

/** Keep generic widget props intact while isolating selectors and render callbacks. */
export function withWidgetBoundary<Widget extends (props: never) => ReactNode>(
  Widget: Widget
): Widget {
  // The wrapper forwards the widget's own props; it reads only the shell's.
  const Inner = Widget as unknown as (props: BoundaryShellProps) => ReactNode;
  return ((props: BoundaryShellProps) => {
    const label =
      props.label ??
      props.metric?.definition?.label ??
      props.metric?.label ??
      props.dataset?.name ??
      'Widget';
    const title = props.title ?? label;

    return (
      <WidgetBoundary
        shell={{
          title,
          headingLevel: props.headingLevel,
          description: props.description,
          footer: props.footer,
          action: props.action,
          className: props.className,
          style: props.style,
        }}
        name={typeof title === 'string' ? title : label}
      >
        <Inner {...props} />
      </WidgetBoundary>
    );
  }) as unknown as Widget;
}
