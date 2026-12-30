/** What sibling Altertable packages share with this one: the controls, menus,
 * tooltips, and data checks that `@altertable/data-app-react` builds on. Not a
 * public API; everything public comes from the package root. */
export { Button, type ButtonProps } from './Button.tsx';
export { PressButton } from './PressButton.tsx';
export {
  ExplorationActionControl,
  type ExplorationActionControlProps,
  type ExplorationAction,
  type ItemActions,
} from './ExplorationActionControl.tsx';
export {
  GradientScroll,
  useScrollFade,
  type GradientScrollProps,
} from './GradientScroll.tsx';
export {
  Menu,
  MenuButton,
  MenuItem,
  MenuPopover,
  MenuSection,
  MenuSeparator,
  MenuTrigger,
  type MenuItemProps,
  type MenuPopoverProps,
  type MenuProps,
  type MenuTriggerProps,
} from './Menu.tsx';
export { PopoverContainerContext, PopoverSurface } from './PopoverSurface.tsx';
export { useMenu } from './action-menu.tsx';
export { copyText } from './copy-text.ts';
export { SelectionMark } from './SelectionMark.tsx';
export {
  Tooltip,
  TooltipProvider,
  type TooltipProps,
  type TooltipProviderProps,
} from './Tooltip.tsx';
export { chartField, type HorizontalGridProps } from './chart-data.ts';
export { ChartRangeContext } from './chart-range.ts';
export { classNames } from './classNames.ts';
export {
  HiddenItemsContext,
  hasLabel,
  useAuthoringWarning,
  useHiddenItemCount,
  useShownItems,
} from './data-warnings.ts';
export { AppIcon, type AppIconName, type AppIconProps } from './AppIcon.ts';
export { scrollBehavior } from './motion.ts';
export {
  isActiveFilter,
  matchesFilter,
  normalizeColumn,
  summarizeColumn,
  textKey,
  type ColumnSummary,
  type ColumnValues,
  type DistinctValue,
  type TableColumnFilter,
  type TableColumnKind,
  type TableFilters,
} from './table-values.ts';
export { changeOf } from './change.ts';
