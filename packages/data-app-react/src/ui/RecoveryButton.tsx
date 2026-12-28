import {
  Button,
  type ButtonProps,
} from '@altertable/data-app-visualization/internal';

/** The action that follows a failure message, in the same line of text. */
export function RecoveryButton(props: Omit<ButtonProps, 'variant' | 'size'>) {
  return (
    <Button
      {...props}
      variant="inline"
      className="altertable-recovery-button"
    />
  );
}
