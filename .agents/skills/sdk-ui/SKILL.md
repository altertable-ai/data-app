---
name: sdk-ui
description: Build or change data-app-react components and their CSS. Use for components, tokens, appearance, injected styles, and the style contract.
---

# SDK UI

Components carry behavior every app inherits ([`own-it-in-the-sdk`](../data-app-mode/principles/own-it-in-the-sdk.md)), so they compose ([`compose-dont-configure`](../data-app-mode/principles/compose-dont-configure.md)) and stay fast per sample ([`fast-by-default`](../data-app-mode/principles/fast-by-default.md)).

## Components

- Express intent through small typed props and simple data structures. Name each component's props type (lint: `data-app/no-inline-component-props`), and export it when the component is public.
- In `.tsx` files, type native elements and their props with `ComponentRef<'tag'>` and `ComponentProps<'tag'>`, not DOM interfaces or `ComponentPropsWithRef`. Plain `.ts` modules keep DOM types, so non-React entries never import React types (lint: `data-app/prefer-component-ref`, `data-app/prefer-component-props`).
- The SDK requires React 19.2: read context with `use()`, render a context as its provider, and pass `ref` as a prop (lint: `data-app/no-legacy-react-apis`).
- Bind page-level keyboard shortcuts with `useShortcut` from `ui/shortcuts.ts`.
- Browser packages log only warnings and errors, for authors to act on, through `getDataAppLogger()`: the host's logger when it has one, otherwise the console (lint: `no-console`). Create IDs with `randomUuid()` (lint: `data-app/no-crypto-random-uuid`).
- Test loading, empty, updating, and ready states, themes, responsive and containment behavior, and keyboard and focus for controls through public APIs.

## Layout stability

Readers lose their place when content moves under them. Anything that arrives, updates, or opens later must not push what is already on screen.

- Reserve space for content that arrives later. A loading widget composes `ContentSkeleton` in the same layout and at the size of its live content, with static headings outside the skeleton.
- Keep displayed data in place while it refreshes: `updating` and `stale-error` views show the previous result and mark the widget busy. Never fall back to a skeleton or an empty state on refresh.
- Render tooltips, popovers, and menus floating over the page, never in the flow. New and migrated controls use `@ui-sdk/react` behaviors, which place popups in the top layer; `@floating-ui` and `react-aria-components` remain only in controls not yet migrated.
- Keep a component's outer size when its own controls change its content, such as toggling legend series. Use `font-variant-numeric: tabular-nums` for numbers that change in place.
- Reserve room for text that appears after load, such as an update time or a status, or place it where its growth moves nothing else.
- Long charts keep their full width with spacers for the samples they do not render.
- Prove it in a browser workflow: `recordLayoutShifts` from `tests/public-api/layout-shift.ts` measures the shift score while data arrives without user input, as `apps-widget-loading.test.ts` does. Keep it below 0.01.

## Accessibility and input

Components meet WCAG 2.2 AA for mouse, touch, keyboard, screen reader, and speech users. Types, lint, and `tests/public-api/apps-accessibility.test.ts` enforce names, roles, contrast, 44px touch targets outside charts, reflow at 320px, and reduced motion on every fixture. They cannot see the rest:

- Never carry meaning by color alone. Give a trend icon or tone words for assistive technology, as `TrendChange` does, and tell series apart by a marker or label too.
- Keep information reachable without hover: tooltips open on focus, and touch users get the value from a label, legend, or tap. Gate hover-only affordances behind `(hover: hover)` and reveal them on `:focus-within` too.
- Announce changes where they happen: `aria-busy` while a region refreshes, `role="status"` for results, and `role="alert"` only for failures that need action. Mount the live region before its message.
- Return focus to the trigger when a popover, menu, or sheet closes. Never move focus on load.
- Size in-flow components from their container, not the viewport, as `ChartLegend` does with `@container`: a widget may sit in a narrow column of a wide screen. Viewport queries fit page chrome and overlays.
- Let wide data, such as tables and long charts, scroll inside its own region with its headers in view.
- Survive 200% zoom and long translated labels: wrap, or truncate with the full text in a tooltip and the accessible name.

## CSS

- Keep defaults in `tokens.css` and `appearance.css`, with optional native `var()` fallbacks.
- Reuse focus and state rules, and keep geometry local.
- Add styles through `styles.css` with explicit injection. Importing a module must not modify the DOM.
- Update `style-contract.ts` for public styling hooks.
- Starters and dev apps must pass the authored-style validation (lint: `check:styles`).
