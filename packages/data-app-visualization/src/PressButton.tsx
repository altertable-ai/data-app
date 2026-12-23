import { type ComponentProps } from 'react';
import { Button as AriaButton } from 'react-aria-components';

import type { ButtonProps, ButtonSizeProps } from './Button.tsx';
import { classNames } from './classNames.ts';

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
