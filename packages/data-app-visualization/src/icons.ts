import type { LucideIcon, LucideProps } from 'lucide-react';
import { createElement, type CSSProperties } from 'react';

/** The icons that visualizations draw, named for what they mean. Import only those a
 * component draws, so an app bundles no others. */
export {
  ArrowDown as SortDescendingIcon,
  ArrowUp as SortAscendingIcon,
  Check as CheckIcon,
  ChevronDown as DisclosureIcon,
  ChevronLeft as PreviousPageIcon,
  ChevronRight as OpenDetailsIcon,
  ChevronRight as NextPageIcon,
  ChevronsLeftRight as HiddenColumnsIcon,
  Columns3 as ColumnsIcon,
  Copy as CopyIcon,
  Ellipsis as MoreActionsIcon,
  Eye as ShowIcon,
  EyeOff as HideIcon,
  Maximize as ZoomToFitIcon,
  Minus as ZoomOutIcon,
  Plus as ZoomInIcon,
  Table2 as TableIcon,
  Target as GoalIcon,
  X as ResetIcon,
  X as CloseIcon,
} from 'lucide-react';

export type ControlIconProps = Omit<LucideProps, 'size'> & {
  icon: LucideIcon;
  size?: number | string;
};

/** Defaults to the shared control icon size so icons follow density tokens. */
export function ControlIcon({
  icon: Icon,
  size = 'var(--atbl-control-icon-size)',
  strokeWidth = 1.8,
  style,
  ...props
}: ControlIconProps) {
  const fixedSize: CSSProperties = {
    ...style,
    width: size,
    height: size,
    minWidth: size,
    minHeight: size,
    maxWidth: size,
    maxHeight: size,
    flexShrink: 0,
  };

  return createElement(Icon, {
    'aria-hidden': true,
    focusable: 'false',
    ...props,
    // SVG size attributes only take lengths; a token size lives in the style.
    size: typeof size === 'number' ? size : undefined,
    strokeWidth,
    style: fixedSize,
  });
}
