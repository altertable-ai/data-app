import type { CalendarDate } from '@internationalized/date';
import type { RangeValue } from 'react-aria-components';

export type CalendarSelection = {
  days: RangeValue<CalendarDate> | null;
  /** As typed; empty starts or ends with the whole day. */
  startTime: string;
  endTime: string;
};

export type OpenPicker = {
  /** Every date shown while the popup is open resolves from this instant. */
  now: Date;
  helpSide: 'left' | 'right' | 'inline';
};

type MenuState = OpenPicker & {
  status: 'menu';
  /** Typed text; null while the input shows the applied range. */
  draft: string | null;
  /** The option readers moved to; null leaves the default one. */
  highlight: number | null;
  /** Why the submitted text was refused. */
  error: string;
  help: boolean;
};

type CalendarState = OpenPicker & {
  status: 'calendar';
  selection: CalendarSelection;
  /** Whether both days are chosen. */
  complete: boolean;
};

export type PickerState = { status: 'closed' } | MenuState | CalendarState;

export type PickerAction =
  | ({ type: 'open' } & OpenPicker)
  | { type: 'close' }
  | { type: 'edit'; draft: string }
  /** The applied range changed from inside the popup. */
  | { type: 'step' }
  | { type: 'highlight'; index: number | null }
  | { type: 'reject'; error: string }
  | { type: 'help'; visible: boolean }
  | { type: 'calendar'; selection: CalendarSelection }
  | { type: 'select'; selection: Partial<CalendarSelection> }
  | { type: 'complete'; complete: boolean }
  | { type: 'back'; highlight: number };

export function dateTimeRangePickerReducer(
  state: PickerState,
  action: PickerAction
): PickerState {
  if (action.type === 'open')
    return openMenu({ now: action.now, helpSide: action.helpSide });
  if (state.status === 'closed') return state;
  switch (action.type) {
    case 'close':
      return { status: 'closed' };
    case 'edit':
      return {
        ...openMenu(state),
        draft: action.draft,
        help: state.status === 'menu' && state.help && !state.error,
      };
    case 'step':
      return openMenu(state);
    case 'back':
      return { ...openMenu(state), highlight: action.highlight };
    case 'calendar':
      return {
        status: 'calendar',
        now: state.now,
        helpSide: state.helpSide,
        selection: action.selection,
        complete: false,
      };
    case 'highlight':
      // Pointer moves repeat values; keep the state to skip a render.
      return state.status !== 'menu' || state.highlight === action.index
        ? state
        : { ...state, highlight: action.index };
    case 'reject':
      return state.status === 'menu'
        ? { ...state, error: action.error, help: true }
        : state;
    case 'help':
      return state.status !== 'menu' || state.help === action.visible
        ? state
        : { ...state, help: action.visible };
    case 'select':
      return state.status === 'calendar'
        ? { ...state, selection: { ...state.selection, ...action.selection } }
        : state;
    case 'complete':
      return state.status !== 'calendar' || state.complete === action.complete
        ? state
        : { ...state, complete: action.complete };
  }
}

function openMenu({ now, helpSide }: OpenPicker): MenuState {
  return {
    status: 'menu',
    now,
    helpSide,
    draft: null,
    highlight: null,
    error: '',
    help: false,
  };
}
