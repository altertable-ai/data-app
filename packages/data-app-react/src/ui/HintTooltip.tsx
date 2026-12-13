import { mergeProps } from '@ui-sdk/react/primitive';
import {
  createTooltipController,
  Tooltip as TooltipRoot,
  TooltipContent,
  TooltipTrigger,
} from '@ui-sdk/react/tooltip';
import {
  cloneElement,
  isValidElement,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type ComponentRef,
  type FocusEvent,
  type MouseEvent,
} from 'react';

import { classNames } from './classNames.ts';
import { useMergedRefs } from './merged-refs.ts';
import { type TooltipProps, type TooltipTiming } from './Tooltip.tsx';
import { TooltipSurface } from './TooltipSurface.tsx';

function joinIds(...ids: (string | undefined)[]) {
  return ids.filter(Boolean).join(' ') || undefined;
}

function hasVisibleFocus(wrapper: Element | null) {
  const focused = wrapper?.ownerDocument.activeElement;
  return !!focused?.matches(':focus-visible') && !!wrapper?.contains(focused);
}

/** Hint interactions are independent from chart cursor/tap inspection. */
export function HintTooltip({
  children,
  content,
  timing,
  onOpenChange,
  variant = 'hint',
  align = 'center',
  placement = 'bottom',
  followCursor: _followCursor,
  portalRoot,
  className,
  ref,
  ...props
}: TooltipProps & { timing: TooltipTiming }) {
  const [controller] = useState(() => createTooltipController());
  const wrapper = useRef<ComponentRef<'span'>>(null);
  const wrapperRef = useMergedRefs(ref, wrapper);
  const hasContent = content != null && content !== false && content !== '';
  // Read when the hint opens: a portal root may render after the trigger.
  const [container, setContainer] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!hasContent) controller.close();
  }, [hasContent, controller]);
  const wrapperProps = mergeProps(props, {
    'data-variant': variant,
    className: classNames('altertable-tooltip-trigger', className),
    // Any visible focus opens the hint, including focus an app or assistive technology moves.
    onFocus(event: FocusEvent<ComponentRef<'span'>>) {
      if (hasContent && event.target.matches(':focus-visible'))
        controller.setOpen(true, { reason: 'trigger-focus' });
    },
  });

  return (
    <TooltipRoot
      controller={controller}
      container={container}
      delay={timing.delay}
      disabled={!hasContent}
      type="description"
      onOpenChange={(open, details) => {
        // A hint opened by keyboard focus stays while the pointer wanders off.
        if (
          !open &&
          details.reason === 'trigger-hover' &&
          hasVisibleFocus(wrapper.current)
        ) {
          details.cancel();
          return;
        }
        if (open) setContainer(portalRoot?.current ?? null);
        onOpenChange?.(open);
      }}
    >
      <TooltipTrigger
        render={(triggerProps: ComponentProps<'span'>) => {
          const hint = triggerProps['aria-describedby'];
          // The trigger part defaults to a button; a wrapper span takes no type.
          const { type: _type, ...spanProps } = mergeProps(
            triggerProps,
            wrapperProps,
            { ref: wrapperRef }
          );
          return (
            <span
              {...spanProps}
              aria-describedby={joinIds(props['aria-describedby'], hint)}
            >
              {/* Describe the focusable child without handing it handlers: React Aria controls
                  stop propagation for any key handler they receive. */}
              {props.tabIndex == null &&
              isValidElement<ComponentProps<'button'>>(children)
                ? cloneElement(children, {
                    'aria-describedby': joinIds(
                      children.props['aria-describedby'],
                      hint
                    ),
                  })
                : children}
            </span>
          );
        }}
      />
      {hasContent && (!portalRoot || container) && (
        <TooltipContent
          side={placement}
          align={align}
          sideOffset={8}
          collisionPadding={12}
          render={<TooltipSurface />}
          data-variant={variant}
          onMouseDown={(event: MouseEvent<ComponentRef<'div'>>) => {
            // Passive hints must not move focus or the keyboard navigation start point.
            event.preventDefault();
          }}
        >
          {content}
        </TooltipContent>
      )}
    </TooltipRoot>
  );
}
