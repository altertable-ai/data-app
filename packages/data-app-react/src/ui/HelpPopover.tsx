import { classNames } from '@altertable/data-app-visualization/internal';
import {
  autoUpdate,
  flip,
  FloatingFocusManager,
  FloatingPortal,
  offset,
  safePolygon,
  shift,
  useClick,
  useDismiss,
  useFloating,
  useHover,
  useInteractions,
  useMergeRefs,
  useRole,
  type Placement,
} from '@floating-ui/react';
import {
  useLayoutEffect,
  useState,
  type ReactNode,
  type RefObject,
  type ComponentProps,
  type ComponentRef,
} from 'react';

import { type DataAppStyleHooks } from '../style-contract.ts';

type HelpPopoverTriggerProps = Omit<
  ComponentProps<'button'>,
  'children' | 'type'
> &
  DataAppStyleHooks;
type HelpPopoverPanelProps = Omit<
  ComponentProps<'section'>,
  'children' | 'role'
>;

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
  placement?: Placement;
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
  const [dialogRoot, setDialogRoot] = useState<ComponentRef<'dialog'> | null>(
    null
  );
  const open = openProp ?? uncontrolledOpen;

  function setOpen(next: boolean) {
    onOpenChange?.(next);
    if (openProp === undefined) setUncontrolledOpen(next);
  }
  const { refs, floatingStyles, context } = useFloating({
    open,
    onOpenChange: setOpen,
    placement,
    strategy: 'fixed',
    whileElementsMounted: autoUpdate,
    middleware: [offset(8), flip(), shift({ padding: 12 })],
  });
  const { getReferenceProps, getFloatingProps } = useInteractions([
    useHover(context, {
      mouseOnly: true,
      delay: { open: 400, close: 120 },
      handleClose: safePolygon(),
    }),
    useClick(context),
    useDismiss(context),
    useRole(context, { role: 'dialog' }),
  ]);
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
  const mergedTriggerRef = useMergeRefs([
    setTriggerElement,
    refs.setReference,
    triggerProps?.ref,
    (element: ComponentRef<'button'> | null) =>
      setDialogRoot(element?.closest('dialog') ?? null),
  ]);
  const mergedPanelRef = useMergeRefs([refs.setFloating, panelProps?.ref]);

  return (
    <>
      <button
        data-atbl-internal-surface={
          triggerProps?.className ? undefined : 'control'
        }
        data-atbl-focus="ring"
        data-atbl-control="action"
        {...getReferenceProps({
          ...triggerProps,
          'aria-label':
            triggerProps?.['aria-label'] ??
            (typeof triggerLabel === 'string' ? triggerLabel : undefined) ??
            (textless && !triggerProps?.['aria-labelledby']
              ? label
              : undefined),
        })}
        ref={mergedTriggerRef}
        type="button"
        className={classNames(
          triggerProps?.className ? undefined : 'altertable-button',
          triggerProps?.className
        )}
        data-variant={triggerProps?.className ? undefined : 'outline'}
        data-size={triggerProps?.className ? undefined : 'compact'}
        data-open={open}
      >
        {trigger}
      </button>
      {open && (
        <FloatingPortal root={portalRoot ?? dialogRoot ?? undefined}>
          <FloatingFocusManager
            context={context}
            modal={false}
            initialFocus={-1}
          >
            <section
              {...getFloatingProps(panelProps ?? {})}
              ref={mergedPanelRef}
              className={classNames(
                'altertable-help-popover',
                panelProps?.className
              )}
              style={{ ...panelProps?.style, ...floatingStyles }}
              aria-label={panelProps?.['aria-label'] ?? label}
            >
              {children}
            </section>
          </FloatingFocusManager>
        </FloatingPortal>
      )}
    </>
  );
}
