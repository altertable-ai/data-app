import { type ComponentProps } from 'react';
import { Button as AriaButton } from 'react-aria-components';

import { classNames } from './classNames.ts';

/** An icon has no text to name the button, so icon sizes require a name. */
type ButtonNameProps =
  | { 'aria-label': string; 'aria-labelledby'?: string }
  | { 'aria-label'?: string; 'aria-labelledby': string }
  | {
      readonly 'Name an icon button with aria-label or aria-labelledby.': never;
    };

/** Sizes with text content, which names the button, or icon sizes with an explicit name. */
export type ButtonSizeProps =
  | { size?: 'default' | 'compact' }
  | ({ size: 'icon' | 'icon-compact' } & ButtonNameProps);

export type ButtonProps = Omit<ComponentProps<'button'>, 'size'> & {
  /** Inline actions retain button semantics without a padded control surface. */
  variant?: 'primary' | 'elevated' | 'outline' | 'ghost' | 'inline';
} & ButtonSizeProps;

export function Button({
  className,
  type = 'button',
  variant = 'outline',
  size = 'default',
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      data-atbl-focus="ring"
      data-atbl-control="action"
      data-atbl-internal-surface="control"
      {...props}
      type={type}
      disabled={disabled}
      data-variant={variant}
      data-size={size}
      className={classNames('altertable-button', className)}
    />
  );
}

/** React Aria trigger behavior with the same presentation as the native Button. */
export function PressButton({
  variant = 'outline',
  size = 'default',
  className,
  ...props
}: Omit<ComponentProps<typeof AriaButton>, 'className'> &
  Pick<ButtonProps, 'variant'> &
  ButtonSizeProps & { className?: string }) {
  return (
    <AriaButton
      data-atbl-focus="ring"
      data-atbl-control="action"
      data-atbl-internal-surface="control"
      {...props}
      data-variant={variant}
      data-size={size}
      className={classNames('altertable-button', className)}
    />
  );
}
