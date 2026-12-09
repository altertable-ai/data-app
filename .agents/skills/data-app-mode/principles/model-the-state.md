# Model the state

Make invalid states impossible to write, and make each change of state an explicit, named event.

- Use a discriminated union when fields only make sense together. Parallel booleans and optional fields allow combinations that never happen (lint: `data-app/no-boolean-status-state`).
- Use one `variant` or `mode` prop instead of mutually exclusive boolean props.
- Name transitions after what happened (`refresh`, `cancel`, `retry`) and handle each in one place.
- Switch exhaustively over a union without a `default` branch, so a new case fails lint. Add `default` only for a deliberately partial switch, and say what it skips (lint: `typescript/switch-exhaustiveness-check`).
- Parse untrusted input (bridge messages, network responses, parsed JSON, URLs) from `unknown` into these types at the boundary, never with a cast. Inside, trust the type: no guard it already rules out, no `any`, and handle a missing index under `noUncheckedIndexedAccess` instead of asserting `!` (lint: `typescript/no-unnecessary-condition`, `typescript/no-explicit-any`, `typescript/no-non-null-assertion`).

```ts
// Allows { isLoading: true, error, rows } at once
type Result = { isLoading: boolean; error?: Error; rows?: Row[] };

// Each state carries exactly what it needs
type Result =
  | { status: 'loading' }
  | { status: 'failed'; error: Error }
  | { status: 'ready'; rows: Row[]; updatedAt: number };
```
