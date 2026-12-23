import { ControlIcon, CheckIcon } from './icons.ts';

type SelectionMarkProps = {
  selected: boolean;
  multiple?: boolean;
};

/** Decorative selection indicator; the containing control owns its accessible semantics. */
export function SelectionMark({
  selected,
  multiple = true,
}: SelectionMarkProps) {
  return (
    <span
      className="altertable-selection-mark"
      data-selected={selected || undefined}
      data-multiple={multiple || undefined}
      aria-hidden="true"
    >
      {selected && !multiple && <ControlIcon icon={CheckIcon} />}
    </span>
  );
}
