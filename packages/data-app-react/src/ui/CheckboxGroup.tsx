import { classNames } from '@altertable/data-app-visualization/internal';
import { useAuthoringWarning } from '@altertable/data-app-visualization/internal';
import { type ComponentProps } from 'react';

import { CheckboxGroupContext } from './Checkbox.tsx';

export type CheckboxGroupProps = Omit<
  ComponentProps<'fieldset'>,
  'onChange'
> & {
  label: string;
  values: readonly string[];
  onChange: (values: string[]) => void;
};
export function CheckboxGroup({
  label,
  values: suppliedValues,
  onChange,
  className,
  children,
  disabled,
  ...props
}: CheckboxGroupProps) {
  const values = [...new Set(suppliedValues)];
  useAuthoringWarning(
    `${label} group`,
    values.length === suppliedValues.length
      ? undefined
      : 'Checkbox group values must be unique; treating repeats as one.'
  );
  return (
    <fieldset
      {...props}
      disabled={disabled}
      className={classNames('altertable-checkbox-group', className)}
    >
      <legend>{label}</legend>
      <CheckboxGroupContext
        value={{
          values,
          disabled,
          onChange(value, checked) {
            onChange(
              checked
                ? [...values.filter(item => item !== value), value]
                : values.filter(item => item !== value)
            );
          },
        }}
      >
        {children}
      </CheckboxGroupContext>
    </fieldset>
  );
}
