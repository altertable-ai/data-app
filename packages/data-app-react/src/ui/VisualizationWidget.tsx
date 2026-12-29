import { use, useState, type ReactNode, type ComponentProps } from 'react';

import { WidgetExplorationContext } from '../widget-exploration.ts';
import { DataWidget, type DataWidgetProps } from './DataWidget.tsx';
import { type BoundWidgetReading } from './presentation.ts';
import { WidgetViewTabs } from './WidgetViewTabs.tsx';

type VisualizationWidgetBaseProps = Pick<
  DataWidgetProps,
  | 'title'
  | 'headingLevel'
  | 'annotationId'
  | 'description'
  | 'count'
  | 'action'
  | 'evidence'
  | 'records'
  | 'status'
  | 'emptyFallback'
> & {
  /** Footer controls, such as table pagination. */
  footer?: ReactNode;
} & Omit<ComponentProps<'section'>, 'about' | 'title' | 'children'>;

type UnboundVisualizationWidgetProps = VisualizationWidgetBaseProps & {
  visual: ReactNode;
};

export type VisualizationWidgetView<Data> = {
  /** Stable, nonempty identity; unique within this widget. */
  id: string;
  label: ReactNode;
  render: (data: Data) => ReactNode;
};

type BoundVisualizationWidgetBase<Data> = VisualizationWidgetBaseProps &
  BoundWidgetReading<Data> & {
    visual?: never;
  };

/** DataWidget frame for charts, DataTable, metrics, or a custom data display.
 * Owns alternate-view selection and shares it with inspection. Built-in charts own
 * transient tooltips; lift persistent custom interactions above both mounts.
 * For narrative prose use the sibling TextWidget, which composes DataWidget directly. */
export type VisualizationWidgetProps<Data = unknown> =
  | UnboundVisualizationWidgetProps
  | (BoundVisualizationWidgetBase<Data> & {
      children: (data: Data) => ReactNode;
      views?: never;
    })
  | (BoundVisualizationWidgetBase<Data> & {
      views: readonly VisualizationWidgetView<Data>[];
      viewLabel: string;
      /** An existing view ID; defaults to the first view. Validated while loading too. */
      initialView?: string;
      children?: never;
    });

/** Compose an unframed visual with the shared heading and inspection. */
export function VisualizationWidget<Data>(
  props: VisualizationWidgetProps<Data>
) {
  if ('views' in props && props.views)
    return <VisualizationWidgetWithViews {...props} />;
  if ('reading' in props) {
    const { reading, children, ...shell } = props;

    return (
      <DataWidget {...shell} reading={reading}>
        {data => (
          <div className="altertable-visualization-widget-content">
            {children(data)}
          </div>
        )}
      </DataWidget>
    );
  }
  const { visual, ...shell } = props;

  return (
    <DataWidget {...shell}>
      <div className="altertable-visualization-widget-content">{visual}</div>
    </DataWidget>
  );
}

function VisualizationWidgetWithViews<Data>({
  reading,
  views,
  viewLabel,
  initialView,
  ...shell
}: BoundVisualizationWidgetBase<Data> & {
  views: readonly VisualizationWidgetView<Data>[];
  viewLabel: string;
  initialView?: string;
}) {
  const [selected, setSelected] = useState(initialView ?? views[0]?.id ?? '');

  const exploration = use(WidgetExplorationContext);
  const widget = (
    <DataWidget {...shell} reading={reading}>
      {data => (
        <div className="altertable-visualization-widget-content">
          <WidgetViewTabs
            label={viewLabel}
            views={views.map(view => ({
              id: view.id,
              label: view.label,
              content: view.render(data),
            }))}
            selectedKey={selected}
            onSelectionChange={setSelected}
          />
        </div>
      )}
    </DataWidget>
  );
  if (!exploration) return widget;
  // The panel starts on the view the page shows, then keeps its own.
  return (
    <WidgetExplorationContext
      value={{ ...exploration, widget: () => exploration.widget(selected) }}
    >
      {widget}
    </WidgetExplorationContext>
  );
}
