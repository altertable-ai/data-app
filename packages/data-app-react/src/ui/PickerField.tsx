import {
  AppIcon,
  type AppIconName,
} from '@altertable/data-app-visualization/internal';
import type { ReactNode } from 'react';

/** Inline labels sit with the value; above and beside labels have a separate layout slot. */
export type ControlLabelPlacement = 'inline' | 'above' | 'beside';

type PickerFieldProps = {
  label: string;
  labelPlacement?: ControlLabelPlacement;
  children: ReactNode;
};

/** Popup triggers retain their accessible names when the visible label moves outside. */
export function PickerField({
  label,
  labelPlacement,
  children,
}: PickerFieldProps) {
  if (!labelPlacement || labelPlacement === 'inline') return children;
  return (
    <div className="altertable-field" data-label-placement={labelPlacement}>
      <span className="altertable-field-label" aria-hidden="true">
        {label}
      </span>
      {children}
    </div>
  );
}

type ControlLabelValueProps = {
  label?: ReactNode;
  value: ReactNode;
};

/** Shared label and value slots for pickers and active-filter summaries. */
export function ControlLabelValue({ label, value }: ControlLabelValueProps) {
  return (
    <>
      {label !== undefined && (
        <span className="altertable-picker-label">{label}</span>
      )}
      {/* Separate words for anything that reads the text, such as speech input. */}
      {label !== undefined && ' '}
      <strong className="altertable-picker-value">{value}</strong>
    </>
  );
}

type PickerTriggerContentProps = {
  label: string;
  labelPlacement: ControlLabelPlacement;
  value: ReactNode;
  icon?: AppIconName;
  iconSize?: number;
};

/**
 * Shared label, value, and disclosure layout for selection and predicate controls.
 * The content names the trigger "Label Value", like a select: a label shown outside
 * or replaced by an icon stays in the name as screen-reader-only text.
 */
export function PickerTriggerContent({
  label,
  labelPlacement,
  value,
  icon,
  iconSize = 18,
}: PickerTriggerContentProps) {
  const visibleLabel = !icon && labelPlacement === 'inline';
  return (
    <>
      {icon && <AppIcon name={icon} size={iconSize} />}
      {!visibleLabel && <span className="altertable-sr-only">{label} </span>}
      <ControlLabelValue
        label={visibleLabel ? label : undefined}
        value={value}
      />
      <AppIcon name="disclosure" size={14} />
    </>
  );
}
