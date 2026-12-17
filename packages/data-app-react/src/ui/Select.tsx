import { PressButton } from '@altertable/data-app-visualization/internal';
import { classNames } from '@altertable/data-app-visualization/internal';
import { useAuthoringWarning } from '@altertable/data-app-visualization/internal';
import type { AppIconName } from '@altertable/data-app-visualization/internal';
import { PopoverSurface } from '@altertable/data-app-visualization/internal';
import { SelectionMark } from '@altertable/data-app-visualization/internal';
import { Tooltip } from '@altertable/data-app-visualization/internal';
import { type ChoiceOption } from '@altertable/data-app/internal';
import { useId } from 'react';
import {
  Select as AriaSelect,
  Label,
  SelectValue,
  ListBox,
  ListBoxItem,
} from 'react-aria-components';

import { useShownOptions } from './choice-options.ts';
import {
  PickerTriggerContent,
  type ControlLabelPlacement,
} from './PickerField.tsx';

export type SelectProps = {
  label: string;
  labelPlacement?: ControlLabelPlacement;
  /** Replace the inline text label with a decorative icon; the accessible label remains. */
  icon?: AppIconName;
  size?: 'default' | 'compact';
  options: readonly ChoiceOption[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  required?: boolean;
  name?: string;
  id?: string;
  className?: string;
  /** Align the popup with the selection button. Defaults to start. */
  align?: 'start' | 'end';
};
/** Labeled single selection with keyboard navigation and a styled listbox. */
export function Select({
  label,
  options: suppliedOptions,
  value,
  onChange,
  disabled,
  required,
  className,
  align = 'start',
  labelPlacement = 'above',
  icon,
  size,
  ...props
}: SelectProps) {
  const inline = labelPlacement === 'inline';
  const labelId = useId();
  const valueId = useId();
  const options = useShownOptions(`${label} select`, suppliedOptions);
  const selected = options.find(option => option.id === value);
  useAuthoringWarning(
    `${label} select`,
    selected
      ? undefined
      : `Select value ${value} is not an available option; showing the raw value.`
  );
  const trigger = (
    <PressButton
      size={size}
      className={classNames(
        'altertable-select-trigger',
        inline && 'altertable-picker-trigger'
      )}
      // React Aria names the trigger value first; visible order reads label first (WCAG 2.5.3).
      aria-labelledby={`${labelId} ${valueId}`}
    >
      <PickerTriggerContent
        label={label}
        labelPlacement={labelPlacement}
        value={
          <SelectValue id={valueId}>{selected?.label ?? value}</SelectValue>
        }
        icon={icon}
        iconSize={size === 'compact' ? 14 : undefined}
      />
    </PressButton>
  );
  return (
    <AriaSelect
      {...props}
      selectedKey={value}
      onSelectionChange={key => {
        if (key !== null) onChange(String(key));
      }}
      isDisabled={disabled}
      isRequired={required}
      className={classNames('altertable-select', 'altertable-field', className)}
      data-label-placement={labelPlacement}
    >
      <Label id={labelId} className={inline ? 'altertable-sr-only' : undefined}>
        {label}
      </Label>
      {icon && inline ? <Tooltip content={label}>{trigger}</Tooltip> : trigger}
      <PopoverSurface
        className="altertable-select-popover"
        placement={`bottom ${align}`}
      >
        <ListBox
          items={options}
          aria-label={`${label} values`}
          className="altertable-select-options"
        >
          {option => (
            <ListBoxItem
              id={option.id}
              textValue={option.label}
              className="altertable-select-option"
              data-atbl-control="action"
              data-atbl-internal-surface="option"
              data-atbl-focus="inset"
            >
              {({ isSelected }) => (
                <>
                  <SelectionMark selected={isSelected} multiple={false} />
                  <span>
                    {option.label}
                    {option.description && <small>{option.description}</small>}
                  </span>
                </>
              )}
            </ListBoxItem>
          )}
        </ListBox>
      </PopoverSurface>
    </AriaSelect>
  );
}
