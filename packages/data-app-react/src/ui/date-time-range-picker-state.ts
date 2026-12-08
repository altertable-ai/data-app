import type { CalendarDate } from '@internationalized/date';
import type { RangeValue } from 'react-aria-components';

export type PickerCalendarSelection = RangeValue<CalendarDate> | null;

type PickerState = {
  status: 'closed' | 'presets' | 'editing' | 'calendar';
  draft: string;
  edited: boolean;
  highlight: number;
  error: string;
  help: boolean;
  helpSide: 'left' | 'right' | 'inline';
  calendarSelection: PickerCalendarSelection;
  complete: boolean;
};
export const initialPickerState: PickerState = {
  status: 'closed',
  draft: '',
  edited: false,
  highlight: -1,
  error: '',
  help: false,
  helpSide: 'left',
  calendarSelection: null,
  complete: false,
};
type PickerAction =
  | { type: 'open'; draft: string; helpSide: PickerState['helpSide'] }
  | { type: 'close' }
  | { type: 'edit'; draft: string }
  | { type: 'edit-segment' }
  | { type: 'highlight-preset'; index: number }
  | { type: 'calendar'; selection: PickerState['calendarSelection'] }
  | { type: 'error'; error: string }
  | { type: 'update'; value: Partial<Omit<PickerState, 'status'>> };

export function dateTimeRangePickerReducer(
  state: PickerState,
  action: PickerAction
): PickerState {
  switch (action.type) {
    case 'open':
      return {
        ...initialPickerState,
        status: 'presets',
        draft: action.draft,
        helpSide: action.helpSide,
      };
    case 'close':
      return initialPickerState;
    case 'edit':
      return {
        ...state,
        draft: action.draft,
        edited: true,
        status: 'editing',
        highlight: -1,
        error: '',
      };
    case 'edit-segment':
      return { ...state, status: 'editing', highlight: -1 };
    case 'highlight-preset':
      return state.status === 'presets' && state.highlight === action.index
        ? state
        : { ...state, status: 'presets', highlight: action.index };
    case 'calendar':
      return {
        ...state,
        calendarSelection: action.selection,
        complete: false,
        status: 'calendar',
        help: false,
        error: '',
      };
    case 'error':
      return { ...state, error: action.error, help: true };
    case 'update':
      // Pointer moves and calendar effects repeat values; keep the state to skip a render.
      return (Object.keys(action.value) as (keyof typeof action.value)[]).every(
        key => Object.is(state[key], action.value[key])
      )
        ? state
        : { ...state, ...action.value };
  }
}
