import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@ui-sdk/react/popover';
import { mergeProps } from '@ui-sdk/react/primitive';
import {
  useEffect,
  useLayoutEffect,
  useState,
  type ReactNode,
  type RefObject,
  type ComponentProps,
  type ComponentRef,
} from 'react';

import { type DataAppStyleHooks } from '../style-contract.ts';
import { classNames } from './classNames.ts';

type HelpPopoverTriggerProps = Omit<
  ComponentProps<'button'>,
  'children' | 'type'
> &
  DataAppStyleHooks;
type HelpPopoverPanelProps = Omit<
  ComponentProps<'section'>,
  'children' | 'role'
>;

type HelpPopoverPlacement =
  | `${'top' | 'right' | 'bottom' | 'left'}`
  | `${'top' | 'right' | 'bottom' | 'left'}-${'start' | 'end'}`;

export type HelpPopoverProps<Trigger extends ReactNode = ReactNode> = {
  trigger: Trigger;
  /**
   * Names a trigger without visible text, such as an icon; it defaults to `label`. A text
   * trigger is named by its text, so speech users can say what they see (WCAG 2.5.3). A trigger that may be text,
   * such as one typed `ReactNode`, counts as text; type icons as elements.
   */
  triggerLabel?: [Extract<Trigger, string | number>] extends [never]
    ? string
    : {
        readonly 'Omit triggerLabel: a text trigger is named by its text.': never;
      };
  label: string;
  children: ReactNode;
  placement?: HelpPopoverPlacement;
  portalRoot?: RefObject<HTMLElement | null>;
  triggerProps?: HelpPopoverTriggerProps;
  panelProps?: HelpPopoverPanelProps;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

/** Whether a node is inside an `aria-hidden` element within `root`; ancestors outside it,
 * such as a loading container, hide the whole trigger rather than its text. */
function hiddenWithin(node: Element | null, root: Element): boolean {
  for (let current = node; current; current = current.parentElement) {
    if (current.getAttribute('aria-hidden') === 'true') return true;
    if (current === root) return false;
  }
  return false;
}

/** Whether an element shows or speaks words outside `aria-hidden` subtrees. */
function hasReadableText(element: Element): boolean {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode())
    if (
      /[\p{L}\p{N}]/u.test(node.textContent ?? '') &&
      !hiddenWithin(node.parentElement, element)
    )
      return true;
  return false;
}

/** A supplemental explanation that opens on click, Enter, or a deliberate mouse hover. Tabbing
 * past the trigger does not open it, and a click keeps a hover-opened panel in place.
 * triggerProps and panelProps target its two surfaces. */
export function HelpPopover<Trigger extends ReactNode>({
  trigger,
  triggerLabel,
  label,
  children,
  portalRoot,
  triggerProps,
  panelProps,
  placement = 'bottom-start',
  open: openProp,
  onOpenChange,
}: HelpPopoverProps<Trigger>) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const [container, setContainer] = useState<HTMLElement | null>(null);
  // A passive effect runs after every ref in the commit, including a portal root rendered later.
  useEffect(() => setContainer(portalRoot?.current ?? null), [portalRoot]);
  const open = openProp ?? uncontrolledOpen;
  const [side, align = 'center'] = placement.split('-') as [
    'top' | 'right' | 'bottom' | 'left',
    ('start' | 'end')?,
  ];

  function setOpen(next: boolean) {
    onOpenChange?.(next);
    if (openProp === undefined) setUncontrolledOpen(next);
  }
  // A trigger without readable text, such as an icon, falls back to the panel's label.
  const [triggerElement, setTriggerElement] =
    useState<ComponentRef<'button'> | null>(null);
  const [textless, setTextless] = useState(false);
  useLayoutEffect(() => {
    if (!triggerElement) return;
    const button = triggerElement;
    function update() {
      setTextless(!hasReadableText(button));
    }
    update();
    // Text can arrive later from a child's own state, without a new trigger.
    const observer = new MutationObserver(update);
    observer.observe(button, {
      subtree: true,
      childList: true,
      characterData: true,
      attributeFilter: ['aria-hidden'],
    });
    return () => observer.disconnect();
  }, [triggerElement]);

  const triggerStyleProps = triggerProps?.className
    ? {}
    : {
        'data-atbl-internal-surface': 'control',
        className: 'altertable-button',
        'data-variant': 'outline',
        'data-size': 'compact',
      };

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      openOnHover
      delay={400}
      closeDelay={120}
      container={container}
    >
      <PopoverTrigger
        {...mergeProps(
          {
            'data-atbl-focus': 'ring',
            'data-atbl-control': 'action',
          },
          triggerStyleProps,
          triggerProps ?? {},
          {
            ref: setTriggerElement,
            'aria-label':
              triggerProps?.['aria-label'] ??
              (typeof triggerLabel === 'string' ? triggerLabel : undefined) ??
              (textless && !triggerProps?.['aria-labelledby']
                ? label
                : undefined),
          }
        )}
        type="button"
      >
        {trigger}
      </PopoverTrigger>
      {(!portalRoot || container) && (
        <PopoverContent
          {...panelProps}
          side={side}
          align={align}
          sideOffset={8}
          collisionPadding={12}
          initialFocus="none"
          className={classNames(
            'altertable-help-popover',
            panelProps?.className
          )}
          aria-label={panelProps?.['aria-label'] ?? label}
        >
          {children}
        </PopoverContent>
      )}
    </Popover>
  );
}
