import {
  Button,
  type ButtonProps,
} from '@altertable/data-app-visualization/internal';

export type RecoveryButtonProps = Omit<ButtonProps, 'variant' | 'size'>;

/** The action that follows a failure message, in the same line of text. Recovery removes
 * the button, so it first leaves focus on the section around it. */
export function RecoveryButton({ onClick, ...props }: RecoveryButtonProps) {
  return (
    <Button
      {...props}
      variant="inline"
      className="altertable-recovery-button"
      onClick={event => {
        event.currentTarget
          .closest<HTMLElement>('.altertable-data-boundary')
          ?.focus({ preventScroll: true });
        onClick?.(event);
      }}
    />
  );
}
