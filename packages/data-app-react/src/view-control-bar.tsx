import { GradientScroll } from '@altertable/data-app-visualization/internal';
import {
  Button,
  PressButton,
} from '@altertable/data-app-visualization/internal';
import { AppIcon } from '@altertable/data-app-visualization/internal';
import { PopoverSurface } from '@altertable/data-app-visualization/internal';
import { Tooltip } from '@altertable/data-app-visualization/internal';
import {
  Children,
  startTransition,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from 'react';
import { Dialog, DialogTrigger } from 'react-aria-components';

import { ControlBar } from './ui/ControlBar.tsx';
import { FilterActions } from './ui/FilterActions.tsx';
import { ControlLabelValue } from './ui/PickerField.tsx';
import { Sheet } from './ui/Sheet.tsx';

export type ActiveFilterControl = {
  id: string;
  label: string;
  summary: string;
  onRemove: () => void;
  /** Render the editor and notify when it clears its own active filter. */
  renderToolbarControl?: (onClear: () => void) => ReactNode;
};

type ViewControlBarProps = {
  primaryFilters: ReactNode[];
  allFilters: ReactNode[];
  activeFilters: ActiveFilterControl[];
  activeFilterCount: number;
  displayOptions: ReactNode[];
  changedDisplayOptionCount: number;
  onClear?: () => void;
};

export function ViewControlBar({
  primaryFilters,
  activeFilters,
  allFilters,
  activeFilterCount,
  displayOptions,
  changedDisplayOptionCount,
  onClear,
}: ViewControlBarProps) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [toolbarAboveViewport, setToolbarAboveViewport] = useState(false);
  const toolbarRef = useRef<ComponentRef<'div'>>(null);
  const summaryRef = useRef<ComponentRef<'fieldset'>>(null);
  const sheetTriggerRef = useRef<ComponentRef<'button'> | null>(null);
  const filtersId = useId();
  const filtersButtonRef = useRef<ComponentRef<'button'>>(null);
  const activeFiltersButtonRef = useRef<ComponentRef<'button'>>(null);
  const secondaryFilters = activeFilters.filter(
    filter => filter.renderToolbarControl
  );

  useEffect(() => {
    const toolbar = toolbarRef.current;
    if (!toolbar) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry) return;
      const above =
        entry.boundingClientRect.bottom <= (entry.rootBounds?.top ?? 0);
      if (!above && summaryRef.current?.contains(document.activeElement))
        filtersButtonRef.current?.focus({ preventScroll: true });
      setToolbarAboveViewport(above);
    });
    observer.observe(toolbar);
    return () => observer.disconnect();
  }, []);

  function openFilters(trigger: ComponentRef<'button'>) {
    sheetTriggerRef.current = trigger;
    setFiltersOpen(true);
  }

  function focusFiltersButton() {
    const trigger = activeFiltersButtonRef.current ?? filtersButtonRef.current;
    if (trigger === filtersButtonRef.current)
      trigger?.scrollIntoView({ block: 'nearest' });
    trigger?.focus({ preventScroll: true });
  }

  // Filter changes render as a transition. A focus request joins that transition,
  // so focus moves only after the removed controls are gone.
  const [focusRequest, setFocusRequest] = useState(0);
  useLayoutEffect(() => {
    if (focusRequest) focusFiltersButton();
  }, [focusRequest]);
  function focusAfterChange(change?: () => void) {
    startTransition(() => {
      change?.();
      setFocusRequest(request => request + 1);
    });
  }

  function clearFilters() {
    sheetTriggerRef.current = null;
    setFiltersOpen(false);
    focusAfterChange(onClear);
  }

  function removeFilter(filter: ActiveFilterControl) {
    focusAfterChange(filter.onRemove);
  }

  return (
    <>
      <ControlBar
        ref={toolbarRef}
        className="altertable-primary-controls"
        aria-label="View controls"
      >
        <div className="altertable-filter-bar-inputs">
          {(allFilters.length > 0 || onClear) && (
            <div className="altertable-primary-control-actions">
              {allFilters.length > 0 && (
                <Button
                  ref={filtersButtonRef}
                  aria-haspopup="dialog"
                  aria-expanded={filtersOpen}
                  aria-controls={filtersId}
                  data-open={filtersOpen}
                  onClick={event => openFilters(event.currentTarget)}
                >
                  <AppIcon name="filters" />
                  Filters
                  {activeFilterCount > 0 && ' '}
                  {activeFilterCount > 0 && (
                    <span className="altertable-control-count">
                      {activeFilterCount}
                      <span className="altertable-sr-only"> active</span>
                    </span>
                  )}
                </Button>
              )}
            </div>
          )}
          {primaryFilters}
          {secondaryFilters.length > 0 && (
            <fieldset
              className="altertable-toolbar-filter-editors"
              aria-label="Active toolbar filters"
            >
              {secondaryFilters.map(filter => (
                <ActiveFilterEditor
                  key={filter.id}
                  filter={filter}
                  onClear={() => focusAfterChange()}
                />
              ))}
            </fieldset>
          )}
          {onClear && <FilterActions onClear={clearFilters} />}
        </div>
        {displayOptions.length > 0 && (
          <DisplayOptionsPopover changedCount={changedDisplayOptionCount}>
            {displayOptions}
          </DisplayOptionsPopover>
        )}
      </ControlBar>
      {toolbarAboveViewport && activeFilters.length > 0 && (
        <fieldset
          ref={summaryRef}
          className="altertable-active-filters"
          aria-label="Active filters"
        >
          <Button
            variant="ghost"
            size="icon"
            ref={activeFiltersButtonRef}
            aria-label="Open filters"
            onClick={event => openFilters(event.currentTarget)}
          >
            <AppIcon name="filters" />
          </Button>
          <GradientScroll
            axis="horizontal"
            className="altertable-filter-summaries"
          >
            {activeFilters.map(filter => (
              <ActiveFilterChip
                key={filter.id}
                filter={filter}
                onOpen={openFilters}
                onRemove={removeFilter}
              />
            ))}
          </GradientScroll>
          {onClear && (
            <Button
              variant="ghost"
              aria-label="Clear filters"
              onClick={clearFilters}
            >
              Clear
            </Button>
          )}
        </fieldset>
      )}
      {allFilters.length > 0 && (
        <Sheet
          id={filtersId}
          open={filtersOpen}
          onOpenChange={setFiltersOpen}
          onClose={() => {
            const trigger = sheetTriggerRef.current;
            if (trigger?.isConnected && trigger.getClientRects().length)
              trigger.focus({ preventScroll: true });
            else focusFiltersButton();
          }}
          title="Filters"
          side="left"
          className="altertable-filter-sheet"
          description="Choose filters to narrow the results."
          footer={
            <div className="altertable-filter-sheet-actions">
              <Tooltip content="Clear all filters">
                <Button
                  variant="ghost"
                  disabled={!onClear}
                  onClick={clearFilters}
                >
                  Clear
                </Button>
              </Tooltip>
              <Button variant="primary" onClick={() => setFiltersOpen(false)}>
                Done
              </Button>
            </div>
          }
        >
          <ControlBar
            aria-label="All filters"
            className="altertable-sheet-filters"
          >
            {allFilters}
          </ControlBar>
        </Sheet>
      )}
    </>
  );
}

type ActiveFilterEditorProps = {
  filter: ActiveFilterControl;
  onClear: () => void;
};

function ActiveFilterEditor({ filter, onClear }: ActiveFilterEditorProps) {
  return filter.renderToolbarControl?.(onClear);
}

type ActiveFilterChipProps = {
  filter: ActiveFilterControl;
  onOpen: (trigger: ComponentRef<'button'>) => void;
  onRemove: (filter: ActiveFilterControl) => void;
};

function ActiveFilterChip({ filter, onOpen, onRemove }: ActiveFilterChipProps) {
  return (
    <div className="altertable-active-filter">
      <Button
        variant="ghost"
        className="altertable-active-filter-label"
        data-atbl-focus="inset"
        onClick={event => onOpen(event.currentTarget)}
      >
        <span className="altertable-sr-only">Open filters: </span>
        <ControlLabelValue label={filter.label} value={filter.summary} />
      </Button>
      <Tooltip content={`Remove ${filter.label} filter`}>
        <Button
          variant="ghost"
          size="icon-compact"
          className="altertable-active-filter-remove"
          data-atbl-focus="inset"
          aria-label={`Remove ${filter.label} filter`}
          onClick={() => onRemove(filter)}
        >
          <AppIcon name="close" size={14} />
        </Button>
      </Tooltip>
    </div>
  );
}

type DisplayOptionsPopoverProps = {
  children: ReactNode;
  changedCount: number;
};

function DisplayOptionsPopover({
  children,
  changedCount,
}: DisplayOptionsPopoverProps) {
  const [open, setOpen] = useState(false);
  const label = changedCount
    ? `Display options, ${changedCount} changed`
    : 'Display options';
  return (
    <DialogTrigger isOpen={open} onOpenChange={setOpen}>
      <Tooltip
        content={
          <span className="altertable-display-options-label">
            Display options
            {changedCount > 0 && <small>{changedCount} changed</small>}
          </span>
        }
        className="altertable-display-options-trigger"
      >
        <PressButton
          variant="ghost"
          size="icon"
          aria-label={label}
          data-open={open}
          className="altertable-display-options-button"
        >
          <AppIcon name="displayOptions" />
          {changedCount > 0 && (
            <span className="altertable-control-indicator" aria-hidden="true" />
          )}
        </PressButton>
      </Tooltip>
      <PopoverSurface
        className="altertable-display-options-popover"
        placement="bottom end"
      >
        <Dialog
          aria-label="Display options"
          className="altertable-display-options-dialog"
        >
          {Children.map(children, control => (
            <div className="altertable-display-option">{control}</div>
          ))}
        </Dialog>
      </PopoverSurface>
    </DialogTrigger>
  );
}
