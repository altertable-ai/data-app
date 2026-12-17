import { classNames } from '@altertable/data-app-visualization/internal';
import { type ChoiceOption } from '@altertable/data-app/internal';
import { type ReactNode, type ComponentProps } from 'react';
import {
  RadioGroup as AriaRadioGroup,
  Radio as AriaRadio,
  Label,
} from 'react-aria-components';

import { useShownOptions } from './choice-options.ts';

export type RadioGroupProps = Omit<
  ComponentProps<typeof AriaRadioGroup>,
  'className' | 'children'
> & { children: ReactNode; label: string; className?: string };
export function RadioGroup({
  label,
  className,
  children,
  ...props
}: RadioGroupProps) {
  return (
    <AriaRadioGroup
      {...props}
      className={classNames('altertable-radio-group', className)}
    >
      <Label className="altertable-control-label">{label}</Label>
      {children}
    </AriaRadioGroup>
  );
}
export type RadioProps = Omit<ComponentProps<typeof AriaRadio>, 'className'> & {
  className?: string;
};
export function Radio({ className, children, ...props }: RadioProps) {
  return (
    <AriaRadio
      data-atbl-focus="ring"
      {...props}
      data-atbl-control="action"
      className={classNames('altertable-radio', className)}
    >
      {state => (
        <>
          <span className="altertable-radio-mark" aria-hidden="true" />
          {typeof children === 'function' ? children(state) : children}
        </>
      )}
    </AriaRadio>
  );
}
export type SegmentedControlProps = Omit<RadioGroupProps, 'children'> & {
  options: readonly ChoiceOption[];
};
/** A compact radio group; arrow keys follow standard radio selection behavior. */
export function SegmentedControl({
  options: suppliedOptions,
  className,
  ...props
}: SegmentedControlProps) {
  const options = useShownOptions(`${props.label} control`, suppliedOptions);
  return (
    <RadioGroup
      {...props}
      orientation="horizontal"
      className={classNames('altertable-segmented-control', className)}
    >
      <div className="altertable-segmented-options">
        {options.map(option => (
          <Radio
            key={option.id}
            value={option.id}
            data-atbl-internal-surface="option"
            data-atbl-focus="inset"
          >
            {option.label}
          </Radio>
        ))}
      </div>
    </RadioGroup>
  );
}
