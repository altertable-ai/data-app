import {
  hasLabel,
  useShownItems,
} from '@altertable/data-app-visualization/internal';
import type { ChoiceOption } from '@altertable/data-app/internal';

/** Choice options a picker can offer: blank or repeated IDs and blank labels are skipped
 * and reported, instead of failing the control. */
export function useShownOptions(
  name: string,
  options: readonly ChoiceOption[]
): readonly ChoiceOption[] {
  return useShownItems(name, 'options', options, (option, unique) =>
    hasLabel(option.label) ? unique(option.id) : 'with a blank label'
  );
}
