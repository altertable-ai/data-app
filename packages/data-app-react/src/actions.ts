import type { MenuAction } from '@altertable/data-app-visualization';
import { assertAuthoring } from '@altertable/data-app/internal';

import {
  DetailView,
  type AnyDetailType,
  type AnyDetailView,
} from './details.tsx';
import {
  FilterTarget,
  BreakdownTarget,
  targetAvailable,
  applyFilter,
} from './exploration.ts';

type ActionCondition<Row> = { label: string; when?: (row: Row) => boolean };
/** A detail interaction: the destination and the fields a row supplies. */
export type DetailAction<Row, Input, DestinationInput, Own> =
  ActionCondition<Row> & {
    label: string;
    target: DetailView<AnyDetailType, DestinationInput, Own>;
    /** The destination's own fields, such as the clicked record, and any filter it
     * narrows; its other filters carry over from the displayed scope. */
    input: (row: Row, displayedInput: Input) => Own & Partial<DestinationInput>;
  };
export type ActionDeclaration<Row, Input> = ActionCondition<Row> &
  (
    | {
        kind: 'detail';
        target: AnyDetailView;
        input: (row: Row, input: Input) => object;
      }
    | {
        kind: 'filter';
        target: object;
        values: (row: Row) => object;
        breakdown?: {
          target: BreakdownTarget<string>;
          value: (row: Row) => string;
        };
      }
  );
export class ActionBuilder<Row, Input> {
  detail<DestinationInput, Own>(
    config: DetailAction<Row, Input, DestinationInput, Own>
  ): ActionDeclaration<Row, Input> {
    return { ...config, kind: 'detail' };
  }
  filter<
    Patch extends object,
    const Values extends NoInfer<Patch>,
    Value extends string = never,
  >(
    config: ActionCondition<Row> & {
      label: string;
      target: FilterTarget<Patch>;
      values: (row: Row) => Values & NoInfer<Patch>;
      breakdown?: {
        target: BreakdownTarget<Value>;
        value: (row: Row) => NoInfer<Value>;
      };
    }
  ): ActionDeclaration<Row, Input> {
    return { ...config, kind: 'filter' };
  }
}
type ActionSet<Row, Input> = {
  binding: object;
  actions: Record<string, ActionDeclaration<Row, Input>>;
  primary?: string;
};
// Declarations only receive rows and input, so `never` admits every set's.
const actionSets = new WeakMap<object, ActionSet<never, never>>();
declare const actionTypes: unique symbol;

/** Actions belong to one metric or dataset; its widget supplies displayed rows and input. */
export class ExplorationActions<Row, Input> {
  declare readonly [actionTypes]: { row: Row; input: Input };
}
export function defineActions<
  Row,
  Input,
  const Actions extends Record<string, ActionDeclaration<Row, Input>>,
>(
  binding: object,
  build: (action: ActionBuilder<Row, Input>) => Actions,
  options?: { primary?: keyof Actions & string }
): ExplorationActions<Row, Input> {
  const actions = build(new ActionBuilder<Row, Input>());
  assertAuthoring(
    !options?.primary || Object.hasOwn(actions, options.primary),
    'Primary action must be declared.'
  );
  const result = new ExplorationActions<Row, Input>();
  actionSets.set(result, { binding, actions, primary: options?.primary });
  return result;
}
export function resolveActions<Row, Input>(
  set: ExplorationActions<Row, Input> | undefined,
  binding: object,
  viewOwner: object | undefined,
  source: { loading?: boolean; input?: Input },
  open: (
    target: AnyDetailView,
    input: unknown,
    trigger?: HTMLElement | SVGElement
  ) => void
): (row: Row) => readonly MenuAction[] {
  if (!set) return () => [];
  // Each set is stored under its own ExplorationActions<Row, Input>.
  const declaration = actionSets.get(set) as ActionSet<Row, Input> | undefined;
  assertAuthoring(
    declaration?.binding === binding,
    'Actions must belong to the widget metric or dataset.'
  );
  return row => {
    if (source.loading) return [];
    const input = source.input as Input;
    return Object.entries(declaration.actions).flatMap(
      ([id, action]): MenuAction[] => {
        if (action.when && !action.when(row)) return [];
        if (
          action.kind === 'filter' &&
          (!targetAvailable(action.target, input, viewOwner) ||
            (action.breakdown &&
              !targetAvailable(action.breakdown.target, input, viewOwner)))
        )
          return [];
        return [
          {
            id,
            label: action.label,
            primary: declaration.primary === id,
            onSelect(origin) {
              const trigger =
                origin instanceof HTMLElement || origin instanceof SVGElement
                  ? origin
                  : undefined;
              if (action.kind === 'detail') {
                open(
                  action.target,
                  DetailView.inputFrom(
                    action.target,
                    action.input(row, input),
                    input
                  ),
                  trigger ??
                    (document.activeElement instanceof HTMLElement ||
                    document.activeElement instanceof SVGElement
                      ? document.activeElement
                      : undefined)
                );
                return;
              }
              if (
                targetAvailable(action.target, input, viewOwner) &&
                (!action.breakdown ||
                  targetAvailable(action.breakdown.target, input, viewOwner))
              )
                applyFilter(
                  action.target,
                  action.values(row) as Record<string, unknown>,
                  action.breakdown && {
                    target: action.breakdown.target,
                    value: action.breakdown.value(row),
                  }
                );
            },
          },
        ];
      }
    );
  };
}
