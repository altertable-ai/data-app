---
name: sdk-ui
description: Build or change data-app-react components and their CSS. Use for components, tokens, appearance, injected styles, and the style contract.
---

# SDK UI

Components carry behavior every app inherits ([`own-it-in-the-sdk`](../data-app-mode/principles/own-it-in-the-sdk.md)).

## Components

- Express intent through small typed props and simple data structures. Name each component's props type (lint: `data-app/no-inline-component-props`), and export it when the component is public.
- In `.tsx` files, type native elements and their props with `ComponentRef<'tag'>` and `ComponentProps<'tag'>`, not DOM interfaces or `ComponentPropsWithRef`. Plain `.ts` modules keep DOM types, so non-React entries never import React types (lint: `data-app/prefer-component-ref`, `data-app/prefer-component-props`).
- The SDK requires React 19.2: read context with `use()`, render a context as its provider, and pass `ref` as a prop (lint: `data-app/no-legacy-react-apis`).
- Follow the React Compiler and hooks rules; components and hooks stay pure during render (lint: `react/purity`, `react/refs`, `react-hooks/rules-of-hooks`).
- Bind page-level keyboard shortcuts with `useShortcut` from `ui/shortcuts.ts`.
- Browser packages log only warnings and errors, for authors to act on (lint: `no-console`), and create IDs with `randomUuid()` (lint: `data-app/no-crypto-random-uuid`).
- Compose existing primitives, and accept children over props that describe content ([`compose-dont-configure`](../data-app-mode/principles/compose-dont-configure.md)). Let components own loading, keyboard behavior, focus recovery, sizing, and responsive layout.
- Bound per-sample work by what is visible, and keep props to memoized children stable ([`fast-by-default`](../data-app-mode/principles/fast-by-default.md)).
- Verify loading, empty, updating, and ready behavior through public APIs.
- Own standard theme, responsive, and containment behavior in SDK tests, plus keyboard and focus behavior for controls. Exercise both themes and narrow and wide widths, including long labels.

## CSS

- Keep defaults in `tokens.css` and `appearance.css`, with optional native `var()` fallbacks.
- Reuse focus and state rules, and keep geometry local.
- Add styles through `styles.css` with explicit injection. Importing a module must not modify the DOM.
- Update `style-contract.ts` for public styling hooks.
- Starters and dev apps must pass the authored-style validation (lint: `check:styles`).
