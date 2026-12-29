import {
  classNames,
  useScrollFade,
} from '@altertable/data-app-visualization/internal';
import { appUrlKeys } from '@altertable/data-app/internal';
import { useMergeRefs } from '@floating-ui/react';
import {
  useCallback,
  use,
  useEffect,
  useRef,
  useSyncExternalStore,
  type RefAttributes,
  type ComponentRef,
  type ComponentProps,
} from 'react';
import {
  Tabs as AriaTabs,
  TabListStateContext,
  TabList as AriaTabList,
  type TabListProps,
  Tab as AriaTab,
  TabPanels,
  TabPanel as AriaTabPanel,
} from 'react-aria-components/Tabs';

import { revealItem } from './reveal.ts';
import { searchParams, subscribeSearch, writeSearch } from './search.ts';

/** React Aria tabs with keyboard and ARIA behavior; pair each Tab and TabPanel by stable id. */
export { TabPanels };

export function TabList<T>({
  className,
  ref,
  ...props
}: TabListProps<T> & RefAttributes<ComponentRef<'div'>>) {
  const scroll = useScrollFade('horizontal');
  const listRef = useRef<ComponentRef<'div'>>(null);
  const mergedRef = useMergeRefs([scroll.ref, listRef, ref]);
  const state = use(TabListStateContext);
  const selected = state?.selectedKey;
  // The tabs themselves arrive after the first render.
  const count = state?.collection.size;
  useEffect(() => {
    // A link or the app can select a tab that is out of view.
    const list = listRef.current;
    const tab = list?.querySelector('[role="tab"][aria-selected="true"]');
    if (list && tab) revealItem(list, tab);
  }, [selected, count]);

  return (
    <AriaTabList
      {...props}
      ref={mergedRef}
      data-axis="horizontal"
      data-fade-start={scroll.edges.start ? '' : undefined}
      data-fade-end={scroll.edges.end ? '' : undefined}
      className={state =>
        classNames(
          state.orientation === 'horizontal' && 'altertable-gradient-scroll',
          typeof className === 'function'
            ? className(state)
            : (className ?? 'react-aria-TabList')
        )
      }
    />
  );
}

export function Tab(props: ComponentProps<typeof AriaTab>) {
  return (
    <AriaTab
      data-atbl-internal-surface="tab"
      data-atbl-focus="ring"
      data-atbl-control="action"
      {...props}
    />
  );
}

/** Internal: a compact track of segments for switching views of one subject. */
export function SegmentedTabList<T>(
  props: Omit<TabListProps<T>, 'className'> & RefAttributes<ComponentRef<'div'>>
) {
  return (
    <TabList
      {...props}
      className="react-aria-TabList altertable-segmented-tabs"
    />
  );
}

/** Internal: a segment sits flush inside its clipped track, so its ring is inset. */
export function SegmentedTab(props: ComponentProps<typeof AriaTab>) {
  return <Tab data-atbl-focus="inset" {...props} />;
}

export function TabPanel(props: ComponentProps<typeof AriaTabPanel>) {
  return <AriaTabPanel data-atbl-focus="ring" {...props} />;
}

export function Tabs({ className, ...props }: ComponentProps<typeof AriaTabs>) {
  return (
    <AriaTabs
      {...props}
      className={state =>
        classNames(
          'altertable-tabs',
          typeof className === 'function'
            ? className(state)
            : (className ?? 'react-aria-Tabs')
        )
      }
    />
  );
}

/** Keep a page-level tab in `?_view=`; reserve `?_tab=` for the inspect sheet. */
export function useViewTab<View extends string>(
  views: readonly View[],
  fallback: View
): [View, (key: string | number) => void] {
  const currentView = useCallback((): View => {
    const requested = searchParams().get(appUrlKeys.view) as View;

    return views.includes(requested) ? requested : fallback;
  }, [views, fallback]);

  const selected = useSyncExternalStore(
    subscribeSearch,
    currentView,
    () => fallback
  );

  // Replace a missing or unknown view in the URL with the one shown.
  useEffect(() => {
    function sync() {
      const view = currentView();
      if (searchParams().get(appUrlKeys.view) !== view)
        writeSearch({ [appUrlKeys.view]: view });
    }

    sync();

    return subscribeSearch(sync);
  }, [currentView]);

  function select(key: string | number) {
    const view = String(key) as View;
    if (!views.includes(view)) return;
    writeSearch({ [appUrlKeys.view]: view }, 'push');
  }

  return [selected, select];
}
