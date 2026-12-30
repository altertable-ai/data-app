import { Skeleton } from '@altertable/data-app-visualization';
import {
  GradientScroll,
  PressButton as Button,
  useAuthoringWarning,
  PopoverSurface,
  SelectionMark,
} from '@altertable/data-app-visualization/internal';
import {
  assertAuthoring,
  type ChoiceOption,
} from '@altertable/data-app/internal';
import { useEffect, useId, useRef, useState, type ComponentRef } from 'react';
import {
  Dialog,
  DialogTrigger,
  ListBox,
  ListBoxItem,
  type Selection,
} from 'react-aria-components';

import { useShownOptions } from './choice-options.ts';
import {
  PickerField,
  PickerTriggerContent,
  type ControlLabelPlacement,
} from './PickerField.tsx';
import { RequestHint } from './RequestHint.tsx';
import { revealItem } from './reveal.ts';
import { SearchInput } from './SearchInput.tsx';
import { searchItems } from './searchItems.ts';
import { SearchMatch } from './SearchMatch.tsx';
export type { ChoiceOption } from '@altertable/data-app/internal';

type SharedProps = {
  label: string;
  labelPlacement?: ControlLabelPlacement;
  options: readonly ChoiceOption[];
  /** Separate source state, rendered last with a divider and the shared option component. */
  missingOption?: ChoiceOption;
  disabled?: boolean;
  placeholder?: string;
  emptyMessage?: string;
  /** Known options remain selectable while refreshing; unavailable selected IDs are retained. */
  loading?: boolean;
  /** Shows failure feedback without removing known options or unavailable selections. */
  error?: boolean;
  /** Runs each time the options open, such as to reload them. */
  onOpen?: () => void;
  onRetry?: () => void;
};
type SingleChoicePickerProps = SharedProps & {
  selectionMode: 'single';
  value: string;
  onChange: (value: string) => void;
  values?: never;
  maxSelected?: never;
  emptySelectionLabel?: never;
};
type MultiChoicePickerProps = SharedProps & {
  selectionMode: 'multiple';
  values: readonly string[];
  onChange: (values: string[]) => void;
  /** Positive integer; at capacity, only unselected options are disabled. Other values
   * allow every option and report an authoring warning. */
  maxSelected: number;
  /** Meaning of an empty selection belongs to the caller, e.g. All or Select a value. */
  emptySelectionLabel: string;
  value?: never;
};
export type ChoicePickerProps =
  | SingleChoicePickerProps
  | MultiChoicePickerProps;

/** Searchable selection picker with one focus and popup model for single and multiple values. */
export function ChoicePicker(props: ChoicePickerProps) {
  const labelPlacement = props.labelPlacement ?? 'inline';
  const multiple = props.selectionMode === 'multiple';
  const { label, disabled, loading, error, onRetry } = props;
  const options = useShownOptions(`${label} picker`, props.options);
  // The missing option is separate source state; it must not collide with the options.
  const missingOption =
    props.missingOption &&
    !!props.missingOption.id.trim() &&
    !!props.missingOption.label.trim() &&
    !options.some(option => option.id === props.missingOption?.id)
      ? props.missingOption
      : undefined;
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const searchRef = useRef<ComponentRef<'input'>>(null);
  const listRef = useRef<ComponentRef<'div'>>(null);
  const statusId = useId();
  const popupId = useId();
  const selected = new Set(multiple ? props.values : [props.value]);
  const chosen = [...selected];
  const selectedOptions = [
    ...options,
    ...(missingOption ? [missingOption] : []),
  ];
  const labels = chosen.map(
    id => selectedOptions.find(option => option.id === id)?.label ?? id
  );
  const ids = selectedOptions.map(option => option.id);
  const maxSelectedValid =
    !multiple ||
    (Number.isSafeInteger(props.maxSelected) && props.maxSelected >= 1);
  const maxSelected = multiple
    ? maxSelectedValid
      ? props.maxSelected
      : selectedOptions.length
    : 1;
  useAuthoringWarning(
    `${label} picker`,
    [
      props.missingOption &&
        !missingOption &&
        'ChoicePicker missingOption needs a nonblank ID and label that no option uses; leaving it out.',
      !maxSelectedValid &&
        'ChoicePicker maxSelected must be a positive integer; allowing every option.',
      multiple &&
        props.values.length !== chosen.length &&
        'ChoicePicker values must be unique; showing each once.',
      chosen.length > maxSelected &&
        'ChoicePicker selection exceeds maxSelected; showing it all.',
      !loading &&
        !error &&
        chosen.some(id => !ids.includes(id)) &&
        'ChoicePicker selection names unavailable option IDs; showing the IDs.',
    ]
      .filter(Boolean)
      .join(' ') || undefined
  );
  assertAuthoring(
    !multiple || !!props.emptySelectionLabel.trim(),
    'ChoicePicker emptySelectionLabel must describe the empty selection.'
  );
  const display = multiple
    ? labels.join(', ') || props.emptySelectionLabel
    : labels[0];
  const matches = searchItems(selectedOptions, search.trim(), {
    attributes: [
      { name: 'label', getter: option => option.label },
      { name: 'description', getter: option => option.description ?? '' },
    ],
  });
  const atLimit = multiple && chosen.length >= maxSelected;
  const canClear = multiple && chosen.length > 0;
  const feedback = loading
    ? 'Loading values…'
    : matches.length
      ? `${matches.length} ${matches.length === 1 ? 'value' : 'values'}`
      : (props.emptyMessage ?? 'No matching values');

  useEffect(() => {
    if (open) searchRef.current?.focus();
  }, [open]);

  function select(selection: Selection) {
    if (selection === 'all') return;
    const ids = [...selection].map(String);
    if (multiple) {
      // A selection past the limit, such as one from a link, can still shrink.
      if (ids.length <= maxSelected || ids.length < chosen.length)
        props.onChange(ids);
    } else {
      const id = ids[0];
      if (id !== undefined) {
        props.onChange(id);
        setOpen(false);
        setSearch('');
      }
    }
  }

  function clear() {
    if (multiple) props.onChange([]);
    setOpen(false);
    setSearch('');
  }

  return (
    <PickerField label={label} labelPlacement={labelPlacement}>
      <DialogTrigger
        isOpen={open}
        onOpenChange={next => {
          setOpen(next);
          if (next) props.onOpen?.();
          else setSearch('');
        }}
      >
        <Button
          aria-haspopup="dialog"
          aria-controls={open ? popupId : undefined}
          className="altertable-picker-trigger"
          isDisabled={disabled}
        >
          <PickerTriggerContent
            label={label}
            labelPlacement={labelPlacement}
            value={display}
          />
        </Button>
        <PopoverSurface
          className="altertable-choice-picker-popover"
          placement="bottom start"
        >
          <Dialog
            id={popupId}
            aria-label={`${label} options`}
            className="altertable-choice-picker-dialog"
          >
            <SearchInput
              focusRing={false}
              size="compact"
              loading={loading}
              ref={searchRef}
              aria-label={`Search ${label.toLocaleLowerCase()} values`}
              aria-describedby={statusId}
              placeholder={props.placeholder ?? 'Search values'}
              value={search}
              onChange={event => setSearch(event.currentTarget.value)}
              onKeyDown={event => {
                if (
                  event.key !== 'ArrowDown' ||
                  event.nativeEvent.isComposing ||
                  !matches.length
                )
                  return;
                event.preventDefault();
                listRef.current?.focus();
              }}
            />
            <output
              id={statusId}
              className="altertable-sr-only"
              aria-live={error ? 'off' : 'polite'}
            >
              {error ? `${matches.length} available values` : feedback}
              {atLimit ? `. Maximum of ${maxSelected} selections reached.` : ''}
            </output>
            <GradientScroll className="altertable-choice-picker-options">
              {matches.length > 0 ? (
                <ListBox
                  aria-busy={loading || undefined}
                  ref={listRef}
                  items={matches}
                  aria-label={`${label} values`}
                  aria-describedby={statusId}
                  selectionMode={multiple ? 'multiple' : 'single'}
                  selectionBehavior="toggle"
                  escapeKeyBehavior="none"
                  disallowEmptySelection={!multiple}
                  selectedKeys={selected}
                  onSelectionChange={select}
                >
                  {hit => (
                    <ListBoxItem
                      ref={
                        !multiple && selected.has(hit.item.id)
                          ? revealOption
                          : undefined
                      }
                      data-atbl-internal-surface="option"
                      data-atbl-focus="inset"
                      data-atbl-control="action"
                      id={hit.item.id}
                      data-missing={
                        hit.item.id === missingOption?.id || undefined
                      }
                      textValue={hit.item.label}
                      isDisabled={atLimit && !selected.has(hit.item.id)}
                    >
                      <SelectionMark
                        selected={selected.has(hit.item.id)}
                        multiple={multiple}
                      />
                      <span className="altertable-choice-picker-option-content">
                        <span>
                          {hit.matches.label ? (
                            <SearchMatch match={hit.matches.label} />
                          ) : (
                            hit.item.label
                          )}
                        </span>
                        {hit.item.description && (
                          <small>
                            {hit.matches.description ? (
                              <SearchMatch match={hit.matches.description} />
                            ) : (
                              hit.item.description
                            )}
                          </small>
                        )}
                      </span>
                    </ListBoxItem>
                  )}
                </ListBox>
              ) : loading && !error ? (
                <div
                  className="altertable-choice-picker-skeletons"
                  aria-hidden="true"
                >
                  {[0, 1, 2].map(row => (
                    <Skeleton key={row} />
                  ))}
                </div>
              ) : (
                !error && (
                  <div className="altertable-choice-picker-empty">
                    {feedback}
                  </div>
                )
              )}
            </GradientScroll>
            {error && (
              <RequestHint
                message="Couldn’t load values"
                onRetry={
                  onRetry &&
                  (() => {
                    // Retry leaves once values load. Without focus in the picker,
                    // Escape would close the sheet around it.
                    searchRef.current?.focus();
                    onRetry();
                  })
                }
              />
            )}
            {canClear && (
              <div className="altertable-choice-picker-actions">
                <Button variant="ghost" size="compact" onPress={clear}>
                  Clear selection
                </Button>
              </div>
            )}
          </Dialog>
        </PopoverSurface>
      </DialogTrigger>
    </PickerField>
  );
}

/** Opens a long list at its selected option. */
function revealOption(option: Element | null) {
  const list = option?.closest('.altertable-choice-picker-options');
  if (option && list) revealItem(list, option);
}
