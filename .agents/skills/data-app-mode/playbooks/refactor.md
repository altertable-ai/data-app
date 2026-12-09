# Refactor

Behavior and the public API stay the same. Tests that only change because internals moved were testing the wrong thing.

1. State the one concept you are restructuring around and why its current shape costs something. Similar syntax alone is not a shared concept ([`earn-the-abstraction`](../principles/earn-the-abstraction.md)).
2. Confirm coverage through published exports. Add contract tests first where it is missing ([`test-the-contract`](../principles/test-the-contract.md)).
3. Sketch the target shape from the callers' side. Name it after the domain concept, not the mechanism.
4. Keep the package that owns the concept and its boundaries ([`package-boundaries`](../../package-boundaries/SKILL.md)).
5. Move callers to the new shape, then delete the old one in the same change. Do not leave compatibility layers without a named consumer.
6. Run `bun run build`. `REFERENCE.md` must not change; if it does, the change is not a refactor: switch to the [`feature`](feature.md) playbook.
7. Verify through [`project-standards`](../../project-standards/SKILL.md), including `bun run check:package` when exports or bundling moved.
