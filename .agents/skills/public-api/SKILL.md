---
name: public-api
description: Change what app authors and hosts consume from the data-app SDK: exports, props, types, JSDoc, compiler messages, REFERENCE.md, and breaking-change migrations.
---

# Public API

Every export is a promise to every app. Keep the public API focused on concrete app needs ([`earn-the-abstraction`](../data-app-mode/principles/earn-the-abstraction.md)), and made of small pieces that compose ([`compose-dont-configure`](../data-app-mode/principles/compose-dont-configure.md)).

## Declare and document exports

- Declare each public export explicitly in the owning package's entry and `package.json` `exports` ([`package-boundaries`](../package-boundaries/SKILL.md)).
- Leave prop inventories to TypeScript and JSDoc. Improve `REFERENCE.md` entries through types and JSDoc, never by editing the generated file.
- `bun run build` regenerates `REFERENCE.md`; stage it with the change (lint: `check:reference`).
- Update every affected caller, starter, and guide in the same change when public behavior changes.

## Report authoring mistakes

1. Prefer an API that rules the mistake out: derive the value, or use a union or a non-empty tuple. Keep built-in errors that already name the fix, such as a missing property.
2. When types catch the mistake but the error does not explain it, name the fix in a property key on the value that is wrong: `Value & { readonly 'Declare at least one column.': never }`. For an optional property that must be absent, use `property?: { readonly 'How to fix it.': never }`.
   - Keep the message type inline; naming it can hide the message in the error. To keep the message out of `REFERENCE.md`, name the type that contains it, such as the whole object or conditional type.
   - Never use a message string as the type where a string is accepted, because the message becomes a valid value.
   - When nothing is wrong or the type is too general to check, add no restriction.
   - Keep `never` to filter types, mark impossible cases, or tell union members apart.
3. Types do not replace declaration checks: plain JavaScript, casts, and query manifests reach them unchecked. Skip a runtime check only for values the SDK built itself or that an earlier check already parsed. Pick the check by who breaks the contract, and name the item and the fix:
   - `invariant()`: a guarantee the SDK owns. A failure is an SDK bug, and widget boundaries let it fail the whole app. Never call it in a component or hook (lint: `data-app/no-invariant-in-components`).
   - `assertAuthoring()`: app code broke a contract types cannot express. Check at declaration when possible; during render the widget shows its error and requests a repair.
   - `assertInput()`: parsed JSON, URL values, bridge or network messages, and other untrusted input, inside a parser that rejects the value or falls back.
4. Parse, don't validate: a check returns the narrowed value or is a type guard, such as `filter.valid(value: unknown): value is Value`, so callers never cast before or after it. Copy only known fields from untrusted records.
5. When a safe default exists, render with it instead of throwing: skip undrawable items and options with `useShownItems` or `useShownOptions`, or replace an invalid prop with `useAuthoringWarning`. None starts a repair.

Each message needs a case in [`compiler-messages.types.ts`](../../../tests/public-api/compiler-messages.types.ts). [`compiler-messages.test.ts`](../../../tests/public-api/compiler-messages.test.ts) fails for a message without one, and checks the line and text of each error in TypeScript 7 and 5.9.

## Breaking changes

A change that breaks existing apps or hosts ships its migration in the same PR, under `packages/data-app-upgrade/migrations/` and `packages/data-app-upgrade/src/migrations.ts`. Follow [SDK migrations](../../../.github/RELEASING.md#sdk-migrations), and mark the commit and PR title with `!` ([`commit`](../commit/SKILL.md)).
