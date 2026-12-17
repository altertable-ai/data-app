import { classNames } from '@altertable/data-app-visualization/internal';
import { SelectionMark } from '@altertable/data-app-visualization/internal';
import { assertAuthoring } from '@altertable/data-app/internal';
import { createContext, use, useId, type ReactNode } from 'react';

export const CheckboxGroupContext = createContext<{
  values: readonly string[];
  disabled?: boolean;
  onChange: (value: string, checked: boolean) => void;
} | null>(null);
export type CheckboxProps = {
  label: string;
  description?: ReactNode;
  disabled?: boolean;
  className?: string;
} & (
  | { value: string; checked?: never; onChange?: never }
  | { value?: never; checked: boolean; onChange: (checked: boolean) => void }
);
export function Checkbox(props: CheckboxProps) {
  const { label, description, value, disabled, className } = props;
  const group = use(CheckboxGroupContext);
  const descriptionId = useId();
  let selected: boolean;
  let change: (checked: boolean) => void;
  if (props.value === undefined) {
    selected = props.checked;
    change = props.onChange;
  } else {
    assertAuthoring(
      group,
      'A checkbox with value must belong to a CheckboxGroup.'
    );
    const member = props.value;
    selected = group.values.includes(member);
    change = checked => group.onChange(member, checked);
  }
  return (
    <label
      data-atbl-focus="ring"
      data-atbl-control="action"
      className={classNames('altertable-checkbox', className)}
    >
      <input
        type="checkbox"
        value={value}
        checked={selected}
        aria-label={label}
        aria-describedby={description ? descriptionId : undefined}
        disabled={disabled || group?.disabled}
        onChange={event => change(event.currentTarget.checked)}
      />
      <SelectionMark selected={selected} />
      <span>
        {label}
        {description && <small id={descriptionId}>{description}</small>}
      </span>
    </label>
  );
}
