import type {
  DimensionMember,
  DimensionOption,
  DimensionSelection,
} from '@altertable/data-app/contract';
import type {
  DimensionValue,
  DimensionSelectionFilter,
} from '@altertable/data-app/internal';
import { dimensionMemberKey } from '@altertable/data-app/internal';
import { assertAuthoring } from '@altertable/data-app/internal';

import { ChoicePicker, type ChoiceOption } from './ChoicePicker.tsx';
import { checkData, useDataWarning } from './data-warnings.ts';
import { FilterBar } from './FilterBar.tsx';
import type { ControlLabelPlacement } from './PickerField.tsx';
import { Select } from './Select.tsx';

const allKey = 'all';

/** Adapts the typed dimension contract to the shared ChoicePicker control. */
export function DimensionPicker<T extends DimensionValue>({
  filter,
  labelPlacement,
  value,
  onChange,
  options: suppliedOptions,
  loading = false,
  error = false,
  onOpen,
  onRetry,
}: {
  filter: DimensionSelectionFilter<T>;
  labelPlacement?: ControlLabelPlacement;
  value: DimensionSelection<T>;
  onChange: (value: DimensionSelection<T>) => void;
  options?: readonly DimensionOption<T>[];
  loading?: boolean;
  error?: boolean;
  /** Runs each time the options open, such as to reload them. */
  onOpen?: () => void;
  onRetry?: () => void;
}) {
  const members = value.kind === 'all' ? [] : value.members;
  const mode = value.kind === 'exclude' ? 'exclude' : 'include';
  const available = [...(suppliedOptions ?? filter.options)];
  for (const member of members)
    if (
      member.kind === 'value' &&
      !available.some(option => option.value === member.value)
    )
      available.unshift({
        value: member.value,
        label: String(member.value),
      });

  const byKey = new Map<string, DimensionMember<T>>();
  const unique = checkData('options', available, option => {
    const member = { kind: 'value' as const, value: option.value };
    const id = dimensionMemberKey(member);
    if (byKey.has(id)) return 'with a duplicate value';
    byKey.set(id, member);
    return undefined;
  });
  useDataWarning(`${filter.label} filter`, unique.warning);
  const choices: ChoiceOption[] = unique.items.map(option => ({
    id: dimensionMemberKey({ kind: 'value', value: option.value }),
    label: option.label,
    description:
      option.count === undefined
        ? undefined
        : `${option.count.toLocaleString()} matches`,
  }));
  let missingOption: ChoiceOption | undefined;
  if (filter.allowMissing) {
    const member = { kind: 'missing' as const };
    const id = dimensionMemberKey(member);
    byKey.set(id, member);
    missingOption = {
      id,
      label: 'No value',
      description: `Records without a ${filter.label.toLocaleLowerCase()} value`,
    };
  }

  const [firstMember] = members;
  const picker =
    filter.selectionMode === 'single' ? (
      <ChoicePicker
        selectionMode="single"
        label={filter.label}
        labelPlacement={labelPlacement}
        value={firstMember ? dimensionMemberKey(firstMember) : allKey}
        onChange={(id: string) => {
          if (id === allKey) return onChange({ kind: 'all' });
          const member = byKey.get(id);
          assertAuthoring(member, `Unknown ${filter.label} option.`);
          onChange({ kind: mode, members: [member] });
        }}
        options={[{ id: allKey, label: 'All' }, ...choices]}
        missingOption={missingOption}
        loading={loading}
        error={error}
        onOpen={onOpen}
        onRetry={onRetry}
        emptyMessage={error ? 'Couldn’t load values' : 'No matching values'}
      />
    ) : (
      <ChoicePicker
        selectionMode="multiple"
        label={filter.label}
        labelPlacement={labelPlacement}
        values={members.map(dimensionMemberKey)}
        onChange={(ids: string[]) => {
          if (!ids.length) return onChange({ kind: 'all' });
          const selected = ids.map(id => {
            const member = byKey.get(id);
            assertAuthoring(member, `Unknown ${filter.label} option.`);

            return member;
          });
          onChange({ kind: mode, members: selected });
        }}
        options={choices}
        missingOption={missingOption}
        maxSelected={filter.maxSelected}
        emptySelectionLabel="All"
        loading={loading}
        error={error}
        onOpen={onOpen}
        onRetry={onRetry}
      />
    );
  return filter.allowExclusion ? (
    <FilterBar aria-label={`${filter.label} filter`}>
      <Select
        label={`${filter.label} matching`}
        labelPlacement="inline"
        value={mode}
        options={[
          { id: 'include', label: 'Include' },
          { id: 'exclude', label: 'Exclude' },
        ]}
        onChange={next => {
          if (members.length)
            onChange({ kind: next as 'include' | 'exclude', members });
        }}
        disabled={!members.length}
      />
      {picker}
    </FilterBar>
  ) : (
    picker
  );
}
