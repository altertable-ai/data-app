# Bug fix

1. Reproduce the bug with the smallest app that shows it: a test through published exports, a fixture app, a starter, or a gallery page. Reduce a report from a real data app to that. Write down the steps and the observed result.
2. Find the root cause, not the first place the symptom shows. Ask why the SDK allowed the wrong state; the answer is often a missing case in a type ([`model-the-state`](../principles/model-the-state.md)) or a second source of truth ([`derive-dont-store`](../principles/derive-dont-store.md)).
3. Check whether apps, starters, or guides work around the bug. The fix removes the workaround from starters and guides ([`own-it-in-the-sdk`](../principles/own-it-in-the-sdk.md)).
4. Write a failing test through published exports that captures the reported behavior ([`test-the-contract`](../principles/test-the-contract.md)).
5. Fix the cause with the smallest change. Remove any guard that only hid the symptom.
6. If authors could make the same mistake, report it where they make it: a type with a compiler message, or an early runtime error that names the fix ([`public-api`](../../public-api/SKILL.md)).
7. If the same bug could happen in other components or packages, prevent the class of bug ([`encode-lessons-in-structure`](../principles/encode-lessons-in-structure.md)). Propose larger fixes instead of widening this change.
8. Show that the reproduction no longer reproduces, then verify through [`project-standards`](../../project-standards/SKILL.md).
9. Report the cause, the fix, the proof, and any sibling risk you found.
