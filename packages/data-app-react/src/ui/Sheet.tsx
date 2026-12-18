import { GradientScroll } from '@altertable/data-app-visualization/internal';
import { Button } from '@altertable/data-app-visualization/internal';
import { classNames } from '@altertable/data-app-visualization/internal';
import { AppIcon } from '@altertable/data-app-visualization/internal';
import { PopoverContainerContext } from '@altertable/data-app-visualization/internal';
import { useMergeRefs } from '@floating-ui/react';
import {
  type ComponentRef,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
  type ComponentProps,
} from 'react';

export type SheetDialogProps = Omit<
  ComponentProps<'dialog'>,
  'children' | 'open' | 'title' | 'aria-labelledby'
>;

export type SheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  headerActions?: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  placement?: 'side' | 'center';
  /** Edge for side placement. Defaults to right; small screens use a bottom sheet. */
  side?: 'left' | 'right';
  returnFocus?: RefObject<HTMLElement | SVGElement | null>;
} & SheetDialogProps;

/**
 * Uses the native dialog top layer and focus trap. Closing keeps the modal mounted until its
 * exit transition completes.
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  headerActions,
  footer,
  wide,
  placement = 'side',
  side = 'right',
  returnFocus,
  className,
  onCancel,
  onClose,
  onClick,
  onTransitionEnd,
  ref,
  ...props
}: SheetProps) {
  const dialog = useRef<ComponentRef<'dialog'>>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [portalContainer, setPortalContainer] =
    useState<ComponentRef<'dialog'> | null>(null);
  const dialogRef = useMergeRefs([dialog, ref, setPortalContainer]);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (closeTimer.current) clearTimeout(closeTimer.current);
    if (open) {
      delete element.dataset.closing;
      if (!element.open) element.showModal();
    } else if (element.open) {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches)
        element.close();
      else {
        element.dataset.closing = '';
        // Keep the native modal mounted until its exit transition completes.
        closeTimer.current = setTimeout(() => element.close(), 320);
      }
    }

    return () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    };
  }, [open]);

  // Native dialog backdrop clicks close the sheet; its contents remain keyboard accessible.
  /* oxlint-disable jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions */

  return (
    <dialog
      {...props}
      ref={dialogRef}
      className={classNames('altertable-sheet', className)}
      data-wide={wide || undefined}
      data-placement={placement}
      data-side={side}
      aria-labelledby={titleId}
      aria-describedby={
        props['aria-describedby'] ?? (description ? descriptionId : undefined)
      }
      onCancel={event => {
        onCancel?.(event);
        if (event.defaultPrevented) return;
        event.preventDefault();
        onOpenChange(false);
      }}
      onTransitionEnd={event => {
        onTransitionEnd?.(event);
        if (event.defaultPrevented) return;
        if (
          event.target !== event.currentTarget ||
          event.propertyName !== 'translate' ||
          !('closing' in event.currentTarget.dataset)
        )
          return;
        if (closeTimer.current) clearTimeout(closeTimer.current);
        event.currentTarget.close();
      }}
      onClose={event => {
        if (event.target !== event.currentTarget) return;
        delete event.currentTarget.dataset.closing;
        if (open) onOpenChange(false);
        returnFocus?.current?.focus({ preventScroll: true });
        onClose?.(event);
      }}
      onClick={event => {
        onClick?.(event);
        if (event.defaultPrevented || event.target !== event.currentTarget)
          return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < bounds.left ||
          event.clientX > bounds.right ||
          event.clientY < bounds.top ||
          event.clientY > bounds.bottom
        )
          onOpenChange(false);
      }}
    >
      <PopoverContainerContext value={portalContainer ?? undefined}>
        <div className="altertable-sheet-shell">
          <header className="altertable-sheet-header">
            <div>
              <h2 id={titleId}>{title}</h2>
              {description && <p id={descriptionId}>{description}</p>}
            </div>
            <div className="altertable-sheet-actions">
              {headerActions}
              <Button
                variant="ghost"
                size="icon"
                className="altertable-sheet-close"
                aria-label="Close panel"
                onClick={() => onOpenChange(false)}
              >
                <AppIcon name="close" />
              </Button>
            </div>
          </header>
          <GradientScroll className="altertable-sheet-body" fadeStart={false}>
            {children}
          </GradientScroll>
          {footer && (
            <footer className="altertable-sheet-footer">{footer}</footer>
          )}
        </div>
      </PopoverContainerContext>
    </dialog>
  );
  /* oxlint-enable jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions */
}
