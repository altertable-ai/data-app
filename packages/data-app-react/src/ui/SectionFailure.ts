import { createContext, use, useLayoutEffect, type ReactNode } from 'react';

import { type WidgetStatus } from './RequestHint.tsx';

/** A failed request, reported once for the widgets that share it. */
export type SectionFailure = {
  /** Counts the widgets that share this failure until the returned cleanup runs. */
  register: () => () => void;
  /** How the section's only widget reports the failure; several leave it to the section. */
  report?:
    | { kind: 'notice'; content: ReactNode }
    /** The widget still shows what was asked for, so its header is enough. */
    | { kind: 'status'; status: WidgetStatus };
};

export const SectionFailureContext = createContext<SectionFailure | undefined>(
  undefined
);

/** The failure of the section around a widget, which the widget counts itself into. */
export function useWidgetFailure() {
  const failure = use(SectionFailureContext);
  const register = failure?.register;
  useLayoutEffect(() => register?.(), [register]);
  return failure;
}

/** A retry removes its own button, so it first leaves focus on the section around it. */
export function focusSection(control: Element) {
  control
    .closest<HTMLElement>('.altertable-data-boundary')
    ?.focus({ preventScroll: true });
}
